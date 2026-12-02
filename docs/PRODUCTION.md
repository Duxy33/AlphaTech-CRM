# Production deployment guide — AlphaTech Contractor CRM

This document covers everything needed to run a controlled commercial pilot.
It contains no secrets. Never commit a real `.env`.

## 1. Runtime requirements

| Component | Requirement |
| --- | --- |
| Node.js | 20 LTS or newer (22 tested) |
| Database | PostgreSQL 15+ for production. SQLite is local-development only. |
| Reverse proxy | HTTPS-terminating proxy (Caddy, Nginx, or the host's managed TLS) |
| Memory | 512 MB minimum; 1 GB recommended |
| Processes | One Node process (`next start`). No background worker is required today. |

The app is a standard Next.js 15 Node server. It is **not** a Cloudflare Worker /
edge application: it uses Prisma with a native database driver and Node crypto.

## 2. Environment variables

Only these variables are read. Anything else is unused by this build.

| Name | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Database connection string. |
| `AUTH_SECRET` | Yes | Secret used to fingerprint session tokens. Minimum 32 random bytes. Changing it revokes every session. |
| `APP_URL` | Recommended | Public origin (`https://app.example.com`). Used to build invitation links. |
| `OPENAI_API_KEY` | Optional | Enables the AI assistant. Server-only. |
| `OPENAI_BASE_URL` | Optional | OpenAI-compatible base URL. Defaults to the Freebuff paid API. |
| `OPENAI_MODEL` | Optional | Model id. Defaults to `gpt-4o-mini`. |

Generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Rules:

- Keep `.env` outside version control (already in `.gitignore`).
- In managed hosts, set variables in the platform's secret store, not in a file.
- Never log or send `AUTH_SECRET` or `OPENAI_API_KEY` to the browser. No code path does.
- Rotating `AUTH_SECRET` signs everyone out. Rotating `OPENAI_API_KEY` takes effect on restart.

## 3. Switch the database to PostgreSQL

The schema intentionally avoids enums and native JSON so it ports directly.

1. In `prisma/schema.prisma`, change:
   ```prisma
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
   }
   ```
2. Set `DATABASE_URL` to the production connection string (use `sslmode=require`
   where the provider supports it).
3. Create the baseline migration for Postgres **in a separate migration history**
   (SQLite and Postgres migrations are not interchangeable):
   ```bash
   npx prisma migrate dev --name init_postgres   # development/staging only
   npx prisma migrate deploy                     # production
   ```
4. Seed demo data only on staging. Never seed a production database:
   `prisma/seed.ts` deletes and recreates the demo workspaces.
5. Generate the client during build: `npm run build` already runs `prisma generate`.

### Migrations

- `prisma/migrations/` is the source of truth; `0_init` is the SQLite baseline.
- Development: `npx prisma migrate dev --name <change>`.
- Production: `npm run db:migrate` (`prisma migrate deploy`) before starting the new
  process. Deploy is additive and never runs the seed.
- `prisma db push` is for throwaway local databases only; never use it on production.
- Take a database snapshot before every production migration (section 5).

## 4. Build and run

```bash
npm ci
npx prisma migrate deploy
npm run build
npm run start            # listens on port 3000 by default
```

Health checks:

- `GET /` returns 200 and contains "AlphaTech".
- `GET /login` returns 200.
- `GET /app/dashboard` without a session returns 307 to `/login`.
- `GET /api/notifications/read` returns 405 (POST only).

Set `PORT`/host through the process manager or reverse proxy. Bind to the loopback
interface and let the proxy terminate TLS (for example `next start -H 127.0.0.1 -p 3000`).

### Reverse proxy, SSL and domain

1. Point an `A`/`AAAA` record for `app.example.com` at the host.
2. Terminate TLS at the proxy (Let's Encrypt or the host's managed certificate)
   and forward to `http://127.0.0.1:3000`.
3. Forward the original `Host` and `X-Forwarded-For` headers. Sign-in records the
   first forwarded IP; the origin check uses `Host`.
4. Force HTTP → HTTPS redirects at the proxy.
5. Set `APP_URL=https://app.example.com`.
6. HSTS and the other baseline security headers are sent by the app
   (`next.config.ts`). Serve HTTPS only; HSTS is sent on every response.
7. Cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` when `NODE_ENV=production`.

## 5. Backup and recovery

### PostgreSQL (production)

Nightly logical backup, retained off-host:

```bash
pg_dump --format=custom --no-owner --file=/backups/alphatech-$(date +%F).dump "$DATABASE_URL"
```

Restore into an empty database:

```bash
pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" /backups/alphatech-2026-12-02.dump
```

Practice a restore into a staging database every quarter and record the result.
Backups contain customer data: encrypt at rest and restrict access.

### SQLite (local/staging only)

Stop the app, then copy the file (or use the SQLite backup command):

```bash
sqlite3 prisma/dev.db ".backup 'backup-$(date +%F).db'"
```

Never copy a live SQLite file while writes are in progress.

### What must be backed up

- The database (all tenant records, users, sessions, audit logs).
- The `.env` secrets (in the secret manager, not the database backup).
- Build artefacts are reproducible from source; no need to back them up.

Recovery objectives for the pilot: RPO 24 hours (nightly dump), RTO 2 hours
(provision host, restore dump, deploy build, verify health checks).

## 6. Monitoring and error logging

The app writes request errors and server-action exceptions to stderr. For a pilot:

- Run under a supervisor (systemd, Docker restart policy, or the host's process
  manager) and ship stdout/stderr to your log platform.
- Alert on: process not listening, HTTP 5xx rate, database connection failures,
  disk usage, and backup job failure.
- Use the database for business signals: `AuditLog` (privileged actions),
  `AutomationExecution` (automation failures), and `LoginAttempt` (sign-in abuse).
- Add an uptime check against `/` and `/login` from outside the host.
- No APM/Sentry SDK is bundled. Instrumentation can be added at the platform
  level (proxy access logs) without changing application code.

Known non-errors:

- AI features show "not configured" when `OPENAI_API_KEY` is empty. This is by
  design, not a failure.
- `prisma generate` can hit a Windows file lock if a dev server is running; stop
  the server before regenerating.

## 7. Commercial access rules (enforced in code)

`lib/billing-rules.ts` + `lib/subscription.ts`, applied through
`guardActive()` in `lib/guard.ts`:

| Subscription state | Read data | Create/update records |
| --- | --- | --- |
| No subscription row (legacy) | Yes | Yes |
| `ACTIVE` | Yes | Yes (renewal date shown, not enforced) |
| `TRIAL` before `trialEndsAt` | Yes | Yes |
| `TRIAL` after `trialEndsAt` | Yes | **Blocked** → `/app/dashboard?billing=blocked` |
| `PAST_DUE` within 7 days of period end | Yes | Yes |
| `PAST_DUE` beyond grace | Yes | **Blocked** |
| `CANCELLED` | Yes | **Blocked** |
| `Business.isActive = false` (Super Admin suspension) | No tenant access | No |

Seats are enforced on the backend when inviting (`inviteMember`) and when an
invitation is accepted (`acceptInvite`), counting active members plus unexpired
pending invitations. Plan changes are performed by the Super Admin console; there
is no card-charging integration. Upgrade/downgrade takes effect immediately for
seat limits.

## 8. Integration status (verified, not simulated)

| Integration | Status | Notes |
| --- | --- | --- |
| Freebuff / OpenAI-compatible AI | **Operational when `OPENAI_API_KEY` is set** | Real server-side call with 45s timeout. Verified only in "not configured" state locally; no key was provided, so no live provider response was observed. |
| Email | **Not connected** | Inbox threads are stored internally. No outbound provider, no delivery. |
| WhatsApp | **Not connected** | Channel label only; messages are stored internally. |
| Facebook / Instagram | **Not connected** | No API client, no OAuth, no publishing. |
| Payment providers (EcoCash, OneMoney, InnBucks, bank, card) | **Not connected** | `IntegrationConfig` records intent only. Payments are recorded manually by an authorised user; nothing is auto-confirmed. |
| File storage / uploads | **Not implemented** | `Attachment` model exists but no upload UI, storage adapter or file route. No file access surface exists. |
| Notifications | **Internal only** | In-app notification records. No push, email or SMS. |

Enabling an integration toggle in Settings records intent; it does not make the
integration operational. Do not market these as live.

## 9. Pilot launch checklist

- [ ] PostgreSQL provisioned, `DATABASE_URL` set, migrations applied.
- [ ] `AUTH_SECRET` generated and stored in the secret manager.
- [ ] `APP_URL` set to the HTTPS origin.
- [ ] TLS certificate issued, HTTP→HTTPS redirect verified.
- [ ] Demo seed **not** run against production.
- [ ] First real Super Admin created (promote a user via `platformRole` SQL update).
- [ ] Nightly backup scheduled and a restore rehearsed.
- [ ] Error log shipping and uptime checks live.
- [ ] `npm run typecheck`, `npm test`, `npm run build`, `npm run smoke` all pass on the release commit.
- [ ] AI key configured only if the assistant is being sold; otherwise leave blank.
- [ ] Support contact and incident process agreed with the pilot customer.
