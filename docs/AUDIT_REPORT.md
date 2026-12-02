# AlphaTech Contractor CRM — Post-Development Audit

Date: 2 December 2026
Scope: full repository, production build, HTTP smoke suite, end-to-end business
lifecycle in a real browser, tenant-isolation probes, subscription enforcement,
responsive layout and response-time measurements.

Verdict: **Conditionally ready for a controlled pilot** on PostgreSQL, with the
outstanding items in section 5 accepted and disclosed. **Not ready for an open
commercial launch** (billing collection, file uploads, outbound messaging and
password reset are absent).

---

## 1. Completed functionality

Verified present and wired end to end:

- Public marketing site (home, features, solutions, industries, pricing, about,
  contact, docs, login, register).
- Registration → workspace creation → 14-day trial subscription → owner
  membership → seeded automations and welcome notification.
- Authentication: scrypt password hashing, opaque DB-backed sessions, login rate
  limiting, safe post-login redirects, logout, session revocation on suspension.
- Multi-tenant workspace switching for a user with several businesses.
- CRM: customers, leads, pipeline stages, lead→customer conversion, activities,
  inbox conversations/messages.
- Operations: jobs, projects, tasks, calendar, employees/teams, inventory,
  suppliers, purchase orders, exchange rates.
- Finance: quotations with line items, quote→job, quote→invoice, invoices,
  partial/full payments, expenses, job profitability, reports.
- Reviews with moderation state; review requests create follow-up tasks.
- Automations engine (inline on business events) with execution log.
- Super Admin console: businesses, subscriptions, users, inquiries, audit logs.
- Subscription enforcement on the backend (trial expiry, cancellation, past-due
  grace, seat limits).
- Audit logging for security- and money-relevant actions.
- Responsive layout down to 390 px; internal table scrolling instead of page
  overflow.

## 2. Tested functionality (with evidence)

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | exit 0, 0 errors |
| `npm test` | 28/28 pass (validation, RBAC/money/catalogue/hashing + new billing rules) |
| `npm run build` (clean `.next`) | exit 0, all routes compiled |
| `npm run smoke` against production server | **47/47 pass** |
| Public routes (10) | 200 |
| Anonymous protected routes | 307 → `/login` |
| Cross-tenant customer and invoice pages | **404** (seeded owner probing a second tenant) |
| Role denial (PROJECT_MANAGER → finance/settings) | 307 with `denied=<permission>` |
| Salesperson creates a quotation | succeeded (was denied before the fix) |
| Registration → dashboard | succeeded, workspace + trial created |
| Customer → lead → WON | persisted, lead linked to customer, automations ran |
| Quotation → accepted → job | `jobId` written back to the quotation, job created |
| Quotation → invoice | totals recomputed server-side (2 500 + 15 % = 2 875) |
| Partial payment | invoice `PARTIALLY_PAID`, balance 1 875 |
| Overpayment | rejected with `?error=exceeds`, no payment row written |
| Final payment | invoice `PAID`, paid = total, balance 0 |
| Invoice → job linkage (both creation orders) | verified in DB |
| Expense against job → profitability | margin = invoiced 575 − expenses 0 = 575; other job −400 cost with no revenue |
| Job completion | status COMPLETED, progress 100 |
| Review | created PENDING → published, linked to customer and job |
| Seat limit (plan seats = 1, 1 member) | invitation refused, no row created, `?error=seats` |
| Expired trial | writes redirect to `/app/dashboard?billing=blocked`; banner shown; no row created; reads still work |
| Trial restored | writes resume immediately |
| API origin checks | cross-origin POST → 403; same-origin unauthenticated → 401; GET → 405 |
| Mobile 390 px / tablet 820 px / desktop 1440 px | no page-level horizontal overflow on dashboard, customers, invoices, reports, settings |
| Seed data preserved after audit | 4 businesses, 6 users, 12 customers, 17 invoices (unchanged) |

Response times (production server, seeded workspace, three runs each):
dashboard 75–94 ms, leads 37–78 ms, customers 28–35 ms, invoices 40–47 ms,
reports 56–82 ms, settings 51–58 ms.

## 3. Failed tests

No test in the executed suite failed after the fixes. The following were found
failing during the audit and repaired (section 4):

- Invoice created from a quotation was not linked to the job, so job
  profitability omitted its revenue.
- Salesperson could not create quotations despite the role definition.
- Purchase-order receipt could add stock more than once.
- Route handlers accepted cross-origin POSTs.
- Invalid status values could be written to jobs, projects, employees and POs.
- Trial expiry, cancellation and seat limits were not enforced anywhere.

## 4. Fixed bugs

1. **Invoice ↔ job linkage** (`app/actions/finance.ts`): `quotationToInvoice`
   now copies `jobId`; `quotationToJob` attaches pre-existing invoices for that
   quotation. Job profitability now includes the revenue.
2. **Salesperson quotation permission** (`lib/rbac.ts`): added the narrow
   `finance.quote` permission (OWNER, ADMIN, MANAGER, SALESPERSON, ACCOUNTANT)
   instead of granting full `finance.manage`. Quotation create/status actions
   use it; payments and expenses remain restricted.
