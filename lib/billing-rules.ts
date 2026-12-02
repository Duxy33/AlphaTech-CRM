/**
 * Pure subscription rules (no database, no server-only import) so the
 * enforcement decision can be unit tested directly.
 *
 * Renewals are handled by the Super Admin rather than an automatic card charge,
 * so an ACTIVE plan that has passed its period end is surfaced for renewal but
 * is not locked out. Cancelled accounts are blocked immediately, expired trials
 * are blocked, and PAST_DUE keeps a seven-day grace window.
 */
export type BillingInput = {
  status: string;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
};

export type BillingDecision = {
  blocked: boolean;
  reason: string | null;
  daysLeft: number | null;
};

export const PAST_DUE_GRACE_DAYS = 7;
export const DAY_MS = 86_400_000;

export function evaluateBilling(input: BillingInput, now: number = Date.now()): BillingDecision {
  let blocked = false;
  let reason: string | null = null;

  if (input.status === "CANCELLED") {
    blocked = true;
    reason = "This subscription is cancelled.";
  } else if (input.status === "TRIAL" && input.trialEndsAt && input.trialEndsAt.getTime() < now) {
    blocked = true;
    reason = "The free trial has ended. Choose a plan to keep recording new work.";
  } else if (
    input.status === "PAST_DUE" &&
    (!input.currentPeriodEnd ||
      now > input.currentPeriodEnd.getTime() + PAST_DUE_GRACE_DAYS * DAY_MS)
  ) {
    blocked = true;
    reason = "Payment is past due. Settle the balance to resume new work.";
  }

  const anchor = input.status === "TRIAL" ? input.trialEndsAt : input.currentPeriodEnd;
  const daysLeft = anchor ? Math.ceil((anchor.getTime() - now) / DAY_MS) : null;

  return { blocked, reason, daysLeft };
}
