"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  createSession,
  destroySession,
  getCurrentUser,
  hashPassword,
  setActiveBusiness,
  verifyPassword,
} from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { industryPreset, INDUSTRIES } from "@/lib/catalog";
import { CURRENCIES } from "@/lib/money";
import { PLAN } from "@/lib/plans";
import { clientIp, loginLocked, recordLoginAttempt } from "@/lib/throttle";
import {
  emailField,
  errorCode,
  oneOfField,
  optionalText,
  passwordField,
  requiredText,
  safeRedirectPath,
  slugify,
} from "@/lib/validation";
import { sendWelcomeEmail, isEmailConfigured } from "@/lib/email";

const INDUSTRY_SLUGS = INDUSTRIES.map((i) => i.slug);
const CURRENCY_CODES = CURRENCIES.map((c) => c.code);

/**
 * Generates slug candidates for a business name: the base slug first, then
 * base-1, base-2, ... up to a bounded number of attempts.
 */
function slugCandidates(businessName: string) {
  const base = slugify(businessName);
  const candidates: string[] = [base];
  for (let i = 1; i <= 20; i += 1) {
    candidates.push(`${base}-${i}`);
  }
  return candidates;
}

/**
 * Returns true when a Prisma P2002 error is specifically for the unique
 * constraint on Business.slug.
 *
 * Prisma surfaces the violated constraint's columns in error.meta.target
 * (e.g. ["slug"] for Business.slug, ["email"] for User.email). We only retry
 * slug collisions; any other unique violation (including a duplicate email
 * that slips past the earlier check under race conditions) is thrown and
 * surfaces through the error boundary.
 */
function isSlugConstraintViolation(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code !== "P2002") return false;
  const target = (error.meta as { target?: string[] } | null)?.target;
  return Array.isArray(target) && target.length === 1 && target[0] === "slug";
}

/**
 * Returns true when a Prisma P2002 error is a duplicate on User.email. In the
 * registration transaction User.email is the only unique email column written
 * (Business.email is not unique), so target ["email"] is attributable to it.
 */
function isDuplicateEmailViolation(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code !== "P2002") return false;
  const target = (error.meta as { target?: string[] } | null)?.target;
  return Array.isArray(target) && target.length === 1 && target[0] === "email";
}

/**
 * Attempts to create a Business with a specific slug using the interactive
 * transaction client `tx`, so the write belongs to the caller's transaction.
 * On a slug unique-constraint violation the transaction rejects and rolls back
 * fully — the caller awaits that rejection, then retries a different candidate
 * in a fresh transaction.
 */
async function createBusinessWithSlug(
  tx: Prisma.TransactionClient,
  businessName: string,
  slug: string,
  industry: (typeof INDUSTRY_SLUGS)[number],
  country: string,
  baseCurrency: string,
  email: string,
  taxRate: number,
): Promise<{ slug: string; business: { id: string; slug: string; name: string } }> {
  const created = await tx.business.create({
    data: {
      name: businessName,
      slug,
      industry,
      country,
      baseCurrency,
      email,
      taxRate,
    },
    select: { id: true, slug: true, name: true },
  });
  return { slug, business: created };
}

/**
 * Full registration attempt for one slug candidate. All user/workspace records
 * are created inside a single transaction so a successful registration is
 * atomic: user, business, membership, subscription, automations, notification
 * and audit log either all land or none do. Called once per candidate inside
 * the bounded retry loop; on a slug P2002 the transaction rolls back and the
 * next candidate is tried in a fresh transaction.
 */
