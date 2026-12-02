# Public staging infrastructure plan — AlphaTech Contractor CRM

**Status:** proposal only. Nothing in this document has been purchased, provisioned,
deployed or pointed at DNS. Implementation starts only after approval.

**Prepared:** 2 December 2026
**Scope:** public staging for a controlled pilot (not production), multi-tenant SaaS.
**Assumed domain:** `staging.alphatech.co.zw` (confirm ownership of `alphatech.co.zw`).
**Assumed region:** Frankfurt (`eu-central`) — lowest latency from Zimbabwe among the
shortlisted regions without a South African presence.

---

## 1. What the application actually needs

Verified from the codebase and the PostgreSQL staging run:

| Requirement | Finding | Consequence |
| --- | --- | --- |
| Runtime | Next.js 15.5, React 19, Node 22 | A Node server (`next start`), not an edge/Worker runtime |
| Database | Prisma 6.16.2, PostgreSQL 16 | Native Prisma engine, long-lived connection pool |
| Process model | One Node process, no queue, no cron | A single web service is sufficient today |
| Sessions | Database-backed; `HttpOnly`, `SameSite=Lax`, `Secure` in production | Sticky sessions are **not** required |
| Rate limiting | DB-backed login lockout (5 failures / 15 min per email) | Works across instances; no Redis needed |
| Files | No upload route or adapter | No object storage needed yet |
| Background work | Automations run inline; no scheduler | A worker becomes necessary only for email/reminders |
| Build constraint | `npm run build` runs plain `prisma generate`, which targets the **SQLite** schema | Public build must run `prisma generate --schema prisma/postgres/schema.prisma`; otherwise the deployed client is wrong |
| Memory | 512 MB minimum, 1 GB recommended (existing production guide) | 2 GB gives headroom for Next builds and concurrent requests |

The application is a conventional, stateful CRUD/business app. It benefits more from
predictable database connections and simple operations than from edge rendering.

---

## 2. Hosting assessment

Prices are USD, checked **2 December 2026**, excluding tax/VAT and domain fees.
They assume a low-traffic pilot (tens of concurrent users, &lt;50 GB egress/month).

### Option A — Render web service + Render Postgres (recommended)

| Item | Detail |
| --- | --- |
| App | Render Web Service, Frankfurt, Node 22, `next start`, health check `/api/health` |
| Database | Render Postgres 16, same region, private network, PITR |
| TLS/CDN | Render-managed Let's Encrypt; Cloudflare in front for DNS/WAF/Access |
| Backups | PITR 7 days on Pro workspace + nightly logical dump to R2 |
| Ops burden | Low — no servers, no container registry, managed TLS and deploys |
| Limitations | Single region; fewer edge locations than Vercel; WAF/rate limiting must come from Cloudflare; scaling is manual (instance size / count) |
| Cost | Staging: $25 workspace + $7 (0.5 CPU/512 MB) + $19 DB (1 GB) + ~$3 storage/egress = **~$54–58/mo**. Pilot: $25 + $25 (1 CPU/2 GB) + $19 + ~$3 = **~$72–76/mo** |

**Why it wins:** the app was validated as a long-running `next start` server with a
direct Prisma connection. Render runs exactly that, keeps app and database in one
private network and one bill, provides managed TLS, health checks, zero-downtime
deploys and 7-day PITR, and can host a background worker later without changing
providers. That is the lowest operational risk for a small team.

### Option B — Vercel Pro + Neon Postgres

| Item | Detail |
| --- | --- |
| App | Vercel Pro, Next.js native, serverless/fluid functions |
| Database | Neon Postgres 16 (Launch), pooled connection + direct URL for migrations |
| TLS/CDN | Vercel-managed, global CDN, preview deployments, instant rollback |
| Backups | Neon 7-day history/PITR (Launch), branch-based restore |
| Ops burden | Very low for the app; adds serverless connection-pool tuning and two vendors |
| Limitations | No long-running worker; function duration limits; cold starts; Prisma + pooler configuration (`pgbouncer=true`, `directUrl`); cost can drift with invocation/CPU usage; preview deployments must never point at the staging database |
| Cost | $20 Pro seat + Neon ~$25 (0.25 CU always-on, 10 GB, 7-day history) + ~$3 = **~$48–60/mo**. Free Neon is not acceptable for a pilot (scale-to-zero, 6-hour history) |

