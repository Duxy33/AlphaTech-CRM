/**
 * Shared FormData parsing for server actions.
 *
 * Keeping these helpers in one place stops length limits, enum membership and
 * currency validation from drifting between domain action files.
 */
import { isSupportedCurrency } from "@/lib/money";

export function text(fd: FormData, key: string, max = 500): string {
  return String(fd.get(key) ?? "").trim().slice(0, max);
}

export function date(fd: FormData, key: string): Date | null {
  const raw = text(fd, key);
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** An allowed value from a fixed list, or the fallback when it is not one. */
export function oneOf<T extends string>(value: string, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

/** Currency submitted by the client, rejected silently to the workspace base. */
export function currencyOr(fd: FormData, key: string, fallback: string): string {
  const raw = text(fd, key, 8);
  return isSupportedCurrency(raw) ? raw : fallback;
}