3. **Subscription enforcement** (`lib/billing-rules.ts`, `lib/subscription.ts`,
   `lib/guard.ts`): expiry, cancellation and past-due grace rules, enforced by
   `guardActive()` on every create/update action; visible read-only banner; data
   stays readable/exportable.
4. **Seat limits** (`app/actions/settings.ts`): invites and invitation acceptance
   are capped by the subscription's seats, counting active members and pending
   invitations; clear `error=seats` message.
5. **CSRF on API routes** (`lib/http.ts`): `Origin`/`Sec-Fetch-Site` validation on
   `/api/ai` and `/api/notifications/read`.
6. **AI input validation** (`app/api/ai/route.ts`): modes restricted to the known
   set, lead id bounded and tenant-scoped.
7. **Purchase-order double receipt** (`app/actions/finance.ts`): status validated;
   stock moves only on a transition into `RECEIVED`.
8. **Unvalidated enum writes**: job/priority, project status, employee status,
   expense category, payment method, automation trigger/action, currency codes,
   exchange-rate currency and payment exchange rate are now whitelisted/clamped.
9. **Cross-tenant reference injection**: `managerId`, task `assignedToId` and
   activity `assignedToId` must resolve to an active membership of the tenant
   (`lib/members.ts`).
10. **Invitation password policy** (`app/invite/[token]/page.tsx`,
    `app/actions/settings.ts`): now 10+ characters with a letter and a number,
    matching registration, and the error copy was corrected.
11. **Mobile horizontal overflow** (`app/globals.css`): grid items get
    `min-width: 0`; wide tables scroll inside their panel instead of widening the
    page (was 161–206 px of overflow at 390 px).
12. **Number allocation performance** (`app/actions/finance.ts`): one descending
    lookup instead of up to 9 999 existence queries per document.
13. **Baseline security headers** (`next.config.ts`): nosniff, frame deny,
    referrer policy, permissions policy, HSTS.
14. **Seed/display mismatch**: payment method `INN_BUCKS` → `INNBUCKS`.
15. **Duplicated parsing helpers** consolidated into `lib/form.ts`; `text`/`date`
    logic no longer differs between action modules.

## 5. Outstanding bugs and gaps

Not fixed in this pass, listed so they are not mistaken for done:

- **No file uploads.** `Attachment` exists, but there is no upload UI, storage
  adapter or file-serving route. File access therefore has no attack surface yet.
- **No outbound email/SMS/WhatsApp.** Inbox messages are internal records only.
  Invitations are copy-paste links, not emails.
- **No payment-provider confirmation.** EcoCash/OneMoney/InnBucks/bank/card are
  configuration labels; every payment is recorded manually.
- **No card billing or invoice collection.** Plans, seats and status exist;
  charging and renewal automation do not.
- **No password reset or email verification.** No mail provider is configured.
- **No background worker.** The `INVOICE_OVERDUE` automation trigger has no cron
  to fire it; automations run only on request-time events.
- **No pagination on several lists** (dashboard loads all leads/invoices and 12
  months of payments; reports load all rows). Fine for pilot volumes, unbounded
  at 100k+ rows.
- **Audit logging is partial**, not exhaustive (e.g. task toggles, supplier and
  PO changes, integration toggles are not audited).
- **No per-IP login throttle** (limit is per email) and no MFA.
- **No CSP** (a strict policy needs a Next.js nonce setup) and no CI/ESLint.
- **SQLite remains the committed provider.** Production requires the PostgreSQL
  switch and a Postgres migration baseline.
- **No automated backup job**; procedures are documented but must be scheduled by
  the operator.
- Login rate limiting uses a rolling DB window; a distributed attack across many
  emails is not throttled.

## 6. Security findings

Verified:

- Tenant isolation: every page query and every mutation filters on
  `business.id`; cross-tenant detail pages return 404 (not 403, so existence does
  not leak). Foreign ids in form fields are re-validated.
- Authorisation: pages and server actions use the same RBAC matrix; denials
  redirect with a permission code. Super Admin routes require `SUPER_ADMIN`.
- Authentication: scrypt hashes with per-password salt, constant-time comparison,
  opaque session tokens stored only as SHA-256 fingerprints, 30-day expiry,
  session deletion on user suspension, dummy-hash verification for unknown emails
  (timing parity), five failures per email per 15 minutes.
- CSRF: Next.js server-action origin checks plus explicit origin checks on the two
  route handlers.
- Secrets: only `AUTH_SECRET`, `DATABASE_URL` and AI keys are read server-side;
  `.env` is gitignored; no secret is rendered, logged or sent to the browser.
- Session cookies: HttpOnly, SameSite=Lax, Secure in production.
- File access: no upload/serve path exists (see section 5).
- Audit logging: create/update for customers, leads, quotes, invoices, payments,
  expenses, inventory, jobs, projects, staff, invitations, roles, business
  settings, platform actions and authentication events.

Residual risks:

- `Session.token` is a fingerprint, so a database dump does not yield usable
  cookies; however there is no session rotation on privilege change beyond
  suspension.