**Best if:** the team wants the strongest Next.js platform, global CDN and preview
URLs, and accepts a serverless data path.

### Option C — AWS ECS Fargate + RDS PostgreSQL

| Item | Detail |
| --- | --- |
| App | ECS Fargate task behind an ALB, one region, autoscaling group |
| Database | RDS PostgreSQL 16, single-AZ `db.t4g.micro` for staging; Multi-AZ for pilot |
| TLS/CDN | ACM certificate + ALB; CloudFront optional |
| Backups | RDS automated backups/PITR, 7–35 days; snapshots copied cross-region |
| Ops burden | High — VPC, subnets, security groups, NAT, task definitions, IAM, patching windows, CloudWatch |
| Limitations | Most moving parts and highest baseline cost; needs an operator with AWS experience; NAT gateway alone is ~$32/mo |
| Cost | ALB ~$18–22 + Fargate 0.5 vCPU/1 GB ~$18 + RDS ~$14 + NAT/logs ~$35 = **~$85–110/mo** staging. Pilot with Multi-AZ and 2 tasks: **~$130–170/mo** |

**Best if:** the organisation already runs AWS, needs VPC isolation/compliance
evidence, or expects to scale well beyond a pilot. Overkill today.

### Option D — Hetzner VPS + Coolify + self-managed PostgreSQL (not recommended)

| Item | Detail |
| --- | --- |
| App | Docker/Coolify on a CX22 (2 vCPU/4 GB) in Germany/Finland |
| Database | PostgreSQL on the same host or a second VPS; no managed PITR |
| TLS/CDN | Caddy/Let's Encrypt; Cloudflare optional |
| Backups | DIY `pg_dump` + restic to object storage; restore drills are your job |
| Ops burden | High — OS patching, Docker, DB tuning, failover, monitoring, disk alerts |
| Limitations | Single point of failure; no managed SLA; a compromised host exposes the database; cheapest only if labour is free |
| Cost | ~€5 VPS + €2 volume + €1 IPv4 + €1 backups = **~$10–15/mo** + significant labour |

**Best if:** budget is the hard constraint and someone owns infrastructure full time.
Not appropriate for a customer pilot.

### Comparison summary

| Criterion | Render | Vercel + Neon | AWS | Hetzner DIY |
| --- | --- | --- | --- | --- |
| Next.js fit | Excellent (runs `next start`) | Best-in-class | Good | Good |
| Operational simplicity | High | High (two vendors) | Low | Low |
| Managed PostgreSQL + PITR | Yes (7 days) | Yes (7 days) | Yes (configurable) | No |
| Background worker later | Native | Cron only | Yes | Yes (DIY) |
| Global edge/CDN | Cloudflare | Built-in | CloudFront optional | Cloudflare |
| Baseline staging cost | ~$55 | ~$50 | ~$95 | ~$13 + labour |
| Pilot cost | ~$75 | ~$60 | ~$150 | ~$15 + labour |
| Key risk | Single region | Serverless DB pooling / cost drift | Complexity | Uptime and security are DIY |

**Recommendation: Option A (Render Frankfurt + Render Postgres + Cloudflare).**
Vercel + Neon is the approved fallback if the team prefers a serverless platform;
the code changes are limited to the database URL/pooling and build configuration.

### 2.1 Background processing and file storage (when implemented)

Neither exists in this build, so neither influences today's host choice. Plan for them
now so the pilot does not outgrow the platform:

- **Background processing:** add a Render Background Worker plus a Render Cron Job when
  outbound email/reminders arrive. Both run the same repository and app role; no Redis
  is required because work can be claimed from PostgreSQL with `FOR UPDATE SKIP LOCKED`.
  Vercel can run scheduled functions but not long-lived workers; AWS supports workers
  natively; Hetzner requires a supervisor you operate.
