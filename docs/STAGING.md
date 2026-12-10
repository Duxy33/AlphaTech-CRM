# Private staging deployment — AlphaTech Contractor CRM

**Deployed:** 2 December 2026
**Staging URL:** `https://127.0.0.1:3443` (loopback only, self-signed certificate)
**Internal app port:** `http://127.0.0.1:3100` (never exposed directly)
**Database:** PostgreSQL 16.16 on `127.0.0.1:55432`, database `alphatech_staging`
**Staging directory:** `%TEMP%\alphatech-staging\app` (separate copy, production build)

This is a **private, single-host staging environment**. It is not reachable from
the internet and has no DNS name. No cloud host or certificate authority was
available in this environment, so TLS uses a locally generated self-signed
certificate (`%TEMP%\alphatech-staging\tls`). Browsers will warn until that
certificate is trusted; API tests use it with verification disabled for loopback.

---

## 1. Architecture

| Layer | Choice | Notes |
| --- | --- | --- |
| Frontend / server | Next.js 15 App Router (React 19) | Server components + server actions, single Node process |
| Runtime | Node 22-class (`next start`) | No edge/Worker port; uses Node crypto and native Prisma engine |
| Database | PostgreSQL 16.16 | Prisma provider `postgresql`, separate staging schema history |
| TLS | Node HTTPS reverse proxy (`scripts/staging/https-proxy.mjs`) | 3443 → 3100, forwards Host, adds forwarding headers |
| Sessions | Server-side `Session` rows, SHA-256 token fingerprint | `HttpOnly`, `SameSite=Lax`, `Secure` in production |
| Background jobs | None | Automations run inline on the triggering action; no scheduler existed before staging |
| File storage | None | `Attachment` model exists but no upload route or adapter |
| Monitoring | Health endpoint + process stdout/stderr logs | No external APM (no credentials); healthcheck script provided |

The application was **not rewritten**. The only deployment-driven code additions
are an unauthenticated `/api/health` endpoint, a PostgreSQL schema/migration
baseline, and PostgreSQL advisory locks around number and seat allocation.

---

## 2. PostgreSQL preparation

- The application schema remains the source of truth (`prisma/schema.prisma`).
- `prisma/postgres/schema.prisma` is generated from it with only the datasource
  provider changed to `postgresql`; the SQLite development history is untouched.
- Staging migration history: `prisma/postgres/migrations/0001_init` plus
  `migration_lock.toml` with provider `postgresql`.
- Applied with:
  `DATABASE_URL=... npx prisma migrate deploy --schema prisma/postgres/schema.prisma`
- Result: **1 migration applied**, **37 tables**, **84 indexes**, **53 foreign keys**.
- `Invoice_quotationId_key` exists as a **unique btree index** on `quotationId`.
- Unique document constraints exist per tenant: `(businessId, number)` on
  Quotation, Invoice and PurchaseOrder.
- Tenant-scoped query evidence (`enable_seqscan=off`):
  `Index Scan using "Customer_businessId_name_idx"` with both `businessId` and
  `name` in the index condition.
- The staging database was seeded with demo data; SQLite `prisma/dev.db` was not
  used or modified.

Regenerate the Postgres schema after schema edits:

```bash
sed 's/provider = "sqlite"/provider = "postgresql"/' prisma/schema.prisma > prisma/postgres/schema.prisma
DATABASE_URL=... npx prisma migrate diff --from-empty --to-schema-datamodel prisma/postgres/schema.prisma --script
```

For a schema *change*, create a new migration directory and generate a diff from
the previous migration state, then `migrate deploy`. Do not edit `0001_init` once
it has been applied to a database.

---

## 3. Concurrent verification (PostgreSQL)

`scripts/staging/concurrency.mjs` drives real server actions over HTTPS in
parallel and reads results back from PostgreSQL. Throwaway tenants are deleted.

| ID | Scenario | Result |
| --- | --- | --- |
| C1 | Two simultaneous invoice generations for one quotation | **PASS** — 1 invoice, no duplicate revenue |
| C2 | Two simultaneous purchase-order receipts | **PASS** — stock +6 exactly once |
| C3 | Five simultaneous document-number allocations | **PASS** — 5 quotes, 5 unique numbers |
| C4 | Simultaneous customer and job creation (6 requests) | **PASS** — 3 customers, 3 jobs, all tenant-scoped |
| C5 | Three invitations with one free seat | **PASS** — exactly 1 pending invitation |
| C6 | Five concurrent subscription seat updates | **PASS** — one row, final value is one of the writes |
| C7 | Cross-tenant records after concurrency | **PASS** — 0 foreign rows |

