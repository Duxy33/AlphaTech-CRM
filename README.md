# AlphaTech Contractor CRM

A multi-tenant contractor business platform: public marketing site plus an
authenticated workspace covering CRM, operations, multi-currency finance, AI
assistance and platform administration.

Built for AlphaTech (Harare, Zimbabwe). Design direction studied from the public
Sylva CRM demo; all components, data model and code are original.

## Run it

```bash
npm install
cp .env.example .env        # already present locally; set AUTH_SECRET
npm run db:migrate          # apply prisma/migrations
npx tsx prisma/seed.ts      # demo workspaces (idempotent)
npm run dev                 # http://127.0.0.1:3000
```

`AUTH_SECRET` is required: session tokens are stored as a salted hash and the
app refuses to create or read a session without it, instead of silently deriving
from an empty string.

Demo accounts (set `SEED_PASSWORD` before seeding; if unset, the seed generates
and prints a random password):

| Account | Purpose |
| --- | --- |
| `owner@alphatech.co.zw` | Owner of three workspaces (switcher in the sidebar) |
| `admin@alphatech.co.zw` | AlphaTech Super Admin console |
| `sales@` / `pm@` / `accounts@alphatech.co.zw` | Salesperson, Project Manager, Accountant at Hillside Builders |

## Checks

```bash
npm run typecheck   # tsc --noEmit
npm test            # 28 unit tests: validation, money, billing rules
npm run build       # production build
npm run smoke       # HTTP smoke test against a running server (47 checks)
```

Production deployment, backups, monitoring and the integration status are
covered in [docs/PRODUCTION.md](docs/PRODUCTION.md). The latest audit and
acceptance results are in [docs/AUDIT_REPORT.md](docs/AUDIT_REPORT.md).

`npm run smoke` needs the app running on `127.0.0.1:3000` and the seeded
database. It creates short-lived sessions directly in the database, then checks
the public site, anonymous redirects, every protected route, cross-tenant 404s,
role denial and the Super Admin console — and deletes its sessions afterwards.

## Schema migrations

`prisma/migrations/` is the source of truth; `0_init` is the baseline. Use:

```bash
npx prisma migrate dev --name <change>   # after editing schema.prisma
npm run db:migrate                       # deploy pending migrations
```

`prisma db push` remains available for throwaway local databases only.

## Stack

- Next.js 15 (App Router, server components + server actions), React 19, TypeScript
- Prisma ORM, relational schema; SQLite for local dev (see *Database* below)
- Tailwind v4 with a CSS-variable design system (dark default, optional light)
- Zero-dependency auth primitives: scrypt password hashing, opaque DB sessions
- Hand-built SVG charts (no chart dependency)

## Architecture

```
app/(marketing)/   public site: home, features, solutions, industries, pricing, about, contact, docs
app/(auth)/        login, register (split-screen layout)
app/app/           authenticated workspace — every route requires a TenantContext
app/admin/         Super Admin console — requires platformRole SUPER_ADMIN
app/api/ai/        server-only AI proxy (key never reaches the browser)
app/actions/       server actions, grouped by domain (auth, crm, operations, finance, growth, settings, admin)
lib/               auth/tenant resolution, RBAC, money, finance, audit, AI, automation engine, catalog
prisma/            schema + demo seed
```

### Tenancy and permissions

Shared schema with a hard tenant column on every business record. `requireTenant()`
resolves the session user, validates an active membership and the selected
workspace cookie, and returns a `TenantContext`. Every query filters on
`business.id`; cross-tenant ids return 404 rather than leaking existence.

`guard(permission)` resolves the tenant *and* enforces RBAC. Every application
page except the dashboard uses it, so a role cannot reach a module by typing its
URL; server actions call the same guard before writing. Denials redirect to
`/app/dashboard?denied=<permission>`.

### Validation and auth hardening

`lib/validation.ts` is the single parsing layer for every server action: field
lengths, email shape, enum membership, numbers with bounds, slug generation and
the password policy (10+ characters, at least one letter and one number). It
throws a typed `ValidationError` carrying the stable `?error=` code the UI shows.

Sign-in is rate-limited in the database (`LoginAttempt`): five failures per email
within 15 minutes returns `?error=locked`. Unknown accounts still pay the scrypt
cost, so response timing does not reveal whether an email exists. Sessions are
opaque random tokens stored as a SHA-256 fingerprint and revoked on suspension.

The public contact form writes to `ContactInquiry`, which the Super Admin
triages at `/admin/settings`. No email provider is required.

### Money

Amounts are integer minor units with an explicit currency code on every
quotation, invoice, payment and expense. Totals are always recomputed
server-side. Payments are written inside a transaction that re-reads the
invoice, rejects overpayment, updates `amountPaidCents` and status, and writes an
audit entry. Combining currencies in reports requires a stored
`ExchangeRate`; amounts without a recorded rate are excluded and surfaced rather
than silently treated as 1:1.

### AI

`lib/ai.ts` calls an OpenAI-compatible endpoint with `OPENAI_API_KEY` on the
server. Context is an aggregated, tenant-scoped snapshot (`lib/ai-context.ts`).
With no key, the UI shows a setup state instead of inventing output. The
assistant drafts only: it cannot issue documents, record payments or contact
customers.

### Commercial access

`lib/billing-rules.ts` holds the pure rules; `lib/subscription.ts` reads the
workspace subscription and `guardActive()` applies the result to every write
action. An expired trial, cancelled plan or long-past-due account can still read
and export its data, but cannot create new work — the dashboard shows a
read-only banner. Seat limits are enforced when inviting and when an invitation
is accepted, counting active members plus pending invitations. Plan changes are
made by the Super Admin; no card is charged.

### Automations

`lib/automation.ts` runs matching automations inline on business events and logs
every execution (including skipped conditions). Actions create internal tasks and
notifications; email actions queue a draft for human review. No external message
is sent and no money moves automatically.

### Database

`prisma/schema.prisma` uses SQLite for local development. To run on PostgreSQL,
change the provider to `postgresql` and point `DATABASE_URL` at the server; the
schema avoids enums/JSON columns so it ports directly. Run `prisma db push`
(or migrations) and re-seed.

## Scope boundaries (honest status)

Implemented and exercised: public site, registration/login/logout, workspace
switching, roles, customers, leads, pipeline, inbox, jobs, projects, calendar,
employees/teams, quotations, invoices, payments, expenses, inventory, suppliers,
purchase orders, automations, reviews, reports, settings, invitation flow,
exchange rates, audit logs and the Super Admin console.

Not implemented, and not claimed as done:

- **File uploads** — the `Attachment` model and audit/tenant metadata exist, but no
  upload UI or storage adapter is wired.
- **Email/SMS/WhatsApp delivery** — threads are stored and replyable in-app; no
  outbound provider is configured.
- **Payment-provider automation** — EcoCash/OneMoney/InnBucks/bank adapters are
  configuration records only. Payments are recorded manually by an authorised
  user; nothing is auto-confirmed.
- **Background job runner** — automations execute inline on the triggering
  request; there is no cron worker.
- **Public API / mobile apps** — no API surface beyond the internal server layer.
- **Billing collection** — subscription records and enforcement exist; no card charging is wired.
- **Password reset / email verification** — no outbound mail provider is
  configured, so there is no self-service reset or address verification yet.
- **Lint / CI** — typecheck, unit tests, build and the smoke suite are runnable,
  but no ESLint config or CI pipeline is committed.

## Public-site content policy

No fabricated production statistics. Testimonials are labelled illustrative demo
composites; reviews inside the workspace come from the demo seed and are flagged
`isDemo`.