- **File storage:** use **Cloudflare R2** (S3-compatible, private bucket, SSE, lifecycle
  rules) rather than the app server's disk. Render's filesystem is ephemeral; Vercel has
  no persistent disk; AWS would use S3. The app should issue short-lived signed upload /
  download URLs and store only object keys and metadata in PostgreSQL. Budget ~$0.015/GB
  plus operations at pilot volume. No bucket is created in this phase.

---

## 3. Recommended architecture

```mermaid
flowchart TB
  U["Pilot users<br/>browser"] --> CF["Cloudflare<br/>DNS · TLS · WAF · rate limits<br/>Access for /admin and staging allowlist"]
  CF -->|HTTPS, Host preserved| R["Render Web Service — Frankfurt<br/>Next.js 15 · Node 22 · 1 CPU / 2 GB<br/>next start · health /api/health"]
  R -->|private network, TLS| PG[("Render Postgres 16<br/>1 GB RAM · 10 GB disk<br/>PITR 7 days")]
  R -->|errors + releases| S["Sentry<br/>error monitoring"]
  R -->|stdout/stderr| L["Better Stack<br/>logs + uptime checks"]
  PG -->|continuous WAL| PITR["PITR window 7 days"]
  PG -->|nightly pg_dump 03:00 UTC| R2[("Cloudflare R2<br/>encrypted, versioned<br/>30 daily + 12 monthly")]
  R2 -->|monthly restore drill| DRILL["Scratch Postgres<br/>restore verification"]
  CF -.->|Access policy| ADM["/admin and /api/admin<br/>named operators only"]
```

Trust boundaries:

1. **Internet → Cloudflare** — TLS, DDoS, WAF, bot and rate controls. Only 443 is public.
2. **Cloudflare → Render** — HTTPS with a trusted certificate; Host header unchanged.
3. **Render web → Postgres** — private network inside the same region; no public
   database endpoint for application traffic.
4. **Operators → /admin** — application role check plus Cloudflare Access; never
   exposed to tenant users.
5. **Backups → R2** — separate credentials from the app; bucket is private and
   encrypted; no direct browser access.

No background worker is part of this phase. When outbound email/reminders are added,
add a Render Background Worker and a Render Cron Job from the same repository, with
a separate `WORKER_DATABASE_URL` using the same restricted app role.

---

## 4. Domain, DNS and TLS

### 4.1 Names

| Purpose | Name | Notes |
| --- | --- | --- |
| Public staging | `staging.alphatech.co.zw` | Pilot testers and release verification |
| Production (later) | `app.alphatech.co.zw` | Do not create now |
| Optional admin alias | `admin.alphatech.co.zw` | Only if admin is separated later; not required |

Confirm the organisation controls `alphatech.co.zw` and can create records. If it does
not, use a domain the organisation owns; never use a free hostname for a pilot.

### 4.2 DNS records

| Type | Name | Value | Proxy | TTL |
| --- | --- | --- | --- | --- |
| CNAME | `staging` | `alphatech-staging.onrender.com` (value shown by Render) | DNS only during initial certificate issuance, then proxied | 300 s |
| TXT | `_dmarc` (later, when email exists) | policy | — | 3600 s |

Do not add a restrictive CAA record before the certificate is issued: Cloudflare's
edge certificate and Render's origin certificate may use different CAs. Add CAA only
after confirming both CAs, or omit it for staging.

Steps:

1. Add the custom domain in Render **before** creating DNS; Render returns the exact
   CNAME target and a verification value.
2. Create the CNAME at Cloudflare (or the authoritative DNS provider).
3. Wait for Render to issue the Let's Encrypt certificate (`Certificate: issued`).
4. Only then enable the Cloudflare proxy and set **SSL/TLS → Full (strict)**.
5. Set **Always Use HTTPS** and enable **Automatic HTTPS Rewrites**.
6. Verify: `dig +short staging.alphatech.co.zw`, `curl -I https://staging.alphatech.co.zw`
   returns `200`/`307` with a valid certificate chain, and `http://` redirects `301/308`.

### 4.3 TLS

- **Do not use the current self-signed certificate.** Public users must see a valid
  chain; the loopback certificate exists only for local verification.