**Defects found on PostgreSQL and fixed:**

1. **Document numbering race (High).** Five parallel quote creations produced
   one success and four `500`s: each transaction read the same highest number and
   the unique constraint rejected the losers. Fixed with a transaction-scoped
   PostgreSQL advisory lock keyed by tenant + prefix (`pg_advisory_xact_lock`),
   so allocation is serialised but unrelated work is not.
2. **Seat-limit race (High).** With one free seat, three parallel invitations
   created two invitations. Fixed by moving the seat check and the insert into one
   transaction under a per-workspace advisory lock and recounting usage inside it.

Both were latent on SQLite because its writer serialisation masked them.

**Test suites on staging:** 47/47 smoke, 73/76 regression (0 failed; 3 blocked
for absent capabilities), 33/33 unit tests locally, 7/7 concurrency.

---

## 4. Security verification

- HTTPS only on 3443; the app port binds to loopback.
- HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy`, `Permissions-Policy` present on responses.
- Session cookies: `Secure; HttpOnly; SameSite=Lax` over HTTPS.
- Anonymous `/app/dashboard` → 307 `/login`; wrong password → `error=invalid`;
  correct password → dashboard 200.
- Cross-origin POST → 403; same-origin unauthenticated API → 401; malformed
  Origin → 403; write API GET → 405 (regression 7.x on staging).
- Cross-tenant detail pages → 404; foreign customer/lead/job/supplier/review IDs
  rejected; foreign manager/assignee IDs replaced (regression 1.10, 6.x, smoke).
- RBAC: salesperson create/advance quotes but denied payments/expenses/jobs;
  PM denied finance; accountant can pay but not create jobs.
- `/api/health` returns only liveness, database state and latency.
- Secrets live only in the staging `.env` outside the project tree; the health
  endpoint and logs do not print them. `.env` is ignored by the added `.gitignore`.

---

## 5. Backup and restoration (rehearsed)

Dump:

```bash
pg_dump --format=custom --no-owner --no-privileges \
  --file=backups/alphatech-staging-$(date +%F).dump "$STAGING_DATABASE_URL"
```

Restore into an empty database:

```bash
pg_restore --clean --if-exists --no-owner --no-privileges \
  --dbname="$RESTORE_DATABASE_URL" backups/alphatech-staging-2026-12-02.dump
```

Rehearsal evidence:

- Dump: `alphatech-staging-2026-12-02.dump`, 134 KB.
- Restored into `alphatech_staging_restore` with exit 0.
- Row counts identical across 14 tables (Business 3, User 5, Membership 7,
  Customer 12, Lead 16, Quotation 5, Job 8, Invoice 17, Payment 13, Expense 9,
  PurchaseOrder 1, InventoryItem 10, AuditLog 5, Invitation 0).
- A customer inserted **after** the dump was absent from the restore, proving the
  restore reflects the dump rather than current state.
- Migration `0001_init` and the invoice/quotation unique index were present after
  restore.

Schedule an encrypted, off-host nightly dump for any shared environment; the
local rehearsal is not a substitute for off-host retention.

---

## 6. Operations

Health:

```bash
NODE_TLS_REJECT_UNAUTHORIZED=0 node scripts/staging/healthcheck.mjs https://127.0.0.1:3443
```

Start (from the staging directory, which has its own `node_modules` and `.env`):

```bash
npx prisma generate --schema prisma/postgres/schema.prisma
npx next build
node node_modules/next/dist/bin/next start -p 3100 -H 127.0.0.1
node scripts/staging/https-proxy.mjs 3100 3443 <cert> <key>
```

Logs:

- The staging server writes to stdout/stderr; the supervisor captured them to
  `%TEMP%\codebuff-process-*\stdout.log` and `stderr.log`.
- Prisma errors and Next request errors appear on stderr; there is no Sentry/APM
  integration in this build.
- Alerting should poll `/api/health` and the 5xx rate at the proxy; business
  signals are in `AuditLog`, `AutomationExecution` and `LoginAttempt`.

Environment variables (names only): `DATABASE_URL`, `AUTH_SECRET`, `APP_URL`,
`OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`.

Email (staging first): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
`GOOGLE_REFRESH_TOKEN`. These power the Gmail API welcome email sent after a
new registration. The sender is `createwithalphatech@gmail.com` — the connected
Gmail account itself, never spoofed. Only the `gmail.send` scope is used. Set
these in the staging server environment (not in project source) before testing
welcome emails. Production email is enabled only with explicit approval; see
`.env.example` for the Google Cloud Console setup steps.

`User.welcomeEmailSentAt` is a nullable DateTime column added to the schema to
deduplicate welcome emails: if the column is already set, the welcome is skipped.
It ships in the PostgreSQL migration set as
`prisma/postgres/migrations/0002_welcome_email_sent_at`. Apply all PostgreSQL
migrations with:

```
npm run db:migrate:postgres
```

Do not add the column by hand: a manual `ALTER TABLE` leaves the migration
history out of sync, so a later `prisma migrate deploy` cannot be trusted.

If `welcomeEmailSentAt` was already added by hand on a database (for example an
earlier manual `ALTER TABLE`), `prisma migrate deploy` fails when it tries to
apply `0002_welcome_email_sent_at` because the column already exists. Mark that
migration as already applied first, then deploy:

```
DATABASE_URL=... npx prisma migrate resolve --applied 0002_welcome_email_sent_at --schema prisma/postgres/schema.prisma
npm run db:migrate:postgres
```

Only use `migrate resolve --applied` when the column is genuinely present: it
records the migration in history without running its SQL.

Staging also needs `APP_URL=https://127.0.0.1:3443` (the staging TLS endpoint)
so the sign-in link in welcome emails points to the staging URL rather than the
internal app port.

