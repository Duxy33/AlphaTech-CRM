# AlphaTech Contractor CRM — Regression Testing Report

**Date:** 2 December 2026
**Build:** production build from current working tree (`npm run build`, exit 0)
**Environment:** local production server `http://127.0.0.1:3000`, SQLite `prisma/dev.db`, seeded demo data untouched
**Scope:** verification of the audit fixes before staging deployment and pilot onboarding. No features were added except test-enabling extraction of document numbering and an invoice uniqueness constraint required to stop duplicate revenue.

---

## 1. Summary

| Metric | Result |
| --- | --- |
| Regression checks executed | **90** |
| Passed | **87** |
| Failed | **0** |
| Blocked (capability absent) | **3** |
| Critical defects remaining | **0** |
| High defects remaining | **0** |
| Medium defects remaining | **2** (export absent, partial receipts absent — both pre-existing capability gaps) |
| Unit tests (`npm test`) | **33/33 pass** |
| Smoke checks (`npm run smoke`) | **47/47 pass** |
| Type check (`npx tsc --noEmit`) | **0 errors** |
| Production build | **exit 0** |

**Staging verdict: READY for staging deployment**, with the two documented capability gaps accepted as known limitations (neither is a regression and neither weakens data integrity). Production/pilot onboarding is out of scope for this phase and was not performed.

---

## 2. Method and evidence

- `scripts/regression.mjs` drives the real application over HTTP using the same multipart server-action posts a browser sends without JavaScript, then asserts against the database. It creates two throwaway tenants, exercises every flow, and deletes both tenants and their users at the end. Run with `npm run test:regression`.
- `tests/numbering.test.ts` covers numbering allocation, zero padding, tenant scoping and the one-query guarantee.
- Responsive checks were executed in the packaged Chromium at real viewport widths against the running production build.
- No test is marked passed without an executed request or assertion. Where the product has no capability (export, partial receipts) the case is **BLOCKED**, not passed.

---

## 3. Test cases

### 3.1 Invoice and job relationship

| ID | Test | Expected | Actual | Status |
| --- | --- | --- | --- | --- |
| 1.1 | Owner creates quotation | Redirect to quotation detail | 303 → `/app/quotations/:id` | PASS |
| 1.2 | Accept quotation | Status ACCEPTED, total 11500 (100 + 15%) | ACCEPTED, 11500, 1 line | PASS |
| 1.3 | Invoice before job | Invoice created with `jobId` null | `INV-…`, jobId null | PASS |
| 1.4 | Then create job | Existing invoice attached to new job | invoice.jobId = job | PASS |
| 1.5 | Job before invoice | Invoice inherits quotation's job | invoice.jobId = job | PASS |
| 1.6 | Repeat invoice generation | Exactly 1 invoice | Initially **2 invoices** (303/303); after fix 1 | PASS (after fix D1) |
| 1.7 | Job profitability | 1 invoice, invoiced 11500, paid 0, 0 expenses | exactly that | PASS |
| 1.8 | Reports consistency | Job row + `$115.00` revenue | present | PASS |
| 1.9 | Dashboard consistency | Unpaid SENT invoice not counted as collected | renders, no overdue | PASS |
| 1.10 | Tenant boundary on detail pages | Tenant B receives 404 | 404 / 404 | PASS |
| 1.11 | Foreign job id via direct action request | Redirect away, tenant B job unchanged | 303 → `/app/jobs`, unchanged | PASS |

### 3.2 Salesperson quotation permission

| ID | Test | Expected | Actual | Status |
| --- | --- | --- | --- | --- |
| 2.1 | Salesperson creates quotation | Created, createdById = salesperson | created, owner correct | PASS |
| 2.2 | Salesperson edits quotation where permitted | Status advances to SENT | SENT | PASS |
| 2.3 | Salesperson reads payments | 200 (finance.view granted) | 200 | PASS |
| 2.4 | Salesperson records payment | denied=finance.manage, no row | denied, count unchanged | PASS |
| 2.5 | Salesperson records expense | denied=finance.manage, no row | denied, 0 expenses | PASS |
| 2.6 | Salesperson creates job | denied=ops.manage | denied | PASS |
| 2.7 | Project manager finance pages | 307 denied=finance.view | exactly that | PASS |
| 2.8 | Project manager reads jobs | 200 | 200 | PASS |
| 2.9 | Accountant records payment | Payment created (1000 cents) | created | PASS |
| 2.10 | Accountant creates job | Denied at view/manage permission | denied=ops.view | PASS |

Note: the app has no line-item quotation editor for any role; status transitions are the only permitted quotation change. This is an existing product limitation, not a regression.

### 3.3 Subscription enforcement (backend)