- Render issues and renews a Let's Encrypt certificate for the custom domain.
  Cloudflare presents its own edge certificate to browsers and validates Render's
  certificate in Full (strict) mode.
- Keep the origin reachable only through Cloudflare where possible (Render does not
  offer IP allowlisting on all plans; use a Cloudflare Authenticated Origin Pull or
  a shared secret header if available). At minimum, Cloudflare hides the origin
  hostname from ordinary users.
- TLS 1.2 minimum; prefer TLS 1.3. Disable obsolete ciphers at Cloudflare.

### 4.4 HTTPS enforcement and cookies

- Render: enable **Redirect to HTTPS** for the service.
- Cloudflare: **Always Use HTTPS** plus HSTS (start with `max-age=15552000`, then
  `31536000`; add `preload` only after the domain is stable).
- The app already sends HSTS and the other baseline headers from `next.config.ts`;
  do not duplicate conflicting values at the edge.
- Session cookies are `Secure` because `NODE_ENV=production`; verify with
  `Set-Cookie: at_session=...; Secure; HttpOnly; SameSite=Lax`.
- `APP_URL` must be the exact HTTPS origin, otherwise invitation links and absolute
  URLs point at the wrong host.
- Add `X-Robots-Tag: noindex, nofollow` for staging (Cloudflare transform rule or
  Next header) so the pilot is not indexed.

Optional hardening (code change, not required for launch): rename cookies to
`__Host-at_session` / `__Host-at_business` (requires `Path=/`, no `Domain`, `Secure`).

### 4.5 Restricting administrative access

- `/admin/**` and `/api/admin/**` are already restricted to `platformRole = SUPER_ADMIN`.
- Add a **Cloudflare Access** application for `staging.alphatech.co.zw/admin*` and
  `/api/admin*` with an explicit email/SSO allowlist and one-time-PIN or IdP login.
  This is defence in depth, not a replacement for the role check.
- For the pilot-testing phase, optionally put the **whole staging host** behind Access
  with an allowlist of tester emails; create a **service token** for Better Stack and
  CI so uptime/tests still work. Do not protect `/api/health` with an interactive
  policy.
- Never share the seeded owner password. Before the host becomes reachable, either
  rotate the seeded owner password to a unique staging value stored in the CI secret
  store (smoke tests use it) or refactor `scripts/smoke.mjs` to create its own
  throwaway tenant. Do not leave the documented demo password active on a public host.

---

## 5. Managed PostgreSQL requirements

### 5.1 Version and compatibility

- Provision **PostgreSQL 16** to match the verified staging version (`16.16`).
- If the provider only offers 17, run the full migration and concurrency suite on 17
  before approving; do not assume compatibility.
- Keep `prisma/postgres/schema.prisma` and `prisma/postgres/migrations/` as the
  deployment source of truth. Do not regenerate or edit `0001_init`.
- The schema uses no enums or native JSON, so it ports cleanly; the two advisory-lock
  fixes are PostgreSQL-specific and already verified.

### 5.2 Connection pooling

- Prefer Render's **internal** connection URL (same region, private network). Set
  Prisma `connection_limit=5` for a single 2 GB instance; database limit is 100.
- If using a pooled URL (Render external pooler, Neon `-pooler`, PgBouncer):
  - append `?pgbouncer=true&connection_limit=5`;
  - add `directUrl = env("DIRECT_DATABASE_URL")` to the PostgreSQL datasource and
    use the direct URL for migrations and `pg_dump`;
  - transaction-mode pooling does not support session-level `SET`; the app does not
    rely on it, but the advisory locks are transaction-scoped and safe.
- Do not open a new Prisma client per request; the singleton in `lib/db.ts` is correct.
- Alert when connections exceed 80% of the plan limit.

### 5.3 Database roles and access restrictions

| Role | Used by | Privileges |
| --- | --- | --- |
| `alphatech_owner` (provider default) | migrations only | Owner; DDL; rotate password after setup |
| `alphatech_app` | web service (and future worker) | `CONNECT`, `USAGE` on `public`, `SELECT/INSERT/UPDATE/DELETE` on tables, `USAGE/SELECT` on sequences; **no DDL, no role creation** |
| `alphatech_backup` | backup job | `pg_read_all_data` or `SELECT` only; separate credential |

