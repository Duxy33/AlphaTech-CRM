/**
 * Server environment access.
 *
 * Values are validated lazily (at the point of use) rather than at import time
 * so `next build` can run without production secrets, while the first request
 * that actually needs a secret fails with an actionable message instead of
 * silently deriving sessions from an empty string.
 */

function optional(name: string): string {
  return process.env[name]?.trim() ?? "";
}

export function authSecret(): string {
  const value = optional("AUTH_SECRET");
  if (!value) {
    throw new Error(
      "AUTH_SECRET is not set. Generate one with `node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"` and add it to .env (see .env.example)."
    );
  }
  return value;
}
