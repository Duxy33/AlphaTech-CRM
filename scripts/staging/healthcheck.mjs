/**
 * Uptime check for the staging deployment. Exits non-zero when the health
 * endpoint is unreachable or reports a degraded database.
 *
 * Usage: node scripts/staging/healthcheck.mjs [baseUrl]
 * Set NODE_TLS_REJECT_UNAUTHORIZED=0 only for the self-signed staging cert.
 */
const base = (process.argv[2] ?? process.env.STAGING_URL ?? "https://127.0.0.1:3443").replace(/\/+$/, "");

try {
  const res = await fetch(`${base}/api/health`, { redirect: "manual" });
  const body = await res.json().catch(() => ({}));
  if (res.status !== 200 || body.status !== "ok") {
    console.error(`DEGRADED ${res.status} ${JSON.stringify(body)}`);
    process.exit(1);
  }
  console.log(`OK ${res.status} database=${body.database} latency=${body.latencyMs}ms`);
} catch (error) {
  console.error(`UNREACHABLE ${error.message}`);
  process.exit(2);
}
