# Deployment and rollback runbook — public staging

Companion to [`PUBLIC_STAGING_PLAN.md`](./PUBLIC_STAGING_PLAN.md). This runbook is
written for the recommended **Render + Render Postgres + Cloudflare** topology. It is
a procedure, not an authorisation: do not execute it until the plan is approved.

**Target:** `https://staging.alphatech.co.zw`
**Region:** Frankfurt
**Release source:** the repository commit that passed local `typecheck`, `test`,
`build`, smoke, regression and concurrency.

> **Critical build detail.** `npm run build` runs `prisma generate` against the
> **SQLite** schema. On a public host the build must target
> `prisma/postgres/schema.prisma` and must not run the default `prisma generate`
> afterwards, or the deployed client will be the wrong engine.

---

## 1. Environment variable reference (no secret values)

Set these in Render → Environment (or the platform secret store). Mark every value
except `APP_URL`/`NODE_ENV` as **secret**; never commit them.

| Name | Required | Example / format | Notes |
| --- | --- | --- | --- |
| `NODE_ENV` | Yes | `production` | Enables `Secure` cookies and production React |
| `DATABASE_URL` | Yes | `postgresql://alphatech_app:<password>@<internal-host>:5432/alphatech_staging?schema=public&connection_limit=5&sslmode=require` | App role, private host; add `pgbouncer=true` only for a pooled URL |
| `DIRECT_DATABASE_URL` | If pooled | `postgresql://alphatech_owner:<password>@<direct-host>:5432/alphatech_staging?schema=public&sslmode=require` | Migrations/backups only; never used by the web process |
| `AUTH_SECRET` | Yes | 64 hex characters | ≥ 32 random bytes; unique per environment; rotation signs everyone out |
| `APP_URL` | Yes | `https://staging.alphatech.co.zw` | Exact origin; used for absolute/invitation links |
| `PORT` | Platform | `10000` (Render sets it) | `next start` reads it automatically |
| `OPENAI_API_KEY` | Optional | provider key | Server-only; leave unset to keep AI in “not configured” state |
| `OPENAI_BASE_URL` | Optional | `https://freebuff.com/api/v1/paid` | OpenAI-compatible endpoint |
| `OPENAI_MODEL` | Optional | `gpt-4o-mini` | Model id |
| `SENTRY_DSN` | After §9.3 | `https://…` | Server-side Sentry DSN |
| `NEXT_PUBLIC_SENTRY_DSN` | After §9.3 | `https://…` | Public by design; no secret |
| `SENTRY_AUTH_TOKEN` | Build only | token | Source-map upload; do not expose at runtime |

Never add `NEXT_PUBLIC_` prefixes to secrets. The app has no other runtime variables.

