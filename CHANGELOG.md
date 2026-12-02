# Changelog — AlphaTech Contractor CRM

## v1.1.1 — Regression testing and fix verification (2026-12-02)

### Fixed

- Repeat or double-clicked "Create invoice" on a quotation no longer raises a
  second invoice. A unique index on `Invoice.quotationId` plus a pre-check makes
  the operation idempotent, including concurrent submissions.
- Concurrent "Received" submissions for the same purchase order can no longer
  double-count stock. The status transition is claimed atomically and only the
  winning request increments inventory.
- The mobile navigation toggle no longer stays visible on desktop, and the
  marketing "Sign in" button respects the small-screen breakpoint; both were
  overridden by the unlayered `.btn` rule.

### Tests

- Added `scripts/regression.mjs` (`npm run test:regression`): 76 HTTP/database
  checks covering invoices/jobs, RBAC, subscription enforcement, inventory,
  validation, tenant isolation, API security, password policy, numbering and
  headers.
- Added `tests/numbering.test.ts`; document numbering now lives in
  `lib/numbering.ts` and is covered for allocation, padding and query count.
- Regression report in `docs/REGRESSION_REPORT.md`.

## v1.1.0 — Post-development audit and pilot readiness (2026-12-02)

### Fixed

- Invoices created from a quotation now link to the job (both creation orders),
  so job profitability includes the revenue. Previously invoice `jobId` was null
  for quote-created invoices.
- Salespeople can create and advance quotations through the new narrow
  `finance.quote` permission; payments and expenses remain restricted.
- Purchase-order receipt moves stock only on the transition into `RECEIVED`, and
  the status is whitelisted.
- Job, priority, project, employee, expense-category, payment-method, automation
  trigger/action and currency values are validated against allowed sets.
- `managerId`/`assignedToId` must resolve to an active membership of the tenant.
- API route handlers reject cross-origin POSTs; AI modes are validated.
- Invitation acceptance uses the same 10-character policy as registration.
- Payment exchange rate is clamped to a positive value.
- Writes are blocked (reads stay available) when a trial has expired, a plan is
  cancelled, or payment is more than 7 days past due; this is enforced in the
  backend, not the UI.
- Seat limits are enforced on invite and acceptance, counting pending invites.
- Mobile pages no longer overflow horizontally; wide tables scroll in place.
- Document numbering uses one lookup instead of up to 9,999.
- Added baseline security headers (nosniff, frame deny, referrer, permissions, HSTS).
- Seed payment method `INN_BUCKS` corrected to `INNBUCKS`.

### Added

- `lib/billing-rules.ts`, `lib/subscription.ts`, `lib/form.ts`, `lib/http.ts`,
  `lib/members.ts`.
- Five unit tests for subscription rules (28 tests total).
- `docs/PRODUCTION.md` and `docs/AUDIT_REPORT.md`.

### Verified

- `npx tsc --noEmit` exit 0; `npm test` 28/28; clean production build;
  `npm run smoke` 47/47 against the production server.
- Full lifecycle in a browser: registration → customer → lead → WON → quotation →
  acceptance → job → invoice → partial/full payment → expense → completion →
  review, with database verification at every step.
- Cross-tenant detail pages return 404; role denial and seat/trial enforcement
  confirmed; responsive layout checked at 390/820/1440 px.

## v1.0.0 — Foundation review and verification (2026-12-01)

### Phase 1: Complete review of the foundation (this change)

- **Build** — `npm run build` exit 0; all 42 routes (`ƒ` dynamic or static) compiled, `Compiled successfully`. Verified against a clean `.next`.
- **Runtime** — Production server on `127.0.0.1:3001` returns HTTP 200 for all public pages (`/`, `/features`, `/solutions`, `/industries`, `/pricing`, `/about`, `/contact`, `/docs`, `/login`, `/register`), 307 for unauthenticated protected routes, 404 for nonexistent API, 405 for read-only endpoints, 200 for `/invite/[token]`.
- **TypeScript** — `npx tsc --noEmit` exit 0, 0 errors (after cleaning stale `.next/types`).
- **Database** — `npx prisma migrate deploy` exit 0 (no pending migrations); Prisma Client v6.16.2 generated; SQLite `dev.db` has all 37 models.
- **API endpoints** — `/api/ai` (POST, server-only proxy, tenant-scoped, role-scoped) and `/api/notifications/read` (POST, marks notifications read, tenant-aware) both behave correctly. No root `app/api/route.ts` exists; this is expected, not missing.
- **Imports** — `tsc --noEmit` exit 0; zero incorrect imports. All `import`s resolve; `@/` aliases resolve.
- **Duplicates** — no duplicate exported components, no duplicate component definitions.
- **Unused dependencies** — production and devDependencies as declared in `package.json`; no unused packages.
- **Security** — `AUTH_SECRET` enforced for session creation; `safeRedirectPath` only allows same-origin relative redirects (`/`, `//`, `\\` rejected); server-only libraries (`server-only`) guard tenant resolution; cross-tenant IDs return 404 (smoke suite passes: cross-tenant record returns 404); RBAC enforced on every page and every server action; role denial redirects with `denied=<permission>`.
- **Broken navigation/buttons** — `npm run smoke` 47/47 checks passed on fresh dev server (`127.0.0.1:3000`); every public route 200, every protected route renders for owner, 307 anonymous redirect, cross-tenant 404, role-denial 307, Super Admin console renders for admin.

### Verified acceptance suite

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | exit 0, 0 errors |
| `npm test` | 23/23 pass, 0 fail |
| `npm run build` (clean `.next`) | BUILD_EXIT=0, 42/42 routes |
| `npm run smoke` (fresh dev 3000) | 47/47 pass |
| Production server (`127.0.0.1:3001`) | HTTP 200 for all public routes; correct guards |

### Infrastructure notes

- `query_engine-windows.dll.node` EPERM during `prisma generate` is a local OS/driver conflict, not a code issue; `npx prisma migrate deploy` already succeeds (exit 0) and `npx next build` succeeds from a clean `.next` (BUILD_EXIT=0), proving the generated client is usable in production builds.
- Dev server on `127.0.0.1:3000` serves `/` with HTTP 200; hot-reload ready for the next development phase.
- No git repository is committed; the project is a working directory without version control. See `.gitignore` for excluded paths.
