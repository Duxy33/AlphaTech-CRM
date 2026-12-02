import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { authSecret } from "@/lib/env";
import type { Role } from "@/lib/rbac";

// Re-exported so existing callers keep importing auth primitives from one place,
// while the crypto itself stays in a pure module that unit tests can execute.
export { hashPassword, verifyPassword } from "@/lib/password";

const SESSION_COOKIE = "at_session";
const BUSINESS_COOKIE = "at_business";
const SESSION_DAYS = 30;

export function sessionFingerprint(token: string) {
  return createHash("sha256").update(token + authSecret()).digest("hex");
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const hdrs = await headers();
  await prisma.session.create({
    data: {
      token: sessionFingerprint(token),
      userId,
      expiresAt,
      userAgent: hdrs.get("user-agent")?.slice(0, 240) ?? null,
      ip: hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    },
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { token: sessionFingerprint(token) } });
  }
  jar.delete(SESSION_COOKIE);
  jar.delete(BUSINESS_COOKIE);
}

export const getCurrentUser = cache(async () => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { token: sessionFingerprint(token) },
    include: {
      user: {
        include: {
          memberships: {
            where: { isActive: true },
            include: { business: true },
          },
        },
      },
    },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  if (!session.user.isActive) return null;
  return session.user;
});

export type TenantContext = {
  user: {
    id: string;
    name: string;
    email: string;
    platformRole: string;
    avatarColor: string;
  };
  business: {
    id: string;
    name: string;
    slug: string;
    industry: string;
    baseCurrency: string;
    taxRate: number;
    quotePrefix: string;
    invoicePrefix: string;
    targetCents: number;
    logoColor: string;
    timezone: string;
    country: string;
  };
  role: Role;
  memberships: { businessId: string; name: string; slug: string; role: string }[];
};

export const getTenant = cache(async (): Promise<TenantContext | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const active = user.memberships.filter((m) => m.business.isActive);
  if (!active.length) return null;

  const jar = await cookies();
  const preferred = jar.get(BUSINESS_COOKIE)?.value;
  const membership = active.find((m) => m.businessId === preferred) ?? active[0];

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      platformRole: user.platformRole,
      avatarColor: user.avatarColor,
    },
    business: {
      id: membership.business.id,
      name: membership.business.name,
      slug: membership.business.slug,
      industry: membership.business.industry,
      baseCurrency: membership.business.baseCurrency,
      taxRate: membership.business.taxRate,
      quotePrefix: membership.business.quotePrefix,
      invoicePrefix: membership.business.invoicePrefix,
      targetCents: membership.business.targetCents,
      logoColor: membership.business.logoColor,
      timezone: membership.business.timezone,
      country: membership.business.country,
    },
    role: membership.role as Role,
    memberships: active.map((m) => ({
      businessId: m.businessId,
      name: m.business.name,
      slug: m.business.slug,
      role: m.role,
    })),
  };
});

/** Requires an authenticated user with an active business workspace. */
export async function requireTenant(): Promise<TenantContext> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const tenant = await getTenant();
  if (!tenant) redirect("/onboarding");
  return tenant;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireSuperAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.platformRole !== "SUPER_ADMIN") redirect("/app/dashboard");
  return user;
}

export async function setActiveBusiness(businessId: string) {
  const jar = await cookies();
  jar.set(BUSINESS_COOKIE, businessId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
}