Generate secrets locally, then paste directly into the platform:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # AUTH_SECRET
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))" # DB password
```

---

## 2. Release process (the 10 required steps)

### Step 1 — Provision hosting

1. Create/confirm the Render workspace on the **Pro** plan (7-day PITR; unlimited
   seats). Require MFA on the account.
2. Create a **Web Service** from the repository, region **Frankfurt**, branch
   `main`, runtime **Node 22** (pin with `.node-version`).
3. Build command:
   ```bash
   npm ci && npx prisma generate --schema prisma/postgres/schema.prisma && npx next build
   ```
   Do **not** use `npm run build` here; it regenerates the SQLite client.
4. Start command: `npm run start` (`next start`; Render supplies `PORT`).
5. Health check path: `/api/health`.
6. Enable **Redirect to HTTPS**, auto-deploy from `main` (or manual deploys for a
   controlled pilot), and keep at least the last 5 deploys for rollback.
7. Do not create the database yet; note the service hostname.

### Step 2 — Provision PostgreSQL

1. Create **Render Postgres 16**, same region, plan **1 GB RAM**, 10 GB disk.
2. Record the **internal** and **external** URLs in the platform secret store.
3. Confirm the workspace is Pro so PITR covers 7 days; confirm the first backup.
4. Connect with `psql` over TLS and run:
   ```sql
   SELECT version();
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
   (Replace the owner role name with the provider's actual owner.)
   If the provider does not allow additional roles, use the provider owner role for
   the app as a documented exception, keep the database private, and restrict
   environment access; never give the web process superuser.
5. Enable `pg_stat_statements` and slow-query logging if the plan exposes it.
6. Set the web service `DATABASE_URL` to the **app role + internal host**; keep the
   owner/direct URL only for migration and backup jobs.

### Step 3 — Configure DNS and TLS

1. In Render, add custom domain `staging.alphatech.co.zw`; copy the CNAME target.
2. At Cloudflare DNS, add `CNAME staging → <target>`, **DNS only** initially, TTL 300.
3. Wait for Render to show the certificate as issued.
4. Enable the Cloudflare proxy; set **SSL/TLS → Full (strict)**; enable
   **Always Use HTTPS**.
5. Set `APP_URL=https://staging.alphatech.co.zw` and redeploy if it changed.
6. Verify:
   ```bash
   dig +short staging.alphatech.co.zw
   curl -sSI https://staging.alphatech.co.zw | head -20
   curl -sSI http://staging.alphatech.co.zw | head -5    # expect 301/308
   ```
7. Add a Cloudflare Access application for `/admin*` and `/api/admin*`, allowlist
   named operators, require OTP/SSO. If the whole staging host is protected, add a
   service token for uptime/CI and keep `/api/health` reachable.

### Step 4 — Configure environment variables

1. Add every required variable from §1 in Render; mark secrets.
2. Confirm `DATABASE_URL` uses the app role and `sslmode=require`.
3. Confirm `AUTH_SECRET` is unique to staging (not the local value).
4. If AI is not being sold, leave `OPENAI_API_KEY` empty.
5. Save; Render restarts with the new environment. Do not paste secrets into chat,
   tickets or commit messages.

### Step 5 — Apply Prisma migrations

Run from a trusted machine/CI job with the **direct/owner** URL (never from the web
service):

```bash
export DATABASE_URL="$DIRECT_DATABASE_URL"
npx prisma migrate deploy --schema prisma/postgres/schema.prisma
```

Before the first migration:

1. Take a manual logical backup (`pg_dump --format=custom`).
2. Run the command; confirm exit 0.
3. Verify:
   ```sql
   SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY started_at;
   SELECT count(*) FROM information_schema.tables WHERE table_schema='public'; -- 37
   SELECT count(*) FROM information_schema.table_constraints
     WHERE constraint_type='FOREIGN KEY' AND constraint_schema='public';        -- 53
   SELECT indexname FROM pg_indexes WHERE indexname='Invoice_quotationId_key';
   ```
4. Do **not** run `prisma migrate dev`, `db push` or the seed against staging after
   launch. Seeding is allowed only for the initial validation. Before exposing the
   host, rotate the seeded owner password to a unique staging value held in the CI
   secret store (smoke uses it), or change smoke to create its own fixture tenant.
   Never leave the documented demo password active.

### Step 6 — Deploy the application

1. Trigger the deploy (push to `main` or “Manual Deploy”).
2. Watch the build: `prisma generate --schema prisma/postgres/schema.prisma` must
   appear, followed by `next build`; no SQLite client generation.
3. Confirm the service reaches “Live” and the health check passes:
   ```bash
   curl -fsS https://staging.alphatech.co.zw/api/health
   # {"status":"ok","database":"up",...}
   ```
4. Confirm `Set-Cookie` flags on login (below) and that `/app/dashboard` redirects
   anonymously to `/login`.
5. Record the deploy ID/commit SHA in the release log.

### Step 7 — Run smoke tests

From a trusted machine with a checkout of the release commit, PostgreSQL client
generated for the PG schema, and staging `DATABASE_URL` + `AUTH_SECRET` in the
environment (or an ephemeral, git-ignored `.env`):

```bash
npx prisma generate --schema prisma/postgres/schema.prisma
node scripts/smoke.mjs https://staging.alphatech.co.zw
```

Expected: **47/47**. The smoke suite creates short-lived sessions and checks public
pages, auth redirects, protected routes, RBAC and cross-tenant isolation. It needs the
staging database (not a local one) and seeded demo data for the seeded-account checks.

### Step 8 — Run regression tests

```bash
node scripts/regression.mjs https://staging.alphatech.co.zw
```

Expected: **73 passed / 0 failed / 3 blocked** (export, partial PO receipt, invalid
receipt quantity). Any new failure blocks the release. The suite creates and deletes
its own throwaway tenants; it must never point at production.

### Step 9 — Run PostgreSQL concurrency tests

```bash
node scripts/staging/concurrency.mjs https://staging.alphatech.co.zw
```

Expected: **7/7**. This verifies concurrent invoice generation, PO receipt, number
allocation, customer/job creation, seat invitations, seat updates and tenant
integrity against the managed database. Re-run after any change to numbering,
billing, inventory or tenant scoping.

### Step 10 — Verify backups and monitoring

1. Trigger a manual logical backup:
   ```bash
   pg_dump --format=custom --no-owner --no-privileges \
     --file=alphatech-staging-$(date +%F).dump "$DIRECT_DATABASE_URL"
   ```
   Upload to the private R2 bucket with SSE; verify the object checksum.
2. Restore into a scratch database and compare the 14 rehearsal counts (Business 3,
   User 5, Membership 7, Customer 12, Lead 16, Quotation 5, Job 8, Invoice 17,
   Payment 13, Expense 9, PurchaseOrder 1, InventoryItem 10, AuditLog 5,
   Invitation 0 — these reflect the seed; production-like data will differ).
3. Confirm PITR is enabled and the recovery window is 7 days.
4. Confirm Better Stack is green for `/api/health` and `/login`; send a test alert.
5. Confirm Sentry receives an event (controlled test error in a preview deploy, or
   the SDK's test command once integrated) and that cookies/tokens are scrubbed.
6. Record backup id, restore duration and monitor status in the release log.

---

## 3. Deployment checklist

**Before the window**

- [ ] Plan approved; hosting/DB/DNS purchases authorised.
- [ ] Domain control confirmed; `staging` hostname agreed.
- [ ] Release commit passed local `npm run typecheck`, `npm test`, `npm run build`.
- [ ] §9 code changes merged (PostgreSQL build script, Sentry, headers, `.node-version`).
- [ ] `AUTH_SECRET` and DB passwords generated and stored in the secret manager.
- [ ] Rollback owner and maintenance contact named.
- [ ] Maintenance window communicated (staging only; no customer impact expected).

**Provisioning**

- [ ] Render Pro workspace, MFA enabled, web service created (Frankfurt, Node 22).
- [ ] Build command targets `prisma/postgres/schema.prisma`; start command `next start`.
- [ ] Postgres 16 created, PITR 7 days, app role and privileges applied.
- [ ] `DATABASE_URL` uses app role/internal host; owner URL only in CI secrets.
- [ ] DNS CNAME created; certificate issued; Cloudflare Full (strict), Always HTTPS.
- [ ] Cloudflare Access protects `/admin*`; service token for uptime if needed.

**Release**

- [ ] Pre-migration backup taken.
- [ ] `prisma migrate deploy --schema prisma/postgres/schema.prisma` exit 0.
- [ ] `_prisma_migrations` shows finished; 37 tables / 53 FKs / unique index present.
- [ ] App deploy live; `/api/health` 200 with `database:up`.
- [ ] HTTPS redirect, HSTS, cookies `Secure; HttpOnly; SameSite=Lax`.
- [ ] Smoke 47/47.
- [ ] Regression 73 pass / 0 fail / 3 known blocked.
- [ ] Concurrency 7/7.
- [ ] No secrets in build logs; Sentry DSN only (not auth token) in runtime.
- [ ] Staging `noindex`; seeded demo password rotated to a CI-held value (keep the account active for smoke) or the demo tenant removed.

**After**

- [ ] Nightly backup scheduled; first manual restore verified.
- [ ] Uptime monitors and alerts green; on-call receives a test alert.
- [ ] Log drain receiving events; retention set.
- [ ] Release log records commit, deploy id, test results, backup id, operator.
- [ ] 24-hour watch: 5xx rate, p95 latency, DB connections, failed logins.

---

## 4. Rollback runbook

### 4.1 Application-only rollback (schema compatible)

1. Declare the incident and stop further deploys.
2. Render → service → **Deploys** → select the last known-good deploy → **Rollback**
   (or redeploy the previous commit SHA).
3. Wait for health checks; verify `/api/health`, `/login`, and a real sign-in.
4. Run smoke (minimum) against the rolled-back host.
5. Record the incident and keep the failed deploy for investigation.

Target: under 15 minutes.

### 4.2 Failed or destructive migration

1. Do **not** run a down-migration in place.
2. Stop the web service to prevent writes.
3. Restore PITR to a **new** Postgres instance at the timestamp immediately before
   the migration (Render creates a separate instance; validate it first).
4. Check the restored instance: migration table, table/FK/index counts, row counts.
5. Repoint `DATABASE_URL`/`DIRECT_DATABASE_URL`, redeploy the last known-good app,
   re-enable traffic.
6. Fix the migration forward on a branch; rehearse on a copy before retrying.

Target: under 2 hours.

### 4.3 Secret compromise

1. Rotate `AUTH_SECRET` (invalidates every session), the database password, the
   OpenAI key and any Cloudflare/Render tokens.
2. Update Render env and redeploy; revoke old database sessions/roles.
3. Review `LoginAttempt`, `AuditLog`, provider audit logs and access logs for the
   exposure window.
4. Notify the pilot contact per the agreed policy; document the timeline.

### 4.4 Database corruption or bad data

1. Identify the earliest safe timestamp; restore PITR to a new instance.
2. Export affected tenant rows from the restored copy and reconcile, or repoint the
   whole service if the corruption is broad.
3. Run cross-tenant and financial consistency checks before reopening.
4. Keep the previous instance for forensics; do not delete until review closes.

### 4.5 Provider outage

1. Check the provider status page; do not churn restarts during a platform incident.
2. If the region is unavailable beyond the RTO, restore the latest encrypted logical
   dump to the standby environment (pre-provisioned, tested quarterly).
3. Repoint DNS/`APP_URL`, verify TLS, health and sign-in, then communicate.

---

## 5. Post-release verification commands

```bash
# Health and headers
curl -fsS https://staging.alphatech.co.zw/api/health
curl -sSI https://staging.alphatech.co.zw/login | grep -Ei 'strict-transport|x-content|x-frame|referrer|permissions'

# Anonymous redirect and login cookie flags
curl -sSI https://staging.alphatech.co.zw/app/dashboard | head -3       # 307 /login
curl -sS -D - -o /dev/null -X POST https://staging.alphatech.co.zw/login \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  --data 'email=...&password=...' | grep -i set-cookie

# Database sanity (owner/direct URL, read-only)
psql "$DIRECT_DATABASE_URL" -c "select count(*) from \"Business\";"
psql "$DIRECT_DATABASE_URL" -c "select migration_name, finished_at from _prisma_migrations;"
```

Do not paste real credentials into shell history on a shared machine; use the secret
manager or an ephemeral environment file and clear it afterwards.

---

## 6. Open decisions before execution

1. Hosting choice: Render (recommended) or Vercel + Neon.
2. Whether the whole staging site or only `/admin*` sits behind Cloudflare Access.
3. Retention: 30 daily + 12 monthly archives (recommended) or shorter.
4. Whether AI is enabled for the pilot (requires a funded provider key).
5. Who owns on-call and the 24-hour release watch.

### Neon GitHub Actions workflow — required settings (Vercel + Neon path only)

If using the Vercel + Neon fallback, the `.github/workflows/neon_workflow.yml`
workflow needs two repository settings that are **never** stored in source code:

| Setting | Type | Where | Notes |
| --- | --- | --- | --- |
| `NEON_API_KEY` | Secret | Settings → Secrets and variables → Actions → Secrets | Neon API key with branch create/delete permission for the target project. |
| `NEON_PROJECT_ID` | Variable | Settings → Secrets and variables → Actions → Variables | Neon project ID (e.g. `aged-wildflower-123456`). |
| `NEON_PARENT_BRANCH` | Variable (optional) | Settings → Secrets and variables → Actions → Variables | Parent branch name for preview branches. Leave unset to use the project's default Neon branch. |

The workflow fails fast with a clear message if either is missing. If the team
stays with Render Postgres, this workflow is not needed.