- Password policy is length + letter + number, with no breached-password check.
- The Super Admin can change platform roles; this is intentional but should be
  restricted to a named operator account in production.
- No security headers were present before this pass; CSP is still absent.

## 7. Integration status

| Integration | Status |
| --- | --- |
| FreeBuff / OpenAI-compatible AI | **Operational only when `OPENAI_API_KEY` is set.** Implementation is real (server-side call, timeout, error surface, tenant-scoped snapshot). No key was configured during this audit, so the "not configured" path was verified; a live model response was **not** observed. |
| Email | **Not connected** |
| WhatsApp | **Not connected** |
| Facebook | **Not connected** |
| Instagram | **Not connected** |
| Payment providers | **Not connected** (config records only) |
| File storage | **Not implemented** |
| Notifications | **Internal only** (in-app records) |

No simulated integration is reported as operational.

## 8. Performance findings

- Local production response times are 28–94 ms per protected page with the demo
  dataset (12 customers, 16 leads, 17 invoices).
- Document numbering was O(n) queries per create; now one indexed lookup.
- Hot-path indexes exist for tenant/status lookups (`businessId,status`,
  `businessId,dueDate`, `businessId,receivedAt`, lead stage/owner, session
  expiry, login attempts).
- Risk: dashboard/reports aggregate in application memory over all tenant rows.
  At pilot scale this is fast; beyond ~50k invoices/leads per workspace, move
  totals to SQL aggregates and paginate lists.
- Suggested indexes for growth (not yet migrated): `Invoice(businessId, createdAt)`,
  `Payment(businessId, customerId)`, `Activity(businessId, completedAt)`,
  `AuditLog(businessId, action, createdAt)`.
- No file upload performance could be measured because uploads do not exist.

## 9. Deployment readiness

| Area | Status |
| --- | --- |
| TypeScript / build | PASS |
| Automated unit tests | PASS (28) |
| HTTP smoke suite | PASS (47/47) |
| Multi-tenant isolation | PASS |
| RBAC | PASS |
| Subscription enforcement | PASS (trial, cancel, past due, seats) |
| Backups / recovery | PARTIALLY IMPLEMENTED — procedures documented, no scheduled job |
| Monitoring / error logging | PARTIALLY IMPLEMENTED — stderr logs + DB signals; no APM |
| SSL / domain | PARTIALLY IMPLEMENTED — app sends HSTS; proxy/TLS must be configured |
| Production database | PARTIALLY IMPLEMENTED — schema is portable, provider switch and Postgres baseline migration required |
| Billing collection | NOT IMPLEMENTED |
| File uploads | NOT IMPLEMENTED |
| Outbound communications | NOT IMPLEMENTED |
| Password reset | NOT IMPLEMENTED |

## 10. Recommended next actions (priority order)

1. Provision PostgreSQL, run the Postgres baseline migration, disable seeding in
   production, and rehearse a dump/restore.
2. Schedule and alert on nightly backups; add uptime + 5xx monitoring.
3. Configure the AI key only if the assistant is sold; otherwise keep the setup
   state.
4. Implement outbound email (invitations, password reset, invoice sending) and
   self-service password reset with verified tokens.
5. Wire a payment provider with signed webhooks before advertising automatic
   reconciliation; keep manual recording as the fallback.
6. Implement attachment uploads with per-tenant object keys and authenticated
   download routes.
7. Add cron for time-based automations (overdue invoices) and retry/backoff.
8. Add pagination and SQL-side aggregates for dashboard/reports before onboarding
   a large tenant.
9. Add MFA, per-IP login throttling and a breached-password check.
10. Add CI (typecheck, tests, build, smoke) and a lint configuration.

---

### Feature classification summary

| Feature | Status |
| --- | --- |
| Registration / login / logout / sessions | PASS |
| Workspace switching and tenant isolation | PASS |
| RBAC across pages and actions | PASS |
| Customers | PASS |
| Leads and pipeline | PASS |
| Lead conversion and activities | PASS |
| Quotations and approval | PASS |
| Job creation and scheduling | PASS |
| Expenses and job profitability | PASS |
| Invoices and payments | PASS |
| Reviews | PASS |
| Reports | PASS |
| Audit logging | PARTIALLY IMPLEMENTED |
| Automations | PARTIALLY IMPLEMENTED (no scheduler for time triggers) |
| Subscription plans / trials / seats | PASS (enforced server-side) |
| Billing collection and renewals | PARTIALLY IMPLEMENTED (records only) |
| Super Admin controls | PASS |
| Notifications | PARTIALLY IMPLEMENTED (in-app only) |
| AI assistant | PARTIALLY IMPLEMENTED (real code path; live provider not verified) |
| Email / WhatsApp / Facebook / Instagram | NOT IMPLEMENTED |
| File uploads | NOT IMPLEMENTED |
| Backup / recovery | PARTIALLY IMPLEMENTED |
| Mobile / tablet / desktop layout | PASS |
| Large-dataset performance | NOT TESTED (only demo-scale data available) |
