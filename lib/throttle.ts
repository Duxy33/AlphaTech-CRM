import "server-only";
import { prisma } from "@/lib/db";

/** Rolling window used to rate-limit sign-in attempts per email address. */
export const LOGIN_WINDOW_MINUTES = 15;
export const LOGIN_MAX_FAILURES = 5;

function windowStart() {
  return new Date(Date.now() - LOGIN_WINDOW_MINUTES * 60 * 1000);
}

/**
 * True when this identifier has failed too often inside the rolling window.
 * Persisted in the database so the limit survives restarts and applies across
 * server instances (an in-memory counter would not).
 */
export async function loginLocked(identifier: string): Promise<boolean> {
  const failures = await prisma.loginAttempt.count({
    where: { identifier, success: false, createdAt: { gte: windowStart() } },
  });
  return failures >= LOGIN_MAX_FAILURES;
}

export async function recordLoginAttempt(
  identifier: string,
  success: boolean,
  ip: string | null
): Promise<void> {
  if (success) {
    await prisma.loginAttempt.deleteMany({ where: { identifier, success: false } });
    return;
  }
  await prisma.loginAttempt.create({ data: { identifier, success: false, ip } });
  // Opportunistic pruning keeps the table bounded without a background worker.
  await prisma.loginAttempt.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
  });
}

export function clientIp(headers: Headers): string | null {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}