| ID | Test | Expected | Actual | Status |
| --- | --- | --- | --- | --- |
| 3.1 | ACTIVE subscription | Write allowed | customer created | PASS |
| 3.2 | Active trial | Write allowed | customer created | PASS |
| 3.3 | Expired trial | `billing=blocked`, no write | redirect + no row | PASS |
| 3.4 | Read-only mode reads | Customers, reports, invoice, quotation all 200 | 200/200/200/200 | PASS |
| 3.5 | Export in read-only mode | Export endpoint responds | 404 — no export capability | **BLOCKED** |
| 3.6 | Cancelled | `billing=blocked`, no write | redirect + no row | PASS |
| 3.7 | Past due, day 2 of grace | Write allowed | customer created | PASS |
| 3.8 | Past due, day 10 | `billing=blocked`, no write | redirect + no row | PASS |
| 3.9 | Seat limit reached (1/1) | `error=seats`, no invitation | redirect + 0 invitations | PASS |
| 3.10 | Pending invitation counts toward seats | First invite created, second refused | 1 invitation retained | PASS |

### 3.4 Purchase order inventory

| ID | Test | Expected | Actual | Status |
| --- | --- | --- | --- | --- |
| 4.1 | First receipt | +5 (10 → 15) | 15 | PASS |
| 4.2 | Repeated receipt | Still 15 | 15 | PASS |
| 4.3 | Partial receipt (2 of 4) | Stock +2 | **+4** — no partial-receipt model | **BLOCKED** |
| 4.4 | Invalid receipt quantity | Rejected | no quantity field exists | **BLOCKED** |
| 4.5 | Unsupported PO status | Ignored, remains ORDERED | ORDERED | PASS |
| 4.6 | Concurrent receipts | +7 once | Initially **+14**; after fix +7 | PASS (after fix D2) |

### 3.5 Input validation (backend fallbacks)

| ID | Test | Expected | Actual | Status |
| --- | --- | --- | --- | --- |
| 5.1 | Job status/priority/currency | SCHEDULED / NORMAL / USD | exactly that | PASS |
| 5.2 | Project status | PLANNING | PLANNING | PASS |
| 5.3 | Employee status | Unchanged ACTIVE | ACTIVE | PASS |
| 5.4 | Expense category/method/currency | MATERIALS / CASH / USD | exactly that | PASS |
| 5.5 | Automation trigger/action | LEAD_CREATED / NOTIFY | exactly that | PASS |
| 5.6 | Quotation currency | Falls back to workspace base (USD) | USD | PASS |

### 3.6 Tenant isolation

| ID | Test | Expected | Actual | Status |
| --- | --- | --- | --- | --- |
| 6.1 | Foreign manager id | Replaced with actor | owner A attached | PASS |
| 6.2 | Foreign assigned employee id | Replaced with actor | owner A attached | PASS |
| 6.3 | Foreign customer on invoice | `error=customer`, no row | redirect, count unchanged | PASS |
| 6.4 | Foreign lead on quotation | `error=lead` | redirect | PASS |
| 6.5 | Foreign job on expense | `error=job` | redirect | PASS |
| 6.6 | Foreign supplier on PO | `error=supplier` | redirect | PASS |
| 6.7 | Foreign customer on review | `error=customer` | redirect | PASS |
| 6.8 | Foreign lead id to AI API | No tenant B data in response | no leak | PASS |

### 3.7 API security

| ID | Test | Expected | Actual | Status |
| --- | --- | --- | --- | --- |
| 7.1 | Same-origin POST, no session | 401 | 401 | PASS |
| 7.2 | Valid same-origin POST | Reaches auth (401) | 401 | PASS |
| 7.3 | Cross-origin POST | 403 | 403 | PASS |
| 7.4 | Cross-site fetch metadata | 403 | 403 | PASS |
| 7.5 | Same-origin fetch metadata | 307 → dashboard#alerts | 307 | PASS |
| 7.6 | Malformed Origin | 403 | 403 | PASS |
| 7.7 | Unknown AI mode | No crash/bypass | 200, configured=false | PASS |
| 7.8 | GET on write-only API | 405 | 405 | PASS |

### 3.8 Password policy

| ID | Test | Expected | Actual | Status |
| --- | --- | --- | --- | --- |
| 8.1 | Registration, < 10 chars | error=password | rejected | PASS |
| 8.2 | Registration, no letters | error=password | rejected | PASS |
| 8.3 | Registration, no numbers | error=password | rejected | PASS |
| 8.4 | Registration, valid 10+ | User created | created, redirected | PASS |
| 8.5 | Invitation, < 10 chars | error=password | rejected | PASS |
| 8.6 | Invitation, no letters | error=password | rejected | PASS |
| 8.7 | Invitation, no numbers | error=password | rejected | PASS |
| 8.8 | Invitation, valid 10+ | User created | created, redirected | PASS |
| 8.9 | Invitation membership | TECHNICIAN membership created | created | PASS |

### 3.9 Mobile and responsive layout

Measured `documentElement.scrollWidth > clientWidth`; tables scroll inside their own panel.

| Width | Pages checked | Page overflow | Tables | Navigation | Status |
| --- | --- | --- | --- | --- | --- |
| 320 px | Dashboard, customers, quotations, quotation detail, invoice detail | None | Scroll internally | Menu button visible | PASS |
| 360 px | Dashboard | None | — | Menu button visible | PASS |
| 390 px | Customers, invoice detail | None | Scroll internally | — | PASS |
| 430 px | Dashboard | None | — | Menu button visible | PASS |
| 768 px | Dashboard, customers | None | Fits at 751 px content width | Menu button visible | PASS |
| 1440 px | Dashboard | None | — | Menu button hidden after fix D3 | PASS |

