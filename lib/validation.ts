/**
 * Form validation for server actions.
 *
 * Every action parses its FormData through these helpers and catches
 * `ValidationError` to redirect with a stable error code. Keeping parsing in one
 * place means limits (lengths, enums, password policy) cannot drift between the
 * public site, registration and the authenticated app.
 */

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PASSWORD_MIN_LENGTH = 10;

export class ValidationError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ValidationError";
    this.code = code;
  }
}

/** Stable `?error=` code for a caught validation failure. */
export function errorCode(error: unknown, fallback = "invalid"): string {
  return error instanceof ValidationError ? error.code : fallback;
}

function rawValue(fd: FormData, key: string): string {
  const value = fd.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export function requiredText(
  fd: FormData,
  key: string,
  options: { code?: string; label?: string; min?: number; max?: number } = {}
): string {
  const value = rawValue(fd, key);
  const label = options.label ?? key;
  const code = options.code ?? "missing";
  if (!value) throw new ValidationError(code, `${label} is required.`);
  if (options.min !== undefined && value.length < options.min) {
    throw new ValidationError(code, `${label} is too short.`);
  }
  return options.max === undefined ? value : value.slice(0, options.max);
}

export function optionalText(fd: FormData, key: string, options: { max?: number } = {}): string | null {
  const value = rawValue(fd, key);
  if (!value) return null;
  return options.max === undefined ? value : value.slice(0, options.max);
}

export function emailField(
  fd: FormData,
  key: string,
  options: { code?: string; required?: boolean } = {}
): string {
  const value = rawValue(fd, key).toLowerCase();
  const code = options.code ?? "email";
  if (!value) {
    if (options.required === false) return "";
    throw new ValidationError(code, "An email address is required.");
  }
  if (value.length > 254 || !EMAIL_PATTERN.test(value)) {
    throw new ValidationError(code, "That email address is not valid.");
  }
  return value;
}

export function oneOfField<T extends string>(
  fd: FormData,
  key: string,
  allowed: readonly T[],
  options: { code?: string; fallback?: T } = {}
): T {
  const value = rawValue(fd, key) as T;
  if (allowed.includes(value)) return value;
  if (options.fallback !== undefined) return options.fallback;
  throw new ValidationError(options.code ?? "invalid", `Choose a valid ${key}.`);
}

/** Returns a human-readable problem, or null when the password is acceptable. */
export function passwordProblem(value: string): string | null {
  if (value.length < PASSWORD_MIN_LENGTH) {
    return `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (value.length > 200) return "That password is too long.";
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    return "Include at least one letter and one number.";
  }
  return null;
}

export function passwordField(
  fd: FormData,
  key: string,
  options: { code?: string } = {}
): string {
  const value = String(fd.get(key) ?? "");
  const code = options.code ?? "password";
  if (!value) throw new ValidationError(code, "A password is required.");
  if (passwordProblem(value)) throw new ValidationError(code, "That password is not strong enough.");
  return value;
}

/** URL-safe slug used for workspace addresses. */
export function slugify(value: string, fallback = "workspace"): string {
  return (
    value
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || fallback
  );
}

export function wholeNumber(
  fd: FormData,
  key: string,
  options: { min?: number; max?: number; fallback?: number; code?: string } = {}
): number {
  const value = Number.parseInt(rawValue(fd, key).replace(/[^0-9-]/g, ""), 10);
  if (!Number.isFinite(value)) {
    if (options.fallback !== undefined) return options.fallback;
    throw new ValidationError(options.code ?? "number", `Enter a whole number for ${key}.`);
  }
  const min = options.min ?? Number.NEGATIVE_INFINITY;
  const max = options.max ?? Number.POSITIVE_INFINITY;
  if (value < min || value > max) {
    throw new ValidationError(options.code ?? "number", `${key} is out of range.`);
  }
  return value;
}

/**
 * Only allow same-origin absolute paths as post-login destinations, so a
 * crafted `?next=` cannot bounce a user to another site.
 */
export function safeRedirectPath(value: string | null | undefined, fallback = "/app/dashboard"): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  return value;
}
