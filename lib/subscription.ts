import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { PLAN, type PlanId } from "@/lib/plans";
import { evaluateBilling } from "@/lib/billing-rules";

/**
 * Commercial access state for one workspace.
 *
 * The rules are enforced server-side (see `guardActive` in lib/guard.ts and the
 * seat checks in app/actions/settings.ts). Reads stay available so a workspace
 * can still export its data while billing is being resolved; writes stop.
 *
 * - No subscription record: allowed (legacy workspaces are never locked out).
 * - ACTIVE: allowed. A lapsed period is surfaced for renewal, not enforced,
 *   because renewals are handled by the Super Admin rather than a card charge.
 * - TRIAL: allowed until `trialEndsAt`.
 * - PAST_DUE: allowed for a 7-day grace period after the period end.
 * - CANCELLED: blocked.
 */
export type BillingState = {
  hasSubscription: boolean;
  plan: string;
  planName: string;
  status: string;
  seats: number;
  priceCents: number;
  currency: string;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  daysLeft: number | null;
  blocked: boolean;
  reason: string | null;
};

export async function billingState(businessId: string): Promise<BillingState> {
  const sub = await prisma.subscription.findUnique({ where: { businessId } });

  if (!sub) {
    return {
      hasSubscription: false,
      plan: "GROWTH",
      planName: PLAN.GROWTH.name,
      status: "ACTIVE",
      seats: PLAN.GROWTH.seats,
      priceCents: PLAN.GROWTH.priceCents,
      currency: "USD",
      trialEndsAt: null,
      currentPeriodEnd: null,
      daysLeft: null,
      blocked: false,
      reason: null,
    };
  }

  const plan = PLAN[sub.plan as PlanId] ?? PLAN.GROWTH;
  const { blocked, reason, daysLeft } = evaluateBilling({
    status: sub.status,
    trialEndsAt: sub.trialEndsAt,
    currentPeriodEnd: sub.currentPeriodEnd,
  });

  return {
    hasSubscription: true,
    plan: sub.plan,
    planName: plan.name,
    status: sub.status,
    seats: sub.seats,
    priceCents: sub.priceCents,
    currency: sub.currency,
    trialEndsAt: sub.trialEndsAt,
    currentPeriodEnd: sub.currentPeriodEnd,
    daysLeft,
    blocked,
    reason,
  };
}

export async function isSubscriptionBlocked(businessId: string): Promise<boolean> {
  return (await billingState(businessId)).blocked;
}

/** Active memberships plus unexpired pending invitations. */
export async function seatUsage(businessId: string) {
  const [members, pending] = await Promise.all([
    prisma.membership.count({ where: { businessId, isActive: true } }),
    prisma.invitation.count({
      where: { businessId, acceptedAt: null, expiresAt: { gt: new Date() } },
    }),
  ]);
  return { members, pending, used: members + pending };
}

/**
 * Serialises seat allocation for one workspace. PostgreSQL needs this because
 * two concurrent invitations can both read the same usage and both pass the
 * limit check; SQLite already serialises writers, so it is skipped there.
 */
export async function lockSeatAllocation(tx: Prisma.TransactionClient, businessId: string) {
  if ((process.env.DATABASE_URL ?? "").startsWith("postgres")) {
    await tx.$queryRawUnsafe(
      "SELECT pg_advisory_xact_lock(hashtext($1::text))::text AS locked",
      `seats:${businessId}`
    );
  }
}

/** Seat usage read inside a transaction, after `lockSeatAllocation`. */
export async function seatUsageTx(tx: Prisma.TransactionClient, businessId: string) {
  const [members, pending] = await Promise.all([
    tx.membership.count({ where: { businessId, isActive: true } }),
    tx.invitation.count({
      where: { businessId, acceptedAt: null, expiresAt: { gt: new Date() } },
    }),
  ]);
  return { members, pending, used: members + pending };
}