```sql
CREATE ROLE alphatech_app LOGIN PASSWORD '<generated>';
GRANT CONNECT ON DATABASE alphatech_staging TO alphatech_app;
GRANT USAGE ON SCHEMA public TO alphatech_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO alphatech_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO alphatech_app;
ALTER DEFAULT PRIVILEGES FOR ROLE alphatech_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO alphatech_app;
ALTER DEFAULT PRIVILEGES FOR ROLE alphatech_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO alphatech_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
```

If the managed provider does not allow additional roles, keep the provider owner role
for the app as a documented exception, never expose the database publicly, and
restrict who can read the environment. Do not run the web process as a superuser.

- Require TLS for every non-private connection (`sslmode=require` / `verify-full`).
- No public database endpoint for app traffic. If the provider exposes one, restrict
  it to the web service's egress addresses or disable it after setup.
- Separate databases/credentials for staging and production; never reuse
  `AUTH_SECRET` or the database password across environments.
- `pg_stat_statements` enabled; log slow queries above 500 ms.

### 5.4 Migrations

1. Take a manual logical backup immediately before every migration.
2. Run migrations **once**, from CI or an operator machine, before the new app version
   receives traffic:
   ```bash
   DATABASE_URL="$DIRECT_DATABASE_URL" npx prisma migrate deploy \
     --schema prisma/postgres/schema.prisma
   ```
3. Verify `_prisma_migrations` shows the new migration as `finished_at` non-null.
4. Use expand/contract for destructive changes: add nullable columns first, backfill,
   switch code, drop later. This keeps the previous app version working during a
   rollback window.
5. Never run `prisma migrate dev`, `db push` or the seed against staging after launch.
6. On a failed migration: stop the deploy, restore PITR to a new instance, fix
   forward, and do not point the app at a half-migrated database.

### 5.5 Backups and retention

| Layer | Frequency | Retention | Storage |
| --- | --- | --- | --- |
| Provider PITR (WAL) | Continuous | 7 days (Pro) | Provider, same region |
| Logical `pg_dump` | Nightly 03:00 UTC | 30 daily | Cloudflare R2, private, SSE |
| Monthly archive | 1st of month | 12 months | R2, object lock/versioning |
| Pre-migration snapshot | On demand | Until next release + 7 days | R2 or provider snapshot |

- RPO: **≤ 15 minutes** with PITR; **≤ 24 hours** for the logical copy.
- RTO: **≤ 2 hours** (provision/repoint a restored instance, deploy current build,
  verify).
- Encrypt backups at rest (SSE) and in transit; store backup credentials separately
  from the application; restrict bucket access to the backup job and named operators.
- Test a restore monthly into a scratch database and record row counts for the 14
  tables used in the staging rehearsal. A backup is not proven until restored.

### 5.6 Restore procedure

1. Choose the target time (just before the incident) and restore PITR to a **new**
   database instance; never overwrite the live one during investigation.
2. Validate: `_prisma_migrations` present, 37 tables, 53 FKs, 84 indexes, row counts
   consistent, `Invoice_quotationId_key` present.
3. Run read-only smoke checks against the restored instance.
4. Repoint `DATABASE_URL` in Render, restart, verify `/api/health` and a login.
5. Keep the old instance stopped but intact until the incident review closes.
6. For a logical backup: `pg_restore --clean --if-exists --no-owner --no-privileges`
   into an empty database, then follow steps 2–4.

### 5.7 Database monitoring

- Provider metrics: CPU, memory, connections, disk, IOPS, replication lag (if HA).
- Alerts: CPU &gt; 80% for 10 min, connections &gt; 80% of limit, disk &gt; 75%,
  PITR/backup failure, any `pg_stat_statements` query &gt; 2 s repeatedly.
- Application checks: `/api/health` performs `SELECT 1` and returns 503 on failure.
- Business checks: `AuditLog` volume, failed `AutomationExecution`, `LoginAttempt`
  spikes.