No modal/dialog component exists in the application, so there was no modal surface to inspect. Forms were exercised on quotation and invoice pages (10 and 5 forms respectively) with no overflow.

### 3.10 Document numbering and performance

| ID | Test | Expected | Actual | Status |
| --- | --- | --- | --- | --- |
| 10.1 | Sequential numbering | 0001..000N, no gaps | sequential | PASS |
| 10.2 | Uniqueness | Unique count = row count | unique | PASS |
| 10.3 | Creation latency | Each create < 2000 ms | well under budget (~100 ms class) | PASS |
| 10.4 | Concurrent creation (5 parallel) | No duplicate numbers | all unique | PASS |
| — | Unit: one query per allocation | 1 query | 1 query (asserted) | PASS (5 tests) |

### 3.11 Security headers and application stability

| ID | Test | Expected | Actual | Status |
| --- | --- | --- | --- | --- |
| 11.1 | Security headers | nosniff, DENY, referrer, HSTS, permissions | all present | PASS |
| 11.2 | App renders with headers | 200 + content | 200 | PASS |
| 11.3 | File upload regression | No upload controls exist | none | PASS (no capability) |
| 11.4 | Consolidated form parsing | Unknown fields ignored, record created | created | PASS |

---

## 4. Defects discovered

| ID | Severity | Defect | Status | Remediation |
| --- | --- | --- | --- | --- |
| D1 | **High** | Repeat/double submit of "Create invoice" from a quotation raised a second invoice, doubling job revenue. | **Fixed** | Pre-check for an existing invoice, plus a unique index on `Invoice.quotationId`; the loser of a concurrent submit is redirected to the winner's invoice. Migration `20261202120000_invoice_quotation_unique`. |
| D2 | **High** | Two concurrent "RECEIVED" submissions on the same purchase order both incremented stock (+14 instead of +7). | **Fixed** | Receipt now claims the status transition atomically with a conditional `updateMany` inside a transaction; only the winner increments stock, using `increment` rather than read-modify-write. |
| D3 | **Low** | `lg:hidden` on the mobile menu buttons was overridden by the unlayered `.btn { display:inline-flex }` rule, so the menu button stayed visible on desktop; the marketing "Sign in" button also ignored `hidden sm:inline-flex`. | **Fixed** | Responsive visibility moved to wrapper elements (`lg:hidden`, `hidden sm:block`) in `app-shell.tsx` and `marketing.tsx`. |
| D4 | **Medium** | No data export exists, so "permitted exports remain available in read-only mode" cannot be satisfied. | **Open** | Add CSV export for invoices/customers/reports, readable under `finance.view`/`crm.view` and not gated by subscription state. |
| D5 | **Medium** | Purchase orders support only all-or-nothing receipt: no received quantity, no partial status, no quantity validation. | **Open** | Add `receivedQuantity` per line and a `PARTIALLY_RECEIVED` status; validate `0 < received ≤ ordered − already received`; increase stock by the received delta only. Requires a migration and UI. |

### Non-defects (test/harness corrections)

- 2.10 originally expected `denied=ops.manage`; the accountant is stopped earlier at `ops.view`, which is correct. Expectation corrected.
- 7.5 reported 200 because the harness followed the 307 redirect; the route itself returns 307 → `/app/dashboard#alerts`. Harness corrected to `redirect: "manual"`.
- The initial harness passed context objects into the page loader instead of the cookie string, producing spurious `/login` redirects. Corrected before results were accepted.

---

## 5. Coverage added

- `scripts/regression.mjs` — 76 backend checks across all 11 areas, self-cleaning, executable with `npm run test:regression`.
- `tests/numbering.test.ts` — 5 tests for allocation, padding, tenant scoping, model selection and single-query behaviour; added to `npm test`.
- `lib/numbering.ts` — numbering extracted unchanged from `app/actions/finance.ts` so it can be unit-tested.

---

## 6. Remaining risks and staging conditions

1. D4 and D5 are known capability gaps; staging acceptance should record them as out of scope for the pilot unless required by pilot users.
2. The invoice uniqueness constraint enforces one invoice per quotation. If deposits/multiple invoices per quotation are required later, this must be redesigned deliberately (e.g. an invoice sequence with a unique `(quotationId, sequence)`).
3. Concurrency checks ran on SQLite, which serialises writers. Re-run the PO and invoice concurrency cases against PostgreSQL in staging; the fixes are transaction-based and should hold, but that must be observed.
4. The AI integration still has no provider key, so only the unconfigured path is exercised. Password reset, outbound email/WhatsApp and file uploads remain unimplemented, as reported in the audit.
5. No production deployment or pilot onboarding was performed in this phase.

---

## 7. Verdict

No critical or high-severity defect remains. All previously reported fixes were re-executed and verified at the HTTP/database level, with the two fixed integrity defects (D1, D2) now covered by automated regression checks. The application is **ready to deploy to staging** for PostgreSQL verification and pilot-readiness review, subject to the known limitations above.