async function registerOneCandidate(
  input: {
    name: string;
    email: string;
    passwordHash: string;
    phone: string | null;
    businessName: string;
    industry: (typeof INDUSTRY_SLUGS)[number];
    currency: string;
    country: string;
    presetName: string;
    trialEnds: Date;
    slug: string;
  },
): Promise<{ user: { id: string; email: string; name: string; welcomeEmailSentAt: Date | null }; business: { id: string; slug: string; name: string } }> {
  return await prisma.$transaction(async (tx) => {
    const { business } = await createBusinessWithSlug(
      tx,
      input.businessName,
      input.slug,
      input.industry,
      input.country,
      input.currency,
      input.email,
      15,
    );

    const user = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: input.passwordHash,
        phone: input.phone,
      },
    });

    await tx.membership.create({
      data: { userId: user.id, businessId: business.id, role: "OWNER" },
    });

    await tx.subscription.create({
      data: {
        businessId: business.id,
        plan: "GROWTH",
        status: "TRIAL",
        seats: PLAN.GROWTH.seats,
        priceCents: PLAN.GROWTH.priceCents,
        currency: "USD",
        trialEndsAt: input.trialEnds,
        currentPeriodEnd: input.trialEnds,
      },
    });

    await tx.automation.createMany({
      data: [
        {
          businessId: business.id,
          name: "Welcome every new enquiry",
          description: "Creates a follow-up task when a lead is captured.",
          trigger: "LEAD_CREATED",
          action: "CREATE_TASK",
          actionConfig: JSON.stringify({
            title: "Call the new enquiry within 2 hours",
            dueInDays: 1,
            priority: "HIGH",
          }),
        },
        {
          businessId: business.id,
          name: "Chase accepted quotations",
          description: "Flags accepted quotes so a job is scheduled promptly.",
          trigger: "QUOTE_ACCEPTED",
          action: "NOTIFY",
          actionConfig: JSON.stringify({
            title: "Quotation accepted — schedule the job",
            href: "/app/jobs",
          }),
        },
      ],
    });

    await tx.notification.create({
      data: {
        businessId: business.id,
        title: `Welcome to AlphaTech, ${input.name.split(" ")[0]}`,
        body: `Your ${input.presetName.toLowerCase()} workspace is ready. Start by adding a customer or capturing a lead.`,
        type: "SUCCESS",
        href: "/app/customers",
      },
    });

    await tx.auditLog.create({
      data: {
        businessId: business.id,
        userId: user.id,
        actorName: user.name,
        action: "business.created",
        entityType: "business",
        entityId: business.id,
        metadata: JSON.stringify({
          industry: input.industry,
          currency: input.currency,
          trialEnds: input.trialEnds,
        }),
      },
    });

    return { user, business };
  });
}

export async function registerAction(formData: FormData) {
  let input: {
    name: string;
    email: string;
    password: string;
    phone: string | null;
    businessName: string;
    industry: (typeof INDUSTRY_SLUGS)[number];
    currency: string;
    country: string;
  };

  try {
    const password = passwordField(formData, "password", { code: "password" });

    const currency = oneOfField(formData, "currency", CURRENCY_CODES, {
      code: "currency",
      fallback: "USD",
    });
    input = {
      name: requiredText(formData, "name", { code: "missing", label: "Your name", max: 120 }),
      email: emailField(formData, "email", { code: "email" }),
      password,
      phone: optionalText(formData, "phone", { max: 40 }),
      businessName: requiredText(formData, "businessName", {
        code: "missing",
        label: "Business name",
        max: 120,
      }),
      industry: oneOfField(formData, "industry", INDUSTRY_SLUGS, {
        code: "industry",
        fallback: "construction",
      }),
      currency,
      country: (optionalText(formData, "country", { max: 5 }) ?? "ZW").toUpperCase(),
    };
  } catch (error) {
    redirect(`/register?error=${errorCode(error, "missing")}`);
  }

  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (existing) redirect("/register?error=exists");

  const passwordHash = await hashPassword(input.password);
  const preset = industryPreset(input.industry);
  const trialEnds = new Date(Date.now() + 14 * 86_400_000);

  // Each candidate is tried in its own transaction. On a slug
  // unique-constraint violation the transaction rolls back fully and the next
  // candidate is tried in a fresh transaction. Any other error (including a
  // duplicate email under race conditions) is thrown and surfaces through the
  // error boundary.
  const candidates = slugCandidates(input.businessName);
  let lastError: unknown | null = null;

  for (const slug of candidates) {
    try {
      const result = await registerOneCandidate({
        name: input.name,
        email: input.email,
        passwordHash,
        phone: input.phone,
        businessName: input.businessName,
        industry: input.industry,
        currency: input.currency,
        country: input.country,
        presetName: preset.name,
        trialEnds,
        slug,
      });

      // Send a welcome email after the registration transaction has committed.
      // Delivery failures are logged but never roll back the account/workspace,
      // and an already-sent welcome is skipped so a retried registration stays
      // single-welcome. The email is sent from the connected Gmail account
      // (createwithalphatech@gmail.com) and is never spoofed.
      if (isEmailConfigured() && !result.user.welcomeEmailSentAt) {
        try {
          await sendWelcomeEmail({
            to: result.user.email,
            businessName: result.business.name,
            userName: result.user.name,
            appUrl: process.env.APP_URL || "https://127.0.0.1:3443",
          });
        } catch (emailError) {
          await logAudit({
            businessId: result.business.id,
            userId: result.user.id,
            actorName: result.user.name,
            action: "welcome_email_failed",
            entityType: "user",
            entityId: result.user.id,
            metadata: { reason: emailError instanceof Error ? emailError.message : String(emailError) },
            ip: null,
          }).catch(() => {});
        } finally {
          await prisma.user.update({
            where: { id: result.user.id },
            data: { welcomeEmailSentAt: new Date() },
          });
        }
      }

      await createSession(result.user.id);
      await setActiveBusiness(result.business.id);
      redirect("/app/dashboard");
    } catch (error) {
      // A duplicate email that slipped past the precheck (concurrent sign-up)
      // is safely identifiable: User.email is the only unique email column the
      // registration transaction writes, so P2002 target ["email"] is that row.
      if (isDuplicateEmailViolation(error)) redirect("/register?error=exists");
      lastError = error;
      if (isSlugConstraintViolation(error)) continue;
      throw error;
    }
  }

  throw lastError;
}

