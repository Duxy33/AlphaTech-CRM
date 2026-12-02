/**
 * Origin check for route handlers.
 *
 * Server actions get a built-in same-origin check from Next.js, but plain
 * `app/api/**` POST handlers do not. Browser requests send `Origin`; when it is
 * absent we fall back to `Sec-Fetch-Site` so non-browser clients without either
 * header are still allowed (they cannot ride a victim's session cookie).
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      // Compare hosts, not schemes: a reverse proxy may terminate TLS, and
      // Next normalises request.url, but the Host header is what the browser
      // actually addressed.
      const host = request.headers.get("host");
      const originUrl = new URL(origin);
      return host ? originUrl.host === host : originUrl.host === new URL(request.url).host;
    } catch {
      return false;
    }
  }
  const site = request.headers.get("sec-fetch-site");
  return site === null || site === "same-origin" || site === "none";
}
