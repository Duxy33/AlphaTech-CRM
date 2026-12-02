import "server-only";
import { redirect } from "next/navigation";
import { requireTenant, type TenantContext } from "@/lib/auth";
import { can, type Permission } from "@/lib/rbac";
import { isSubscriptionBlocked } from "@/lib/subscription";

/** Resolves the active tenant and enforces a server-side permission. */
export async function guard(permission: Permission): Promise<TenantContext> {
  const tenant = await requireTenant();
  if (!can(tenant.role, permission)) {
    redirect("/app/dashboard?denied=" + encodeURIComponent(permission));
  }
  return tenant;
}

/**
 * Permission check plus commercial access. Used by every action that creates
 * or changes business records: an expired trial, cancelled plan or long-past-due
 * account can still read and export its data, but cannot add new work.
 */
export async function guardActive(permission: Permission): Promise<TenantContext> {
  const tenant = await guard(permission);
  if (await isSubscriptionBlocked(tenant.business.id)) {
    redirect("/app/dashboard?billing=blocked");
  }
  return tenant;
}