---

## 6. Security review

### 6.1 Secrets

- Store every value in the Render environment/secret store (or Cloudflare Secrets for
  edge credentials), never in Git, Docker images, build args or `.env` committed to
  the repository. `.gitignore` already excludes `.env`, `.next`, `node_modules`,
  `dev.db`, logs and backups.
- Use different `AUTH_SECRET`, database passwords and `OPENAI_API_KEY` per environment.
- `AUTH_SECRET` ≥ 32 random bytes; rotating it revokes all sessions (expected).
- Restrict who can view/edit environment variables; enable audit logging on the
  hosting account; require MFA on the Render, Cloudflare, Sentry, Better Stack and
  registrar accounts.
- Do not print connection strings or secrets in CI. Avoid `set -x`; Prisma redacts
  passwords in its own errors, but wrap migration output before posting it publicly.
- Sentry: `sendDefaultPii: false`, scrub `authorization`, `cookie`, `password`,
  `token`, `DATABASE_URL`, `AUTH_SECRET`; disable request-body capture.
- Log hygiene: the app does not log credentials; keep it that way. Review any new
  integration before enabling verbose logging.

### 6.2 Authentication and sessions

| Control | Current state | Plan |
| --- | --- | --- |
| Password hashing | scrypt with per-user salt (`s2$...`) | Keep |
| Session token storage | SHA-256 fingerprint in `Session.token` | Keep |
| Cookie flags | `HttpOnly`, `SameSite=Lax`, `Secure` in production | Verify over HTTPS |
| Session lifetime | 30 days, no idle timeout | Accept for pilot; consider 7–14 days later |
| Login throttling | 5 failures / 15 min per email, DB-backed | Add Cloudflare per-IP limit |
| MFA | **Not implemented** | Require Cloudflare Access MFA for `/admin`; tenant MFA is a post-pilot item |
| Password reset / email verification | **Not implemented** | Operationally provision accounts; document as a pilot gap |
| CSRF | Next server-action origin check + explicit API origin check | Keep; verify through the proxy |

### 6.3 Tenant isolation

- Every tenant query filters by `businessId` derived from the session membership; the
  active business cookie is validated against memberships.
- Cross-tenant access returns 404, not 403, to avoid confirming existence.
- No PostgreSQL row-level security. For the pilot, keep the release gate that runs
  cross-tenant tests (smoke + regression). Post-pilot, evaluate RLS as defence in
  depth; Prisma would need a per-request `SET LOCAL app.business_id` and policies.
- Never accept `businessId` from a form without a membership check.

### 6.4 Rate limiting and abuse

- Existing: login lockout per email, timing-equalised unknown-email path.
- Add Cloudflare rules (counts per IP, 1-minute window):
  - `/login` and `/register`: 10 requests/min, challenge/block above.
  - `/api/*`: 60 requests/min.
  - Server-action POSTs (`/app/*`, `/onboarding`, `/login`): 120 requests/min.
  - AI endpoint (when enabled): 10 requests/min per session/IP.
- Enable bot fight mode/managed challenge for staging; keep a bypass for uptime
  checks and CI service tokens.
- Application-level global rate limiting is not implemented; Cloudflare is the
  primary control. Do not claim per-user API quotas.

### 6.5 Origin validation and headers

- `isSameOriginRequest` compares the `Origin` host with the `Host` header. Ensure
  Cloudflare and Render preserve the original Host (they do by default); do not add a
  rewrite that changes it.
- Existing headers: HSTS, `nosniff`, `DENY`, `Referrer-Policy`,
  `Permissions-Policy`. Add a **Content-Security-Policy in report-only mode** first,
  because Next.js inlines bootstrap scripts; then enforce after reviewing reports.
- Consider `Cross-Origin-Opener-Policy: same-origin` and
  `X-DNS-Prefetch-Control: off` after testing.
- Staging: `X-Robots-Tag: noindex`.

### 6.6 Database and administrative access

- App role has DML only; migrations use the owner role from CI, never from the web
  process.
