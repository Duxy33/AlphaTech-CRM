"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { guardActive } from "@/lib/guard";
import { text } from "@/lib/form";
import { billingState, lockSeatAllocation, seatUsageTx } from "@/lib/subscription";
import { PLAN } from "@/lib/plans";
import { passwordProblem } from "@/lib/validation";
import { logAudit } from "@/lib/audit";
import { hashPassword, createSession, setActiveBusiness } from "@/lib/auth";
import { isSupportedCurrency } from "@/lib/money";
import { ROLES } from "@/lib/rbac";

export async function updateBusiness(formData: FormData) {
  const tenant = await guardActive("settings.manage");

  const baseCurrency = text(formData, "baseCurrency", 8);
  if (!isSupportedCurrency(baseCurrency)) redirect("/app/settings?error=currency");

  const target = Number.parseFloat(text(formData, "target", 40).replace(/[^0-9.]/g, "")) || 0;
  const taxRate = Number.parseFloat(text(formData, "taxRate", 10)) || 0;

  await prisma.business.update({
    where: { id: tenant.business.id },
    data: {
      name: text(formData, "name", 120) || tenant.business.name,
      email: text(formData, "email", 160).toLowerCase() || null,
      phone: text(formData, "phone", 40) || null,
      address: text(formData, "address", 240) || null,
      baseCurrency,
      taxRate: Math.max(0, Math.min(100, taxRate)),
      targetCents: Math.round(target * 100),
      quotePrefix: text(formData, "quotePrefix", 12) || "QT",
      invoicePrefix: text(formData, "invoicePrefix", 12) || "INV",
      timezone: text(formData, "timezone", 60) || "Africa/Harare",
    },
  });

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "business.updated",
    entityType: "business",
    entityId: tenant.business.id,
    metadata: { baseCurrency, taxRate },
  });

  revalidatePath("/app/settings");
  revalidatePath("/app", "layout");
}

export async function inviteMember(formData: FormData) {
  const tenant = await guardActive("team.manage");
  const email = text(formData, "email", 160).toLowerCase();
  const role = text(formData, "role", 30) || "EMPLOYEE";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect("/app/settings?error=email");
  if (!ROLES.some((r) => r.value === role) || role === "OWNER") redirect("/app/settings?error=role");

  const existingUser = await prisma.user.findUnique({ where: { email } });
  const currentMembership = existingUser
    ? await prisma.membership.findUnique({
        where: { userId_businessId: { userId: existingUser.id, businessId: tenant.business.id } },
      })
    : null;

  const token = randomBytes(24).toString("hex");
  // Seat limits count active members and unexpired invitations. The check and
  // the write run under a per-workspace lock so two concurrent invitations
  // cannot both take the last seat.
  const outcome = await prisma.$transaction(async (tx) => {
    await lockSeatAllocation(tx, tenant.business.id);
    const subscription = await tx.subscription.findUnique({
      where: { businessId: tenant.business.id },
      select: { seats: true },
    });
    const seats = subscription?.seats ?? PLAN.GROWTH.seats;
    const usage = await seatUsageTx(tx, tenant.business.id);
    if (!currentMembership?.isActive && usage.used >= seats) {
      return { kind: "blocked" as const };
    }

    if (existingUser) {
      await tx.membership.upsert({
        where: { userId_businessId: { userId: existingUser.id, businessId: tenant.business.id } },
        update: { role, isActive: true },
        create: {
          userId: existingUser.id,
          businessId: tenant.business.id,
          role,
          invitedBy: tenant.user.id,
        },
      });
      return { kind: "added" as const };
    }

    await tx.invitation.create({
      data: {
        businessId: tenant.business.id,
        email,
        role,
        token,
        invitedById: tenant.user.id,
        expiresAt: new Date(Date.now() + 7 * 86_400_000),
      },
    });
    return { kind: "invited" as const };
  });

  if (outcome.kind === "blocked") redirect("/app/settings?error=seats");

  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: outcome.kind === "added" ? "team.member_added" : "team.invited",
    entityType: outcome.kind === "added" ? "membership" : "invitation",
    metadata: { email, role },
  });

  revalidatePath("/app/settings");
  redirect(outcome.kind === "added" ? "/app/settings?added=1" : `/app/settings?invite=${token}`);
}

