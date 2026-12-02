"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { PLAN } from "@/lib/plans";
import { oneOfField, requiredText, wholeNumber } from "@/lib/validation";

function text(fd: FormData, key: string, max = 200) {
  return String(fd.get(key) ?? "").trim().slice(0, max);
}

const PLATFORM_ROLES = ["USER", "SUPER_ADMIN"] as const;
const SUBSCRIPTION_STATUSES = ["TRIAL", "ACTIVE", "PAST_DUE", "CANCELLED"] as const;
const PLAN_IDS = ["STARTER", "GROWTH", "SCALE", "ENTERPRISE"] as const;

export async function setBusinessActive(formData: FormData) {
  const admin = await requireSuperAdmin();
  const id = text(formData, "id", 40);
  const business = await prisma.business.findUnique({ where: { id } });
  if (!business) redirect("/admin/businesses");

  await prisma.business.update({ where: { id: business.id }, data: { isActive: !business.isActive } });
  await logAudit({
    businessId: business.id,
    userId: admin.id,
    actorName: admin.name,
    action: business.isActive ? "platform.business_suspended" : "platform.business_reactivated",
    entityType: "business",
    entityId: business.id,
  });
  revalidatePath("/admin/businesses");
  revalidatePath("/admin/dashboard");
}

export async function updateSubscription(formData: FormData) {
  const admin = await requireSuperAdmin();
  const businessId = requiredText(formData, "businessId", { code: "id", max: 40 });
  const plan = oneOfField(formData, "plan", PLAN_IDS, { code: "plan" });
  const status = oneOfField(formData, "status", SUBSCRIPTION_STATUSES, { code: "status" });
  const seats = wholeNumber(formData, "seats", { code: "seats", min: 1, max: 10_000, fallback: 1 });
  const priceCents = PLAN[plan].priceCents;

  const sub = await prisma.subscription.findUnique({ where: { businessId } });
  if (!sub) redirect("/admin/subscriptions");

  await prisma.subscription.update({
    where: { businessId },
    data: {
      plan,
      status,
      seats,
      priceCents,
      currentPeriodEnd:
        status === "ACTIVE" && !sub.currentPeriodEnd
          ? new Date(Date.now() + 30 * 86_400_000)
          : sub.currentPeriodEnd,
    },
  });

  await logAudit({
    businessId,
    userId: admin.id,
    actorName: admin.name,
    action: "platform.subscription_updated",
    entityType: "subscription",
    metadata: { plan, status, seats },
  });
  revalidatePath("/admin/subscriptions");
}

export async function setUserActive(formData: FormData) {
  const admin = await requireSuperAdmin();
  const id = text(formData, "id", 40);
  if (id === admin.id) redirect("/admin/users?error=self");

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) redirect("/admin/users");

  const nextActive = !user.isActive;
  await prisma.user.update({ where: { id: user.id }, data: { isActive: nextActive } });
  // Suspending an account must end its existing sessions immediately;
  // restoring it must not resurrect them.
  if (!nextActive) {
    await prisma.session.deleteMany({ where: { userId: user.id } });
    await prisma.loginAttempt.deleteMany({ where: { identifier: user.email } });
  }
  await logAudit({
    userId: admin.id,
    actorName: admin.name,
    action: user.isActive ? "platform.user_suspended" : "platform.user_reactivated",
    entityType: "user",
    entityId: user.id,
  });
  revalidatePath("/admin/users");
}

export async function setPlatformRole(formData: FormData) {
  const admin = await requireSuperAdmin();
  const id = text(formData, "id", 40);
  if (id === admin.id) redirect("/admin/users?error=self");
  let role: (typeof PLATFORM_ROLES)[number];
  try {
    role = oneOfField(formData, "platformRole", PLATFORM_ROLES, { code: "role" });
  } catch {
    redirect("/admin/users?error=role");
  }

  await prisma.user.update({ where: { id }, data: { platformRole: role } });
  await logAudit({
    userId: admin.id,
    actorName: admin.name,
    action: "platform.role_changed",
    entityType: "user",
    entityId: id,
    metadata: { role },
  });
  revalidatePath("/admin/users");
}

export async function updateInquiryStatus(formData: FormData) {
  const admin = await requireSuperAdmin();
  const id = text(formData, "id", 40);
  const status = text(formData, "status", 20);
  if (!["NEW", "CONTACTED", "CLOSED"].includes(status)) redirect("/admin/settings");

  await prisma.contactInquiry.update({
    where: { id },
    data: { status, handledAt: status === "CLOSED" ? new Date() : null },
  });
  revalidatePath("/admin/settings");
}