- No shared database superuser in application environment variables.
- Operator access to the database only through the provider console/SSO, with MFA and
  audit logs; no direct public psql from the internet.
- `/admin` behind role check + Cloudflare Access; named operator accounts only.
- Review `AuditLog` and Render/Cloudflare audit events weekly during the pilot.

### 6.7 Security checklist (launch gate)

- [ ] No secret in Git history, build logs or client bundle (`grep` the build output).
- [ ] `AUTH_SECRET` unique per environment and ≥ 32 bytes.
- [ ] Database passwords unique; app role cannot create/drop tables.
- [ ] TLS valid, HTTP redirects, HSTS present, no mixed content.
- [ ] Cookies `Secure; HttpOnly; SameSite=Lax`.
- [ ] `/admin` blocked for non-super-admins and behind Access.
- [ ] Cross-origin POST returns 403; unauthenticated API returns 401.
- [ ] Cross-tenant tests pass on the public host.
- [ ] Login rate limits active at edge and in the app.
- [ ] Sentry PII scrubbing verified with a controlled event.
- [ ] Backups encrypted, restore tested, access limited.
- [ ] Staging `noindex`; seeded demo password rotated to a CI-held value (keep the account active for smoke) or the demo tenant removed.

---

## 7. Monitoring and recovery

### 7.1 Error monitoring

- Add `@sentry/nextjs` (server, client, edge configs), release = git SHA, upload source
  maps in CI. Capture server-action and route-handler exceptions, Prisma errors and
  slow transactions.
- Alert: new issue, error rate &gt; 1% of requests over 5 min, p95 latency &gt; 2 s,
  any unhandled rejection.
- Do not send request bodies, cookies or tenant PII. Use Sentry's default PII
  scrubbing plus a `beforeSend` allowlist.

### 7.2 Uptime and synthetic checks

- Better Stack (free: 10 monitors, 3-minute checks; paid 30-second + on-call):
  - HTTPS `GET https://staging.alphatech.co.zw/api/health` expecting 200 and
    `"database":"up"`.
  - `GET /login` expecting 200 and the AlphaTech title.
  - Optionally a transaction check that signs in with a dedicated synthetic account
    and loads `/app/dashboard`.
- PCI/uptime checks must use a Cloudflare Access service token if staging is behind
  Access.
- Alert channels: email + Slack; SMS/phone escalation for the pilot on-call.

### 7.3 Logs and database health

- Ship Render stdout/stderr and proxy logs to Better Stack or a log drain; retain
  14–30 days. Include request id, status, latency, tenant id (not email/password).
- Database dashboards: connections, CPU, memory, disk, slow queries, locks, deadlocks,
  PITR status. Alert as in §5.7.
- Weekly review: 5xx rate, slowest routes, failed logins, backup age.

### 7.4 Backup and disaster recovery

- PITR + nightly encrypted logical dump to R2, as in §5.5.
- Restore drill monthly; record date, backup id, row counts, duration, operator.
- Document a **break-glass** path: provider status page → restore new instance →
  repoint env → deploy current build → verify.
- Keep an offline copy of the runbook, provider account recovery codes and the
  escalation list.

### 7.5 Rollback

| Scenario | Action |
| --- | --- |
| Bad app release, schema compatible | Render → Rollback to previous deploy (or redeploy previous commit); verify health + login; keep DB unchanged |
| Bad migration, app still compatible | Roll back the app; fix forward with a new migration; do not down-migrate in place |
| Bad migration, data affected | Restore PITR to a new instance at the pre-migration timestamp, validate, repoint, then investigate |
| Compromised secret | Rotate `AUTH_SECRET` (all sessions invalidated), DB password, OpenAI key; redeploy; review `LoginAttempt`/`AuditLog`; notify per policy |
| Provider regional outage | Restore latest logical dump to a pre-provisioned standby in another region (documented, tested quarterly) |

Target rollback time: **&lt; 15 minutes** for an app release; **&lt; 2 hours** for a
database restore.

---

## 8. Estimated monthly costs

Assumptions: one staging environment, low pilot traffic, USD list prices on
2 Dec 2026, no tax, one part-time operator. Domain renewal is separate.