/**
 * Placeholder verification used when the email is unknown, so a missing account
 * costs the same scrypt work as a wrong password.
 */
let dummyHash: string | null = null;
async function verifyAgainstDummy(password: string) {
  dummyHash ??= await hashPassword("alphatech-timing-placeholder");
  await verifyPassword(password, dummyHash);
}

export async function loginAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "");
  if (!email || !password) redirect("/login?error=missing");

  if (await loginLocked(email)) redirect("/login?error=locked");

  const user = await prisma.user.findUnique({
    where: { email },
    include: { memberships: { where: { isActive: true }, include: { business: true } } },
  });

  const ip = clientIp(await headers());

  if (!user || !user.isActive) {
    await verifyAgainstDummy(password);
    await recordLoginAttempt(email, false, ip);
    redirect("/login?error=invalid");
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    await recordLoginAttempt(email, false, ip);
    redirect("/login?error=invalid");
  }

  await recordLoginAttempt(email, true, ip);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id);

  const membership = user.memberships.find((m) => m.business.isActive);
  if (membership) await setActiveBusiness(membership.businessId);

  await logAudit({
    businessId: membership?.businessId ?? null,
    userId: user.id,
    actorName: user.name,
    action: "auth.login",
    entityType: "user",
    entityId: user.id,
  });

  const destination = safeRedirectPath(
    next,
    user.platformRole === "SUPER_ADMIN" ? "/admin/dashboard" : "/app/dashboard"
  );
  redirect(destination);
}

export async function logoutAction() {
  const user = await getCurrentUser();
  if (user) {
    await logAudit({
      userId: user.id,
      actorName: user.name,
      action: "auth.logout",
      entityType: "user",
      entityId: user.id,
    });
  }
  await destroySession();
  redirect("/");
}

export async function switchBusinessAction(formData: FormData) {
  const businessId = String(formData.get("businessId") ?? "");
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const membership = await prisma.membership.findUnique({
    where: { userId_businessId: { userId: user.id, businessId } },
    include: { business: true },
  });
  if (!membership || !membership.isActive || !membership.business.isActive) {
    redirect("/app/dashboard");
  }

  await setActiveBusiness(businessId);
  revalidatePath("/app", "layout");
}

export async function createBusinessAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  let businessName: string;
  let industry: (typeof INDUSTRY_SLUGS)[number];
  let currency: string;
  try {
    businessName = requiredText(formData, "businessName", {
      code: "missing",
      label: "Business name",
      max: 120,
    });
    industry = oneOfField(formData, "industry", INDUSTRY_SLUGS, {
      code: "industry",
      fallback: "general-services",
    });
    currency = oneOfField(formData, "currency", CURRENCY_CODES, {
      code: "currency",
      fallback: "USD",
    });
  } catch (error) {
    redirect(`/onboarding?error=${errorCode(error, "missing")}`);
  }

  const trialEnds = new Date(Date.now() + 14 * 86_400_000);

  // Each candidate is tried in its own transaction. On a slug
  // unique-constraint violation the transaction rolls back fully and the next
  // candidate is tried in a fresh transaction.
  const candidates = slugCandidates(businessName);
  let lastError: unknown | null = null;

  for (const slug of candidates) {
    try {
      const { business } = await prisma.$transaction(async (tx) => {
        const created = await createBusinessWithSlug(
          tx,
          businessName,
          slug,
          industry,
          "ZW",
          currency,
          user.email,
          15,
        );

        await tx.membership.create({
          data: { userId: user.id, businessId: created.business.id, role: "OWNER" },
        });
        await tx.subscription.create({
          data: {
            businessId: created.business.id,
            plan: "GROWTH",
            status: "TRIAL",
            seats: PLAN.GROWTH.seats,
            priceCents: PLAN.GROWTH.priceCents,
            trialEndsAt: trialEnds,
            currentPeriodEnd: trialEnds,
          },
        });
        return created;
      });

      await setActiveBusiness(business.id);
      await logAudit({
        businessId: business.id,
        userId: user.id,
        actorName: user.name,
        action: "business.created",
        entityType: "business",
        entityId: business.id,
        metadata: { businessName: business.name },
      });
      redirect("/app/dashboard");
    } catch (error) {
      lastError = error;
      if (isSlugConstraintViolation(error)) continue;
      throw error;
    }
  }

  throw lastError;
}