To generate a refresh token locally, run:

```
GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... node scripts/generate-gmail-token.mjs
```

The script starts a local loopback callback server on port 3000 (override with
PORT), prints a Google consent URL, exchanges the returned code, prints the
refresh token once, then exits. Set the resulting `GOOGLE_REFRESH_TOKEN` (plus
`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`) in the staging environment.

---

## 7. Known limitations

- **No public hostname or trusted certificate.** Staging is loopback-only with a
  self-signed certificate. A pilot needs a real host, DNS and a CA-issued cert.
- **No external monitoring/alerting** is configured; only local logs and the
  health endpoint.
- **Open capability gaps** (unchanged from the audit): no data export, no partial
  purchase-order receipts, no password reset/email verification, no outbound
  email/WhatsApp/social, no payment-provider confirmation, no file uploads.
- **AI** remains unverified live: no `OPENAI_API_KEY` was provided, so only the
  “not configured” path is exercised.
- Concurrency fixes depend on PostgreSQL advisory locks and are skipped on
  SQLite, where writers are already serialised.
- Staging data is demo data and disposable; do not onboard real customers here.

## 8. Staging accounts

Two staging accounts were added for testing. The password is **never written
here** — it is stored only as a scrypt hash in the staging database.

| Role | Email | Redirect after sign-in |
|------|-------|-----------------------|
| Super Admin | `createwithalphatech@gmail.com` | `/admin/dashboard` |
| Business owner (OWNER of Alphatech) | `dubeanashe6879@gmail.com` | `/app/dashboard` |

**Alphatech business:** slug `alphatech`, GROWTH plan, ACTIVE subscription.

To sign in, open `https://127.0.0.1:3443/login` and use the credentials above.
The password can be rotated by updating the `passwordHash` column directly with
a fresh `s2$<salt>$<key>` value produced by `lib/password.ts`.

Demo accounts seeded before these additions: `owner@alphatech.co.zw`,
`admin@alphatech.co.zw`, `sales@alphatech.co.zw`, `pm@alphatech.co.zw`,
`accounts@alphatech.co.zw`. Their passwords are recorded in
`%TEMP%\alphatech-staging\seed-credentials.txt` (outside the project tree).

---

## 9. Pilot readiness

The application is **staging-ready and verified on PostgreSQL**, with no critical
or high-severity defects remaining after the two concurrency fixes. It is **not
yet ready for pilot onboarding** until it is hosted with a trusted HTTPS domain,
managed PostgreSQL, off-host encrypted backups, external uptime/error monitoring,
and a decision on the two capability gaps above. No production deployment or
customer onboarding was performed in this phase.