| Line item | Staging | Pilot |
| --- | ---: | ---: |
| Render workspace (Pro, 7-day PITR) | $25 | $25 |
| Render web service | $7 (0.5 CPU/512 MB) | $25 (1 CPU/2 GB) |
| Render Postgres 16 (1 GB RAM) | $19 | $19 |
| Postgres storage/egress (~10 GB) | ~$3 | ~$3 |
| Cloudflare (DNS, TLS, Access, basic WAF) | $0 | $0–20 (Pro if advanced WAF) |
| Sentry | $0 (Developer) | $0–26 (Team for >1 user) |
| Better Stack uptime/logs | $0 (free tier) | $0–34 (on-call responder) |
| Cloudflare R2 backups (~10 GB + ops) | ~$1 | ~$1 |
| Domain (`.co.zw`, annualised estimate) | ~$3 | ~$3 |
| **Total** | **~$54–58/mo** | **~$72–120/mo** |

Vercel + Neon equivalent: **~$50 staging / ~$60–90 pilot**. AWS equivalent:
**~$95 staging / ~$150–190 pilot**. Hetzner DIY: **~$13–18/mo** plus labour and
unmanaged risk.

Cost controls: set Render spend alerts, Cloudflare billing alerts and Sentry quotas;
review monthly. Do not enable paid HA/Multi-AZ until the pilot justifies it.

---

## 9. Pre-implementation code changes (approval required)

These are small, reviewable changes; none are made in this phase.

1. **Build against PostgreSQL:** add
   `"build:postgres": "prisma generate --schema prisma/postgres/schema.prisma && next build"`
   and use `npm ci && npm run build:postgres` on the host. Do **not** use
   `npm run build`: it runs the default `prisma generate` (SQLite) and would overwrite
   the PostgreSQL client.
2. **Pooled connections (only if using a pooler):** add
   `directUrl = env("DIRECT_DATABASE_URL")` to `prisma/postgres/schema.prisma`.
3. **Sentry:** add `@sentry/nextjs` and the three config files; no behaviour change.
4. **Security headers:** add CSP report-only and `X-Robots-Tag` for staging.
5. **Node version pin:** add `.node-version` (`22`) or `engines.node` so Render builds
   reproducibly.
6. **Test harness ergonomics:** let `scripts/smoke.mjs`, `regression.mjs` and
   `staging/concurrency.mjs` skip the `.env` file when CI provides variables, so the
   public-host suites can run from CI without writing secrets to disk.

---

## 10. Approval gates

- [ ] Approve hosting choice (Render recommended) and monthly budget.
- [ ] Confirm domain control and the exact staging hostname.
- [ ] Approve the pre-implementation code changes in §9.
- [ ] Approve the backup retention (30 daily / 12 monthly) and RPO/RTO targets.
- [ ] Name the operators who will hold Render/Cloudflare/Sentry access and require MFA.
- [ ] Decide whether the whole staging site is behind Cloudflare Access or only `/admin`.

No purchase, DNS change, deployment or customer-data migration happens before these
are approved.

---

## 11. Sources (prices and platform capabilities)

- Vercel pricing / Pro plan: <https://vercel.com/pricing>,
  <https://vercel.com/docs/plans/pro-plan>
- Neon plans and pooling: <https://neon.com/docs/introduction/plans>,
  <https://neon.com/docs/connect/connection-pooling>
- Render pricing, Postgres backups/PITR and plans: <https://render.com/pricing>,
  <https://render.com/docs/postgresql-backups>, <https://render.com/docs/compute-plans>
- AWS RDS PostgreSQL pricing: <https://aws.amazon.com/rds/postgresql/pricing/>;
  AWS Fargate pricing: <https://aws.amazon.com/fargate/pricing/>
- Sentry pricing: <https://sentry.io/pricing>
- Better Stack pricing: <https://betterstack.com/pricing>
- Cloudflare Zero Trust/Access and DNS: <https://www.cloudflare.com/zero-trust/>,
  <https://developers.cloudflare.com/dns/>

Prices change; re-check before purchase. Estimates exclude tax, support plans and
one-off migration effort.
