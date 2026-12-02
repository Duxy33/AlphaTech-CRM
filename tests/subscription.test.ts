import test from "node:test";
import assert from "node:assert/strict";
import { evaluateBilling } from "../lib/billing-rules";

const NOW = Date.UTC(2026, 11, 2);
const days = (n: number) => new Date(NOW + n * 86_400_000);

test("billing: active plan is allowed even after its period end", () => {
  const decision = evaluateBilling(
    { status: "ACTIVE", trialEndsAt: days(-60), currentPeriodEnd: days(-5) },
    NOW
  );
  assert.equal(decision.blocked, false);
  assert.equal(decision.reason, null);
  assert.equal(decision.daysLeft, -5);
});

test("billing: trial is allowed until it expires", () => {
  assert.equal(evaluateBilling({ status: "TRIAL", trialEndsAt: days(3), currentPeriodEnd: null }, NOW).blocked, false);
  assert.equal(evaluateBilling({ status: "TRIAL", trialEndsAt: days(0), currentPeriodEnd: null }, NOW).blocked, false);
  const expired = evaluateBilling({ status: "TRIAL", trialEndsAt: days(-1), currentPeriodEnd: null }, NOW);
  assert.equal(expired.blocked, true);
  assert.match(expired.reason ?? "", /trial has ended/i);
});

test("billing: cancelled is blocked immediately", () => {
  const decision = evaluateBilling({ status: "CANCELLED", trialEndsAt: null, currentPeriodEnd: days(20) }, NOW);
  assert.equal(decision.blocked, true);
  assert.match(decision.reason ?? "", /cancelled/i);
});

test("billing: past due keeps a seven-day grace window", () => {
  // Period ended two days ago: still inside the grace window.
  assert.equal(
    evaluateBilling({ status: "PAST_DUE", trialEndsAt: null, currentPeriodEnd: days(-2) }, NOW).blocked,
    false
  );
  // Period ended 8 days ago: grace exhausted.
  assert.equal(
    evaluateBilling({ status: "PAST_DUE", trialEndsAt: null, currentPeriodEnd: days(-8) }, NOW).blocked,
    true
  );
});

test("billing: unknown status does not invent a lockout", () => {
  assert.equal(evaluateBilling({ status: "SOMETHING_NEW", trialEndsAt: null, currentPeriodEnd: null }, NOW).blocked, false);
});