export async function updateMemberRole(formData: FormData) {
  const tenant = await guardActive("team.manage");
  const membershipId = text(formData, "membershipId", 40);
  const role = text(formData, "role", 30);

  const membership = await prisma.membership.findFirst({
    where: { id: membershipId, businessId: tenant.business.id },
  });
  if (!membership) redirect("/app/settings");
  if (membership.role === "OWNER") redirect("/app/settings?error=owner");
  if (!ROLES.some((r) => r.value === role) || role === "OWNER") redirect("/app/settings?error=role");

  await prisma.membership.update({ where: { id: membership.id }, data: { role } });
  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "team.role_changed",
    entityType: "membership",
    entityId: membership.id,
    metadata: { role },
  });
  revalidatePath("/app/settings");
}

export async function removeMember(formData: FormData) {
  const tenant = await guardActive("team.manage");
  const membershipId = text(formData, "membershipId", 40);
  const membership = await prisma.membership.findFirst({
    where: { id: membershipId, businessId: tenant.business.id },
  });
  if (!membership) redirect("/app/settings");
  if (membership.role === "OWNER" || membership.userId === tenant.user.id) redirect("/app/settings?error=owner");

  await prisma.membership.update({ where: { id: membership.id }, data: { isActive: false } });
  await logAudit({
    businessId: tenant.business.id,
    userId: tenant.user.id,
    actorName: tenant.user.name,
    action: "team.member_removed",
    entityType: "membership",
    entityId: membership.id,
  });
  revalidatePath("/app/settings");
}

export async function toggleIntegration(formData: FormData) {
  const tenant = await guardActive("settings.manage");
  const provider = text(formData, "provider", 40);
  const existing = await prisma.integrationConfig.findUnique({
    where: { businessId_provider: { businessId: tenant.business.id, provider } },
  });

  if (existing) {
    await prisma.integrationConfig.update({
      where: { id: existing.id },
      data: { enabled: !existing.enabled },
    });
  } else {
    await prisma.integrationConfig.create({
      data: { businessId: tenant.business.id, provider, enabled: true, label: provider },
    });
  }
  revalidatePath("/app/settings");
}

export async function acceptInvite(formData: FormData) {
  const token = text(formData, "token", 80);
  const name = text(formData, "name", 120);
  const password = String(formData.get("password") ?? "");

  const invitation = await prisma.invitation.findUnique({ where: { token } });
  if (!invitation || invitation.acceptedAt || invitation.expiresAt < new Date()) {
    redirect(`/invite/${token}?error=invalid`);
  }

  const business = await prisma.business.findUnique({ where: { id: invitation.businessId } });
  if (!business || !business.isActive) redirect(`/invite/${token}?error=business`);

  const existing = await prisma.user.findUnique({ where: { email: invitation.email } });
  if (existing) {
    // Do not allow taking over an existing account through an invite token.
    redirect(`/invite/${token}?error=exists`);
  }
  if (name.length < 2) redirect(`/invite/${token}?error=name`);
  if (passwordProblem(password)) redirect(`/invite/${token}?error=password`);

  const [{ seats }, seated] = await Promise.all([
    billingState(invitation.businessId),
    prisma.membership.count({ where: { businessId: invitation.businessId, isActive: true } }),
  ]);
  if (seated >= seats) redirect(`/invite/${token}?error=seats`);

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: { name, email: invitation.email, passwordHash: await hashPassword(password) },
    });
    await tx.membership.create({
      data: { userId: created.id, businessId: invitation.businessId, role: invitation.role },
    });
    await tx.invitation.update({ where: { id: invitation.id }, data: { acceptedAt: new Date() } });
    await tx.auditLog.create({
      data: {
        businessId: invitation.businessId,
        userId: created.id,
        actorName: created.name,
        action: "team.invite_accepted",
        entityType: "membership",
      },
    });
    return created;
  });

  await createSession(user.id);
  await setActiveBusiness(invitation.businessId);
  redirect("/app/dashboard");
}
