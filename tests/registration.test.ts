import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import {
  DUPLICATE_EMAIL_REDIRECT,
  isDuplicateEmailViolation,
  isSlugConstraintViolation,
  registerWithSlugRetry,
  slugCandidates,
} from "../lib/registration";

function uniqueViolation(target: string[]) {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "6.16.2",
    meta: { target },
  });
}

test("registration: a Business.slug collision retries the next candidate in a fresh transaction", async () => {
  const events: string[] = [];
  const attempted: string[] = [];

  const outcome = await registerWithSlugRetry("Hillside Builders", async (slug) => {
    attempted.push(slug);
    events.push(`begin:${slug}`);
    if (slug === "hillside-builders") {
      events.push(`rollback:${slug}`);
      throw uniqueViolation(["slug"]);
    }
    events.push(`commit:${slug}`);
    return { businessId: "biz_1", slug };
  });

  assert.deepEqual(attempted, ["hillside-builders", "hillside-builders-1"]);
  // Each attempt is its own transaction: the failed one rejected (rolled back)
  // before the next candidate began.
  assert.deepEqual(events, [
    "begin:hillside-builders",
    "rollback:hillside-builders",
    "begin:hillside-builders-1",
    "commit:hillside-builders-1",
  ]);
  assert.equal(outcome.status, "created");
  if (outcome.status !== "created") return;
  assert.equal(outcome.result.slug, "hillside-builders-1");
});

test("registration: a candidate only failed once is not retried twice", async () => {
  const attempted: string[] = [];

  const outcome = await registerWithSlugRetry("Acme", async (slug) => {
    attempted.push(slug);
    if (attempted.length === 1) throw uniqueViolation(["slug"]);
    return slug;
  });

  assert.deepEqual(attempted, ["acme", "acme-1"]);
  assert.equal(outcome.status, "created");
});

test("registration: exhausted slug candidates rethrow the last collision", async () => {
  let calls = 0;

  await assert.rejects(
    registerWithSlugRetry("Acme", async () => {
      calls += 1;
      throw uniqueViolation(["slug"]);
    }),
    (error: unknown) => isSlugConstraintViolation(error)
  );

  assert.equal(calls, slugCandidates("Acme").length);
});

test("registration: a User.email collision resolves to /register?error=exists without retrying", async () => {
  let calls = 0;

  const outcome = await registerWithSlugRetry("Acme", async () => {
    calls += 1;
    throw uniqueViolation(["email"]);
  });

  assert.equal(calls, 1);
  assert.equal(DUPLICATE_EMAIL_REDIRECT, "/register?error=exists");
  assert.equal(outcome.status, "duplicate-email");
  if (outcome.status !== "duplicate-email") return;
  assert.equal(outcome.redirectTo, "/register?error=exists");
});

test("registration: only single-column slug and email targets are classified", () => {
  assert.equal(isSlugConstraintViolation(uniqueViolation(["slug"])), true);
  assert.equal(isDuplicateEmailViolation(uniqueViolation(["email"])), true);

  // A compound unique key (Membership) is never mistaken for a single column.
  assert.equal(isSlugConstraintViolation(uniqueViolation(["userId", "businessId"])), false);
  assert.equal(isDuplicateEmailViolation(uniqueViolation(["userId", "businessId"])), false);

  // Other unique columns in the same transaction are not retried or mapped.
  assert.equal(isDuplicateEmailViolation(uniqueViolation(["businessId"])), false);
  assert.equal(isSlugConstraintViolation(uniqueViolation(["token"])), false);

  // Non-unique and non-Prisma errors fall through to the caller.
  const foreignKey = new Prisma.PrismaClientKnownRequestError("Foreign key constraint failed", {
    code: "P2003",
    clientVersion: "6.16.2",
  });
  assert.equal(isSlugConstraintViolation(foreignKey), false);
  assert.equal(isDuplicateEmailViolation(foreignKey), false);
  assert.equal(isSlugConstraintViolation(new Error("P2002")), false);
  assert.equal(isDuplicateEmailViolation(null), false);
});

test("registration: an unrelated failure is rethrown and stops the retry loop", async () => {
  let calls = 0;

  await assert.rejects(
    registerWithSlugRetry("Acme", async () => {
      calls += 1;
      throw new Error("connection lost");
    }),
    /connection lost/
  );

  assert.equal(calls, 1);
});
