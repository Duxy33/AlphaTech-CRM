import { Prisma } from "@prisma/client";
import { slugify } from "./validation";

/**
 * Redirect target for a duplicate email. Shared by the pre-check in
 * registerAction and the duplicate-email race handled after a transaction, so
 * both paths land on the same message.
 */
export const DUPLICATE_EMAIL_REDIRECT = "/register?error=exists";

/**
 * Generates slug candidates for a business name: the base slug first, then
 * base-1, base-2, ... up to a bounded number of attempts.
 */
export function slugCandidates(businessName: string): string[] {
  const base = slugify(businessName);
  const candidates: string[] = [base];
  for (let i = 1; i <= 20; i += 1) {
    candidates.push(`${base}-${i}`);
  }
  return candidates;
}

/**
 * The single column named by a Prisma P2002 (unique constraint) error.
 *
 * Prisma surfaces the violated constraint's columns in error.meta.target, e.g.
 * ["slug"] for Business.slug or ["email"] for User.email. A compound key
 * reports several columns and is never treated as one of them.
 */
function uniqueViolationColumn(error: unknown): string | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return null;
  if (error.code !== "P2002") return null;
  const target = (error.meta as { target?: string[] } | null)?.target;
  if (!Array.isArray(target) || target.length !== 1) return null;
  return target[0];
}

/** True only for a P2002 on Business.slug, the one violation worth retrying. */
export function isSlugConstraintViolation(error: unknown): boolean {
  return uniqueViolationColumn(error) === "slug";
}

/**
 * True only for a P2002 on User.email. In the registration transaction
 * User.email is the only unique email column written (Business.email is not
 * unique), so the target is attributable to that row.
 */
export function isDuplicateEmailViolation(error: unknown): boolean {
  return uniqueViolationColumn(error) === "email";
}

export type RegistrationOutcome<T> =
  | { status: "created"; result: T }
  | { status: "duplicate-email"; redirectTo: typeof DUPLICATE_EMAIL_REDIRECT };

/**
 * Runs `attempt` once per slug candidate. Each attempt is expected to be its
 * own transaction: the rejection is awaited before the loop continues, so a
 * failed transaction has rolled back before the next candidate starts.
 *
 * Only a Business.slug violation is retried. A User.email violation means a
 * concurrent sign-up took the address, which resolves to the pre-check's
 * redirect. Anything else is thrown.
 */
export async function registerWithSlugRetry<T>(
  businessName: string,
  attempt: (slug: string) => Promise<T>,
): Promise<RegistrationOutcome<T>> {
  let lastError: unknown = null;

  for (const slug of slugCandidates(businessName)) {
    try {
      return { status: "created", result: await attempt(slug) };
    } catch (error) {
      lastError = error;
      if (isSlugConstraintViolation(error)) continue;
      if (isDuplicateEmailViolation(error)) {
        return { status: "duplicate-email", redirectTo: DUPLICATE_EMAIL_REDIRECT };
      }
      throw error;
    }
  }

  throw lastError;
}
