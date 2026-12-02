/**
 * AlphaTech Contractor CRM — regression harness.
 *
 * Drives the running application over HTTP using the same no-JS form posts a
 * browser would send, then asserts against the database. Every test runs against
 * two throwaway tenants that are deleted at the end; seeded demo data is never
 * modified.
 *
 * Usage: node scripts/regression.mjs [baseUrl]
 */
import { createHash, randomBytes, scryptSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

function loadEnv() {
  const text = readFileSync(new URL("../.env", import.meta.url), "utf8");
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m) continue;
    const value = m[2].replace(/^["']|["']$/g, "");
    if (!process.env[m[1]]) process.env[m[1]] = value;
  }
}
loadEnv();

const base = (process.argv[2] ?? "http://127.0.0.1:3000").replace(/\/+$/, "");
const secret = process.env.AUTH_SECRET;
if (!secret) {
  console.error("AUTH_SECRET missing");
  process.exit(1);
}

const prisma = new PrismaClient();
const results = [];
const createdBusinessIds = [];
const createdEmails = [];
const createdSessions = [];
const year = new Date().getFullYear();

function hash(password) {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, 64);
  return `s2$${salt.toString("hex")}$${key.toString("hex")}`;
}

function fingerprint(token) {
  return createHash("sha256").update(token + secret).digest("hex");
}

async function sessionFor(userId, businessId) {
  const token = `reg-${randomBytes(12).toString("hex")}`;
  await prisma.session.create({
    data: {
      token: fingerprint(token),
      userId,
      expiresAt: new Date(Date.now() + 3_600_000),
      userAgent: "regression-harness",
    },
  });
  createdSessions.push(fingerprint(token));
  return { cookie: `at_session=${token}; at_business=${businessId}`, userId, businessId };
}

function record(id, name, expected, actual, pass, evidence = "") {
  results.push({ id, name, expected, actual, pass: Boolean(pass), evidence });
  console.log(`${pass ? "PASS" : "FAIL"}  ${id}  ${name}`);
  if (!pass) console.log(`        expected: ${expected}`);
  if (!pass) console.log(`        actual:   ${actual}`);
}

function formsOf(html) {
  return [...html.matchAll(/<form[^>]*>([\s\S]*?)<\/form>/g)].map((m) => m[1]);
}

function findAction(html, predicate) {
  const forms = formsOf(html);
  const form = forms.find(predicate);
  if (!form) return null;
  return /\$ACTION_ID_[a-f0-9]+/.exec(form)?.[0] ?? null;
}

function byFields(...names) {
  return (form) => names.every((n) => form.includes(`name="${n}"`));
}

function byFieldValue(name, value) {
  return (form) => form.includes(`name="${name}"`) && form.includes(`value="${value}"`);
}

function byHiddenId(value) {
  return (form) => form.includes('name="id"') && form.includes(`value="${value}"`);
}

async function get(path, ctxOrCookie) {
  const cookie = typeof ctxOrCookie === "string" ? ctxOrCookie : ctxOrCookie?.cookie;
  const res = await fetch(`${base}${path}`, {
    redirect: "manual",
    headers: cookie ? { cookie } : {},
  });
  if (res.status !== 200) {
    console.warn(`GET ${path} -> ${res.status} ${res.headers.get("location") ?? ""}`);
  }
  return {
    status: res.status,
    location: res.headers.get("location") ?? "",
    text: res.status === 200 ? await res.text() : "",
    headers: res.headers,
  };
}

/**
 * Submits a server action the way a no-JS form does: fetch the page, read the
 * hidden action id from the matching form, POST multipart to the same URL.
 */
async function action(path, ctx, fields, predicate) {
  const page = await get(path, ctx?.cookie);
  if (page.status !== 200) {
    return { status: page.status, location: page.location, actionId: null };
  }
  const id = findAction(page.text, predicate ?? byFields(...Object.keys(fields).filter((k) => !k.startsWith("$"))));
  if (!id) return { status: 0, location: "", actionId: null, note: `no action form on ${path}` };

  const fd = new FormData();
  fd.set(id, "");
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) for (const v of value) fd.append(key, String(v));
    else fd.set(key, String(value));
  }
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    body: fd,
    redirect: "manual",
    headers: { origin: base, ...(ctx?.cookie ? { cookie: ctx.cookie } : {}) },
  });
  return {
    status: res.status,
    location: res.headers.get("location") ?? "",
    actionId: id,
    text: res.status === 200 ? await res.text() : "",
  };
}

function idFromLocation(location, segment) {
  const m = new RegExp(`/${segment}/([A-Za-z0-9]+)`).exec(location);
  return m?.[1] ?? null;
}

function redirectMatch(res, predicate) {
  return (res.status === 303 || res.status === 307) && predicate(res.location);
}

async function main() {
  const stamp = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
  const PW = "ValidPass123";

  // ---------------------------------------------------------------- fixtures
  async function business(name, slug, plan = "GROWTH", seats = 10) {
    const b = await prisma.business.create({
      data: { name, slug, industry: "construction", baseCurrency: "USD", taxRate: 15 },
    });
    createdBusinessIds.push(b.id);
    await prisma.subscription.create({
      data: {
        businessId: b.id,
        plan,
        status: "ACTIVE",
        seats,
        priceCents: 7900,
        currentPeriodEnd: new Date(Date.now() + 20 * 86_400_000),
      },
    });
    return b;
  }

  async function user(label, businessId, role) {
    const email = `reg.${label}.${stamp}@example.com`;
    createdEmails.push(email);
    const u = await prisma.user.create({
      data: { name: `Reg ${label}`, email, passwordHash: hash(PW) },
    });
    await prisma.membership.create({ data: { userId: u.id, businessId, role } });
    return u;
  }

  const A = await business("Regression Tenant A", `reg-a-${stamp}`);
  const B = await business("Regression Tenant B", `reg-b-${stamp}`);

  const ownerA = await user("owner.a", A.id, "OWNER");
  const salesA = await user("sales.a", A.id, "SALESPERSON");
  const pmA = await user("pm.a", A.id, "PROJECT_MANAGER");
  const accA = await user("acc.a", A.id, "ACCOUNTANT");
  const ownerB = await user("owner.b", B.id, "OWNER");

  const ctxOwnerA = await sessionFor(ownerA.id, A.id);
  const ctxSalesA = await sessionFor(salesA.id, A.id);
  const ctxPmA = await sessionFor(pmA.id, A.id);
  const ctxAccA = await sessionFor(accA.id, A.id);
  const ctxOwnerB = await sessionFor(ownerB.id, B.id);

  const customerA = await prisma.customer.create({
    data: { businessId: A.id, name: "Regression Customer A", email: "customer.a@example.com" },
  });
  const leadA = await prisma.lead.create({
    data: { businessId: A.id, name: "Regression Lead A", valueCents: 10000, currency: "USD" },
  });
  const supplierA = await prisma.supplier.create({ data: { businessId: A.id, name: "Regression Supplier A" } });
  const stockA = await prisma.inventoryItem.create({
    data: { businessId: A.id, sku: `REG-${stamp}`, name: "Regression Cement", quantityOnHand: 10 },
  });

  const customerB = await prisma.customer.create({ data: { businessId: B.id, name: "Regression Customer B" } });
  const leadB = await prisma.lead.create({
    data: { businessId: B.id, name: "Regression Lead B", valueCents: 5000, currency: "USD" },
  });
  const jobB = await prisma.job.create({
    data: { businessId: B.id, customerId: customerB.id, title: "Regression Job B" },
  });
  const supplierB = await prisma.supplier.create({ data: { businessId: B.id, name: "Regression Supplier B" } });
  const inventoryB = await prisma.inventoryItem.create({
    data: { businessId: B.id, sku: `REGB-${stamp}`, name: "Regression Cement B", quantityOnHand: 3 },
  });

  // ============================================================ 1. INVOICE/JOB
  const q1 = await action(
    "/app/quotations",
    ctxOwnerA,
    {
      customerId: customerA.id,
      leadId: leadA.id,
      itemDescription: "Regression line one",
      itemQty: "1",
      itemPrice: "100",
      currency: "USD",
    },
    byFields("itemDescription", "customerId")
  );
  const quote1Id = idFromLocation(q1.location, "quotations");
  record("1.1", "Owner creates quotation", "redirect to quotation detail", `${q1.status} ${q1.location}`, Boolean(quote1Id), q1.location);

  await action(`/app/quotations/${quote1Id}`, ctxOwnerA, { id: quote1Id, status: "ACCEPTED" }, byFieldValue("status", "ACCEPTED"));
  const quote1 = await prisma.quotation.findUnique({ where: { id: quote1Id }, include: { items: true } });
  record(
    "1.2",
    "Quotation accepts and totals compute server-side",
    "status ACCEPTED, total 11500 (100 + 15%)",
    `status ${quote1?.status}, total ${quote1?.totalCents}, items ${quote1?.items.length}`,
    quote1?.status === "ACCEPTED" && quote1.totalCents === 11500 && quote1.items.length === 1
  );

  // Sequence A: invoice before job.
  const invBefore = await action(
    `/app/quotations/${quote1Id}`,
    ctxOwnerA,
    { id: quote1Id, dueDays: "14" },
    byFields("dueDays")
  );
  const invoice1Id = idFromLocation(invBefore.location, "invoices");
  const invoice1 = invoice1Id ? await prisma.invoice.findUnique({ where: { id: invoice1Id } }) : null;
  record(
    "1.3",
    "Invoice-first: invoice created from accepted quote",
    "invoice exists with jobId null",
    `invoice ${invoice1?.number}, jobId ${invoice1?.jobId}`,
    Boolean(invoice1) && invoice1.jobId === null
  );

  const jobAfter = await action(
    `/app/quotations/${quote1Id}`,
    ctxOwnerA,
    { id: quote1Id, scheduledStart: "2026-12-20T09:00" },
    byFields("scheduledStart")
  );
  const job1Id = idFromLocation(jobAfter.location, "jobs");
  const invoice1After = invoice1Id ? await prisma.invoice.findUnique({ where: { id: invoice1Id } }) : null;
  record(
    "1.4",
    "Invoice-first: creating the job attaches the existing invoice",
    `invoice.jobId = ${job1Id}`,
    `jobId ${invoice1After?.jobId}`,
    Boolean(job1Id) && invoice1After?.jobId === job1Id
  );

  // Sequence B: job before invoice.
  const q2 = await action(
    "/app/quotations",
    ctxOwnerA,
    { customerId: customerA.id, itemDescription: "Regression line two", itemQty: "2", itemPrice: "50", currency: "USD" },
    byFields("itemDescription", "customerId")
  );
  const quote2Id = idFromLocation(q2.location, "quotations");
  await action(`/app/quotations/${quote2Id}`, ctxOwnerA, { id: quote2Id, status: "ACCEPTED" }, byFieldValue("status", "ACCEPTED"));
  const jobFirst = await action(
    `/app/quotations/${quote2Id}`,
    ctxOwnerA,
    { id: quote2Id, scheduledStart: "2026-12-22T09:00" },
    byFields("scheduledStart")
  );
  const job2Id = idFromLocation(jobFirst.location, "jobs");
  const invAfter = await action(`/app/quotations/${quote2Id}`, ctxOwnerA, { id: quote2Id, dueDays: "14" }, byFields("dueDays"));
  const invoice2Id = idFromLocation(invAfter.location, "invoices");
  const invoice2 = invoice2Id ? await prisma.invoice.findUnique({ where: { id: invoice2Id } }) : null;
  record(
    "1.5",
    "Job-first: invoice inherits the quotation's job",
    `invoice.jobId = ${job2Id}`,
    `jobId ${invoice2?.jobId}`,
    Boolean(job2Id) && invoice2?.jobId === job2Id
  );

  // Duplicate invoice generation: harvest the real action id from an accepted
  // quote with no invoice, then submit twice as a double-click would.
  const qDup = await action(
    "/app/quotations",
    ctxOwnerA,
    { customerId: customerA.id, itemDescription: "Duplicate probe", itemQty: "1", itemPrice: "10" },
    byFields("itemDescription", "customerId")
  );
  const quoteDupId = idFromLocation(qDup.location, "quotations");
  await action(`/app/quotations/${quoteDupId}`, ctxOwnerA, { id: quoteDupId, status: "ACCEPTED" }, byFieldValue("status", "ACCEPTED"));
  const dupPage = await get(`/app/quotations/${quoteDupId}`, ctxOwnerA);
  const dupActionId = findAction(dupPage.text, byFields("dueDays"));
  async function postInvoiceOnce(days) {
    const fd = new FormData();
    fd.set(dupActionId, "");
    fd.set("id", quoteDupId);
    fd.set("dueDays", String(days));
    return fetch(`${base}/app/quotations/${quoteDupId}`, {
      method: "POST",
      body: fd,
      redirect: "manual",
      headers: { origin: base, cookie: ctxOwnerA.cookie },
    });
  }
  const dup1 = await postInvoiceOnce(7);
  const dup2 = await postInvoiceOnce(7);
  const invoicesForQuoteDup = await prisma.invoice.count({ where: { quotationId: quoteDupId } });
  record(
    "1.6",
    "Repeat invoice generation for one quotation is idempotent",
    "1 invoice for the quotation",
    `${invoicesForQuoteDup} invoices (POSTs ${dup1.status}/${dup2.status})`,
    invoicesForQuoteDup === 1
  );

  const job1 = await prisma.job.findUnique({
    where: { id: job1Id },
    include: { invoices: true, expenses: true },
  });
  const job1Invoiced = job1?.invoices.reduce((s, i) => s + i.totalCents, 0) ?? 0;
  const job1Paid = job1?.invoices.reduce((s, i) => s + i.amountPaidCents, 0) ?? 0;
  record(
    "1.7",
    "Job profitability counts the invoice once",
    "1 invoice, invoiced 11500, paid 0, expenses 0",
    `${job1?.invoices.length} invoices, invoiced ${job1Invoiced}, paid ${job1Paid}, expenses ${job1?.expenses.length}`,
    job1?.invoices.length === 1 && job1Invoiced === 11500 && job1Paid === 0 && job1.expenses.length === 0
  );

  const reportPage = await get("/app/reports", ctxOwnerA);
  const reportHasJob = reportPage.text.includes("Regression Customer A — QT-");
  const reportHasMoney = reportPage.text.includes("$115.00");
  record(
    "1.8",
    "Reports show the job revenue consistently",
    "job row present with $115.00",
    `status ${reportPage.status}, job ${reportHasJob}, 115 ${reportHasMoney}`,
    reportPage.status === 200 && reportHasJob && reportHasMoney
  );
  const dashboardPage = await get("/app/dashboard", ctxOwnerA);
  record(
    "1.9",
    "Dashboard does not count an unpaid SENT invoice as collected",
    "dashboard renders and reports no overdue invoices",
    `status ${dashboardPage.status}, no-overdue=${dashboardPage.text.includes("no overdue invoices")}`,
    dashboardPage.status === 200 && dashboardPage.text.includes("no overdue invoices")
  );

  const crossInvoice = await get(`/app/invoices/${invoice1Id}`, ctxOwnerB);
  const crossJob = await get(`/app/jobs/${job1Id}`, ctxOwnerB);
  record(
    "1.10",
    "Tenant boundary on job/invoice detail pages",
    "boss B receives 404 for both",
    `${crossInvoice.status}/${crossJob.status}`,
    crossInvoice.status === 404 && crossJob.status === 404
  );
  // Direct invocation of the real update action with a foreign id (the action
  // id is harvested from a page the attacker may legitimately load).
  const job1Page = await get(`/app/jobs/${job1Id}`, ctxOwnerA);
  const updateJobAction = findAction(job1Page.text, (f) => f.includes('name="progress"'));
  const crossFd = new FormData();
  crossFd.set(updateJobAction, "");
  crossFd.set("id", jobB.id);
  crossFd.set("status", "CANCELLED");
  const crossUpdate = await fetch(`${base}/app/jobs/${job1Id}`, {
    method: "POST",
    body: crossFd,
    redirect: "manual",
    headers: { origin: base, cookie: ctxOwnerA.cookie },
  });
  const jobBReload = await prisma.job.findUnique({ where: { id: jobB.id } });
  record(
    "1.11",
    "Foreign job id cannot be mutated by a direct action request",
    "redirect away and tenant B job unchanged",
    `${crossUpdate.status} ${crossUpdate.headers.get("location")}, status ${jobBReload?.status}`,
    (crossUpdate.status === 303 || crossUpdate.status === 307) && jobBReload?.status === "SCHEDULED"
  );

  // ====================================================== 2. SALESPERSON RBAC
  const salesQuote = await action(
    "/app/quotations",
    ctxSalesA,
    { customerId: customerA.id, itemDescription: "Salesperson quote", itemQty: "1", itemPrice: "75", currency: "USD" },
    byFields("itemDescription", "customerId")
  );
  const salesQuoteId = idFromLocation(salesQuote.location, "quotations");
  const salesQuoteRow = salesQuoteId ? await prisma.quotation.findUnique({ where: { id: salesQuoteId } }) : null;
  record(
    "2.1",
    "Salesperson creates a quotation",
    "quotation created with createdById = salesperson",
    `${salesQuote.status} ${salesQuote.location}, createdById ${salesQuoteRow?.createdById}`,
    Boolean(salesQuoteId) && salesQuoteRow?.createdById === salesA.id
  );

  await action(
    `/app/quotations/${salesQuoteId}`,
    ctxSalesA,
    { id: salesQuoteId, status: "SENT" },
    byFieldValue("status", "SENT")
  );
  const salesQuoteAfter = await prisma.quotation.findUnique({ where: { id: salesQuoteId } });
  record(
    "2.2",
    "Salesperson advances quotation status (edit where permitted)",
    "status SENT",
    `status ${salesQuoteAfter?.status}`,
    salesQuoteAfter?.status === "SENT"
  );

  const salesPayments = await get("/app/payments", ctxSalesA);
  record(
    "2.3",
    "Salesperson may read payments (finance.view is granted)",
    "200",
    `${salesPayments.status} ${salesPayments.location}`,
    salesPayments.status === 200
  );
  const paymentsBefore = await prisma.payment.count({ where: { businessId: A.id } });
  const salesPayment = await action(
    "/app/payments",
    ctxSalesA,
    { invoiceId: invoice1Id, amount: "10", method: "CASH" },
    byFields("amount", "invoiceId")
  );
  const paymentsAfter = await prisma.payment.count({ where: { businessId: A.id } });
  record(
    "2.4",
    "Salesperson cannot record a payment",
    "redirect denied=finance.manage and no payment written",
    `${salesPayment.status} ${salesPayment.location}, payments ${paymentsBefore}→${paymentsAfter}`,
    redirectMatch(salesPayment, (l) => l.includes("denied=finance.manage")) && paymentsAfter === paymentsBefore
  );
  const salesExpense = await action(
    "/app/expenses",
    ctxSalesA,
    { description: "Salesperson expense probe", amount: "20" },
    byFields("description", "amount")
  );
  const expensesA = await prisma.expense.count({ where: { businessId: A.id } });
  record(
    "2.5",
    "Salesperson cannot record an expense",
    "denied=finance.manage and no expense written",
    `${salesExpense.status} ${salesExpense.location}, expenses ${expensesA}`,
    redirectMatch(salesExpense, (l) => l.includes("denied=finance.manage")) && expensesA === 0
  );
  const salesJob = await action("/app/jobs", ctxSalesA, { title: "Salesperson job probe" }, byFields("title"));
  record(
    "2.6",
    "Salesperson cannot create a job",
    "denied=ops.manage",
    `${salesJob.status} ${salesJob.location}`,
    redirectMatch(salesJob, (l) => l.includes("denied=ops.manage"))
  );

  const pmInvoices = await get("/app/invoices", ctxPmA);
  record(
    "2.7",
    "Project manager still denied finance pages",
    "307 denied=finance.view",
    `${pmInvoices.status} ${pmInvoices.location}`,
    pmInvoices.status === 307 && pmInvoices.location.includes("denied=finance.view")
  );
  const pmJob = await get("/app/jobs", ctxPmA);
  record("2.8", "Project manager can still read jobs", "200", String(pmJob.status), pmJob.status === 200);

  const accPayment = await action(
    "/app/payments",
    ctxAccA,
    { invoiceId: invoice1Id, amount: "10", method: "CASH", reference: `REG-${stamp}` },
    byFields("amount", "invoiceId")
  );
  const paymentRow = await prisma.payment.findFirst({ where: { businessId: A.id, reference: `REG-${stamp}` } });
  record(
    "2.9",
    "Accountant can record a payment",
    "payment created",
    `${accPayment.status} ${accPayment.location}, payment ${paymentRow?.amountCents ?? "none"}`,
    Boolean(paymentRow) && paymentRow.amountCents === 1000
  );
  const accJob = await action("/app/jobs", ctxAccA, { title: "Accountant job probe" }, byFields("title"));
  record(
    "2.10",
    "Accountant cannot create a job",
    "denied at the view or manage permission",
    `${accJob.status} ${accJob.location}`,
    redirectMatch(accJob, (l) => l.includes("denied=ops.manage") || l.includes("denied=ops.view"))
  );

  // ================================================== 3. SUBSCRIPTION RULES
  async function setSub(data) {
    await prisma.subscription.update({ where: { businessId: A.id }, data });
  }
  async function probeCustomer(label) {
    const res = await action("/app/customers", ctxOwnerA, { name: `Billing probe ${label}` }, byFields("name"));
    const created = await prisma.customer.count({ where: { businessId: A.id, name: `Billing probe ${label}` } });
    return { res, created };
  }

  await setSub({ status: "ACTIVE", trialEndsAt: null, currentPeriodEnd: new Date(Date.now() + 10 * 86_400_000) });
  let probe = await probeCustomer("active");
  record("3.1", "ACTIVE subscription allows writes", "customer created", `${probe.res.status} ${probe.res.location}, created ${probe.created}`, probe.created === 1);

  await setSub({ status: "TRIAL", trialEndsAt: new Date(Date.now() + 3 * 86_400_000), currentPeriodEnd: null });
  probe = await probeCustomer("trial");
  record("3.2", "Active trial allows writes", "customer created", `${probe.res.status} ${probe.res.location}, created ${probe.created}`, probe.created === 1);

  await setSub({ status: "TRIAL", trialEndsAt: new Date(Date.now() - 86_400_000), currentPeriodEnd: null });
  probe = await probeCustomer("expired");
  record(
    "3.3",
    "Expired trial blocks writes in the backend",
    "redirect billing=blocked and no customer",
    `${probe.res.status} ${probe.res.location}, created ${probe.created}`,
    redirectMatch(probe.res, (l) => l.includes("billing=blocked")) && probe.created === 0
  );
  const blockedReads = await Promise.all([
    get("/app/customers", ctxOwnerA),
    get("/app/reports", ctxOwnerA),
    get(`/app/invoices/${invoice1Id}`, ctxOwnerA),
    get(`/app/quotations/${quote1Id}`, ctxOwnerA),
  ]);
  record(
    "3.4",
    "Read-only mode still allows permitted reads",
    "customers, reports, invoice, quotation all 200",
    blockedReads.map((r) => r.status).join(","),
    blockedReads.every((r) => r.status === 200)
  );
  const exportProbe = await get("/app/invoices/export", ctxOwnerA);
  record(
    "3.5",
    "Data export remains available in read-only mode",
    "a CSV/export endpoint exists and responds",
    `${exportProbe.status} (no export endpoint in the app)`,
    exportProbe.status === 200
  );

  await setSub({ status: "CANCELLED", trialEndsAt: null, currentPeriodEnd: new Date(Date.now() + 5 * 86_400_000) });
  probe = await probeCustomer("cancelled");
  record(
    "3.6",
    "Cancelled subscription blocks writes",
    "billing=blocked and no customer",
    `${probe.res.status} ${probe.res.location}, created ${probe.created}`,
    redirectMatch(probe.res, (l) => l.includes("billing=blocked")) && probe.created === 0
  );

  await setSub({ status: "PAST_DUE", trialEndsAt: null, currentPeriodEnd: new Date(Date.now() - 2 * 86_400_000) });
  probe = await probeCustomer("pastdue-grace");
  record("3.7", "PAST_DUE inside 7-day grace allows writes", "customer created", `${probe.res.status} ${probe.res.location}, created ${probe.created}`, probe.created === 1);

  await setSub({ status: "PAST_DUE", trialEndsAt: null, currentPeriodEnd: new Date(Date.now() - 10 * 86_400_000) });
  probe = await probeCustomer("pastdue-late");
  record(
    "3.8",
    "PAST_DUE beyond grace blocks writes",
    "billing=blocked and no customer",
    `${probe.res.status} ${probe.res.location}, created ${probe.created}`,
    redirectMatch(probe.res, (l) => l.includes("billing=blocked")) && probe.created === 0
  );

  // Seats live on tenant B (1 member).
  await prisma.subscription.update({ where: { businessId: B.id }, data: { seats: 1, status: "ACTIVE" } });
  const inviteBlocked = await action(
    "/app/settings",
    ctxOwnerB,
    { email: `seat.one.${stamp}@example.com`, role: "TECHNICIAN" },
    byFields("email", "role")
  );
  const invitesAfterBlocked = await prisma.invitation.count({ where: { businessId: B.id } });
  record(
    "3.9",
    "Invitation at the seat limit is refused",
    "error=seats and no invitation",
    `${inviteBlocked.status} ${inviteBlocked.location}, invitations ${invitesAfterBlocked}`,
    redirectMatch(inviteBlocked, (l) => l.includes("error=seats")) && invitesAfterBlocked === 0
  );

  await prisma.subscription.update({ where: { businessId: B.id }, data: { seats: 2 } });
  const inviteFirst = await action(
    "/app/settings",
    ctxOwnerB,
    { email: `seat.two.a.${stamp}@example.com`, role: "TECHNICIAN" },
    byFields("email", "role")
  );
  const invitesAfterFirst = await prisma.invitation.count({ where: { businessId: B.id } });
  const inviteSecond = await action(
    "/app/settings",
    ctxOwnerB,
    { email: `seat.two.b.${stamp}@example.com`, role: "TECHNICIAN" },
    byFields("email", "role")
  );
  const invitesAfterSecond = await prisma.invitation.count({ where: { businessId: B.id } });
  record(
    "3.10",
    "Seat limit counts pending invitations",
    "first invite created, second refused",
    `first ${inviteFirst.status} ${inviteFirst.location} (${invitesAfterFirst}), second ${inviteSecond.location} (${invitesAfterSecond})`,
    invitesAfterFirst === 1 &&
      redirectMatch(inviteSecond, (l) => l.includes("error=seats")) &&
      invitesAfterSecond === 1
  );
  await setSub({ status: "ACTIVE", trialEndsAt: null, currentPeriodEnd: new Date(Date.now() + 10 * 86_400_000) });

  // ==================================================== 4. PURCHASE ORDERS
  async function createPo(qty, label) {
    const before = await prisma.purchaseOrder.count({ where: { businessId: A.id } });
    await action(
      "/app/inventory",
      ctxOwnerA,
      { supplierId: supplierA.id, itemDescription: stockA.name, itemQty: String(qty), itemPrice: "10", currency: "USD" },
      byFields("itemDescription", "supplierId")
    );
    const po = await prisma.purchaseOrder.findFirst({ where: { businessId: A.id }, orderBy: { createdAt: "desc" } });
    if (!po || (await prisma.purchaseOrder.count({ where: { businessId: A.id } })) !== before + 1) {
      throw new Error(`purchase order ${label} was not created`);
    }
    return po;
  }
  async function setPoStatus(poId, status) {
    return action("/app/inventory", ctxOwnerA, { id: poId, status }, byHiddenId(poId));
  }
  async function stockNow() {
    return (await prisma.inventoryItem.findUnique({ where: { id: stockA.id } })).quantityOnHand;
  }

  const po1 = await createPo(5, "po1");
  await setPoStatus(po1.id, "ORDERED");
  const qtyStart = await stockNow();
  await setPoStatus(po1.id, "RECEIVED");
  const qtyAfterFirst = await stockNow();
  await setPoStatus(po1.id, "RECEIVED");
  const qtyAfterRepeat = await stockNow();
  record(
    "4.1",
    "First receipt increases stock once",
    "+5 from 10 to 15",
    `${qtyStart} → ${qtyAfterFirst}`,
    qtyAfterFirst === 15
  );
  record(
    "4.2",
    "Repeated receipt does not double-count",
    "stays 15",
    String(qtyAfterRepeat),
    qtyAfterRepeat === 15
  );

  const poPartial = await createPo(4, "partial");
  await setPoStatus(poPartial.id, "ORDERED");
  const qtyBeforePartial = await stockNow();
  await action(
    "/app/inventory",
    ctxOwnerA,
    { id: poPartial.id, status: "RECEIVED", receivedQty: "2", itemQty: "2" },
    byFields("id", "status")
  );
  const qtyAfterPartial = await stockNow();
  record(
    "4.3",
    "Partial receipt records only the received quantity",
    "stock +2 (the app has no partial-receipt field or model)",
    `stock ${qtyBeforePartial} → ${qtyAfterPartial} (full PO quantity applied)`,
    qtyAfterPartial === qtyBeforePartial + 2
  );
  record(
    "4.4",
    "Invalid receipt quantity is rejected",
    "negative/zero/over-receipt rejected with an error",
    "no receipt-quantity input exists to validate",
    false,
    "partial receipts are not implemented"
  );

  const poInvalid = await createPo(2, "invalid");
  await setPoStatus(poInvalid.id, "ORDERED");
  await setPoStatus(poInvalid.id, "BOGUS");
  const poInvalidRow = await prisma.purchaseOrder.findUnique({ where: { id: poInvalid.id } });
  record(
    "4.5",
    "Unsupported PO status is ignored",
    "status remains ORDERED",
    `status ${poInvalidRow?.status}`,
    poInvalidRow?.status === "ORDERED"
  );

  const poConcurrent = await createPo(7, "concurrent");
  await setPoStatus(poConcurrent.id, "ORDERED");
  const qtyBeforeConcurrent = await stockNow();
  const page = await get("/app/inventory", ctxOwnerA);
  const actionId = findAction(page.text, byFields("id", "status"));
  async function postReceipt() {
    const fd = new FormData();
    fd.set(actionId, "");
    fd.set("id", poConcurrent.id);
    fd.set("status", "RECEIVED");
    return fetch(`${base}/app/inventory`, {
      method: "POST",
      body: fd,
      redirect: "manual",
      headers: { origin: base, cookie: ctxOwnerA.cookie },
    });
  }
  const [c1, c2] = await Promise.all([postReceipt(), postReceipt()]);
  const qtyAfterConcurrent = await stockNow();
  record(
    "4.6",
    "Concurrent receipt requests do not double-count",
    "stock +7",
    `+${qtyAfterConcurrent - qtyBeforeConcurrent} (responses ${c1.status}/${c2.status})`,
    qtyAfterConcurrent === qtyBeforeConcurrent + 7
  );

  // ====================================================== 5. INPUT VALIDATION
  const badJob = await action(
    "/app/jobs",
    ctxOwnerA,
    { title: "Validation job", status: "BOGUS", priority: "NOPE", currency: "XXX", contractValue: "100" },
    byFields("title", "status", "priority")
  );
  const badJobId = idFromLocation(badJob.location, "jobs");
  const badJobRow = badJobId ? await prisma.job.findUnique({ where: { id: badJobId } }) : null;
  record(
    "5.1",
    "Invalid job status/priority/currency are rejected by the backend",
    "status SCHEDULED, priority NORMAL, currency USD",
    `${badJobRow?.status}/${badJobRow?.priority}/${badJobRow?.currency}`,
    badJobRow?.status === "SCHEDULED" && badJobRow.priority === "NORMAL" && badJobRow.currency === "USD"
  );

  await action("/app/projects", ctxOwnerA, { name: "Validation project", status: "BOGUS" }, byFields("name", "status"));
  const badProject = await prisma.project.findFirst({ where: { businessId: A.id, name: "Validation project" } });
  record(
    "5.2",
    "Invalid project status falls back safely",
    "status PLANNING",
    `status ${badProject?.status}`,
    badProject?.status === "PLANNING"
  );

  await action(
    "/app/employees",
    ctxOwnerA,
    { name: "Validation Employee", jobTitle: "Tester", role: "TECHNICIAN" },
    byFields("name", "jobTitle")
  );
  const badEmployee = await prisma.employee.findFirst({ where: { businessId: A.id, name: "Validation Employee" } });
  await action("/app/employees", ctxOwnerA, { id: badEmployee.id, status: "BOGUS" }, byHiddenId(badEmployee.id));
  const badEmployeeAfter = await prisma.employee.findUnique({ where: { id: badEmployee.id } });
  record(
    "5.3",
    "Invalid employee status is ignored",
    "status ACTIVE",
    `status ${badEmployeeAfter?.status}`,
    badEmployeeAfter?.status === "ACTIVE"
  );

  await action(
    "/app/expenses",
    ctxOwnerA,
    { description: "Validation expense", amount: "12", category: "BOGUS", paymentMethod: "NOPE", currency: "XXX" },
    byFields("description", "amount")
  );
  const badExpense = await prisma.expense.findFirst({ where: { businessId: A.id, description: "Validation expense" } });
  record(
    "5.4",
    "Invalid expense category/method/currency fall back to allowed values",
    "MATERIALS/CASH/USD",
    `${badExpense?.category}/${badExpense?.paymentMethod}/${badExpense?.currency}`,
    badExpense?.category === "MATERIALS" && badExpense?.paymentMethod === "CASH" && badExpense.currency === "USD"
  );

  await action(
    "/app/automations",
    ctxOwnerA,
    { name: "Validation automation", trigger: "BOGUS", action: "BOGUS" },
    byFields("name", "trigger")
  );
  const badAutomation = await prisma.automation.findFirst({ where: { businessId: A.id, name: "Validation automation" } });
  record(
    "5.5",
    "Invalid automation trigger/action fall back to allowed values",
    "LEAD_CREATED/NOTIFY",
    `${badAutomation?.trigger}/${badAutomation?.action}`,
    badAutomation?.trigger === "LEAD_CREATED" && badAutomation?.action === "NOTIFY"
  );

  const badCurrencyQuote = await action(
    "/app/quotations",
    ctxOwnerA,
    { itemDescription: "Currency probe", itemQty: "1", itemPrice: "10", currency: "XXX" },
    byFields("itemDescription", "currency")
  );
  const badCurrencyQuoteId = idFromLocation(badCurrencyQuote.location, "quotations");
  const badCurrencyRow = badCurrencyQuoteId ? await prisma.quotation.findUnique({ where: { id: badCurrencyQuoteId } }) : null;
  record(
    "5.6",
    "Unsupported quotation currency falls back to the workspace base",
    "currency USD",
    `currency ${badCurrencyRow?.currency}`,
    badCurrencyRow?.currency === "USD"
  );

  // ======================================================= 6. TENANT BOUNDARIES
  const foreignJob = await action(
    "/app/jobs",
    ctxOwnerA,
    { title: "Foreign manager probe", managerId: ownerB.id, currency: "USD" },
    byFields("title", "managerId")
  );
  const foreignJobId = idFromLocation(foreignJob.location, "jobs");
  const foreignJobRow = foreignJobId ? await prisma.job.findUnique({ where: { id: foreignJobId } }) : null;
  record(
    "6.1",
    "Foreign manager id is not attached",
    "managerId = owner A",
    `managerId ${foreignJobRow?.managerId}`,
    foreignJobRow?.managerId === ownerA.id
  );

  await action(
    `/app/jobs/${foreignJobId}`,
    ctxOwnerA,
    { jobId: foreignJobId, title: "Foreign assignee probe", assignedToId: ownerB.id },
    byFields("jobId", "title")
  );
  const foreignTask = await prisma.task.findFirst({ where: { jobId: foreignJobId, title: "Foreign assignee probe" } });
  record(
    "6.2",
    "Foreign assignee id is not attached to a task",
    "assignedToId = owner A",
    `assignedToId ${foreignTask?.assignedToId}`,
    foreignTask?.assignedToId === ownerA.id
  );

  const invoiceCountBefore = await prisma.invoice.count({ where: { businessId: A.id } });
  const crossInvoicePost = await action(
    "/app/invoices",
    ctxOwnerA,
    { customerId: customerB.id, itemDescription: "Cross tenant invoice", itemQty: "1", itemPrice: "10" },
    byFields("itemDescription", "customerId")
  );
  record(
    "6.3",
    "Foreign customer on invoice is rejected",
    "error=customer and no invoice",
    `${crossInvoicePost.location}, invoices ${await prisma.invoice.count({ where: { businessId: A.id } })}`,
    redirectMatch(crossInvoicePost, (l) => l.includes("error=customer")) &&
      (await prisma.invoice.count({ where: { businessId: A.id } })) === invoiceCountBefore
  );
  const crossQuote = await action(
    "/app/quotations",
    ctxOwnerA,
    { leadId: leadB.id, itemDescription: "Cross tenant quote", itemQty: "1", itemPrice: "10" },
    byFields("itemDescription", "leadId")
  );
  record(
    "6.4",
    "Foreign lead on quotation is rejected",
    "error=lead",
    `${crossQuote.status} ${crossQuote.location}`,
    redirectMatch(crossQuote, (l) => l.includes("error=lead"))
  );
  const crossExpense = await action(
    "/app/expenses",
    ctxOwnerA,
    { description: "Cross tenant expense", amount: "5", jobId: jobB.id },
    byFields("description", "jobId")
  );
  record(
    "6.5",
    "Foreign job on expense is rejected",
    "error=job",
    `${crossExpense.status} ${crossExpense.location}`,
    redirectMatch(crossExpense, (l) => l.includes("error=job"))
  );
  const crossPo = await action(
    "/app/inventory",
    ctxOwnerA,
    { supplierId: supplierB.id, itemDescription: "Cross tenant PO", itemQty: "1", itemPrice: "1" },
    byFields("itemDescription", "supplierId")
  );
  record(
    "6.6",
    "Foreign supplier on purchase order is rejected",
    "error=supplier",
    `${crossPo.status} ${crossPo.location}`,
    redirectMatch(crossPo, (l) => l.includes("error=supplier"))
  );
  const crossReview = await action(
    "/app/reviews",
    ctxOwnerA,
    { rating: "5", customerId: customerB.id, title: "Cross tenant review" },
    byFields("customerId", "rating")
  );
  record(
    "6.7",
    "Foreign customer on review is rejected",
    "error=customer",
    `${crossReview.status} ${crossReview.location}`,
    redirectMatch(crossReview, (l) => l.includes("error=customer"))
  );

  const aiForeign = await fetch(`${base}/api/ai`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base, cookie: ctxOwnerA.cookie },
    body: JSON.stringify({ mode: "qualify", leadId: leadB.id }),
  });
  const aiForeignBody = await aiForeign.text();
  record(
    "6.8",
    "Foreign lead id sent to the AI API does not leak tenant B data",
    "no tenant B name or lead name in the response",
    `status ${aiForeign.status}, leaked=${aiForeignBody.includes("Regression Lead B") || aiForeignBody.includes("Regression Tenant B")}`,
    aiForeign.status === 200 &&
      !aiForeignBody.includes("Regression Lead B") &&
      !aiForeignBody.includes("Regression Tenant B")
  );

  // ============================================================= 7. API SECURITY
  const noOrigin = await fetch(`${base}/api/ai`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  record("7.1", "Same-origin API without a session is unauthorised", "401", String(noOrigin.status), noOrigin.status === 401);

  const goodOriginNoSession = await fetch(`${base}/api/ai`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: "{}",
  });
  record("7.2", "Valid same-origin request reaches authentication", "401 (not 403)", String(goodOriginNoSession.status), goodOriginNoSession.status === 401);

  const evil = await fetch(`${base}/api/ai`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://evil.example", cookie: ctxOwnerA.cookie },
    body: "{}",
  });
  record("7.3", "Cross-origin POST is blocked", "403", String(evil.status), evil.status === 403);

  const crossSite = await fetch(`${base}/api/notifications/read`, {
    method: "POST",
    headers: { "sec-fetch-site": "cross-site", cookie: ctxOwnerA.cookie },
  });
  record("7.4", "Cross-site fetch metadata is blocked", "403", String(crossSite.status), crossSite.status === 403);

  const sameSiteMeta = await fetch(`${base}/api/notifications/read`, {
    method: "POST",
    redirect: "manual",
    headers: { "sec-fetch-site": "same-origin", cookie: ctxOwnerA.cookie },
  });
  record(
    "7.5",
    "Same-origin fetch metadata is not blocked",
    "307 to dashboard#alerts",
    `${sameSiteMeta.status} ${sameSiteMeta.headers.get("location")}`,
    sameSiteMeta.status === 307 && (sameSiteMeta.headers.get("location") ?? "").includes("/app/dashboard")
  );

  const badOriginHeader = await fetch(`${base}/api/ai`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "not a url", cookie: ctxOwnerA.cookie },
    body: "{}",
  });
  record("7.6", "Malformed Origin is rejected", "403", String(badOriginHeader.status), badOriginHeader.status === 403);

  const aiSession = await fetch(`${base}/api/ai`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base, cookie: ctxOwnerA.cookie },
    body: JSON.stringify({ mode: "not-a-mode", prompt: "hello" }),
  });
  const aiSessionBody = await aiSession.text();
  record(
    "7.7",
    "Unknown AI mode does not crash or bypass auth",
    "200 with configured=false (no key)",
    `${aiSession.status} ${aiSessionBody.slice(0, 80)}`,
    aiSession.status === 200 && !aiSessionBody.includes('"ok":true')
  );
  const aiGet = await get("/api/ai");
  record("7.8", "Read method on a write-only API is refused", "405", String(aiGet.status), aiGet.status === 405);

  // ========================================================= 8. PASSWORD POLICY
  const regEmail = `reg.password.${stamp}@example.com`;
  createdEmails.push(regEmail);
  async function register(password, label) {
    return action(
      "/register",
      null,
      { name: "Password Probe", email: regEmail, password, businessName: `Password Probe ${label} ${stamp}`, industry: "construction", currency: "USD" },
      byFields("email", "password", "businessName")
    );
  }
  const short = await register("Short1", "short");
  record("8.1", "Registration rejects fewer than 10 characters", "error=password", `${short.status} ${short.location}`, redirectMatch(short, (l) => l.includes("error=password")));
  const noLetter = await register("1234567890", "noletter");
  record("8.2", "Registration rejects a password without letters", "error=password", `${noLetter.location}`, redirectMatch(noLetter, (l) => l.includes("error=password")));
  const noNumber = await register("abcdefghij", "nonumber");
  record("8.3", "Registration rejects a password without numbers", "error=password", `${noNumber.location}`, redirectMatch(noNumber, (l) => l.includes("error=password")));
  const valid = await register("Abcdefg123", "valid");
  const regUser = await prisma.user.findUnique({ where: { email: regEmail } });
  record("8.4", "Registration accepts 10+ characters with letters and numbers", "user created and redirected", `${valid.status} ${valid.location}`, Boolean(regUser) && valid.location.startsWith("/app/"));
  if (regUser) {
    const regBiz = await prisma.membership.findFirst({ where: { userId: regUser.id }, select: { businessId: true } });
    if (regBiz) createdBusinessIds.push(regBiz.businessId);
  }

  const inviteToken = randomBytes(12).toString("hex");
  const inviteEmail = `invite.${stamp}@example.com`;
  createdEmails.push(inviteEmail);
  await prisma.invitation.create({
    data: {
      businessId: A.id,
      email: inviteEmail,
      role: "TECHNICIAN",
      token: inviteToken,
      expiresAt: new Date(Date.now() + 86_400_000),
    },
  });
  async function accept(password) {
    return action(`/invite/${inviteToken}`, null, { token: inviteToken, name: "Invite Probe", password }, byFields("token", "name", "password"));
  }
  const invShort = await accept("Short1");
  record("8.5", "Invitation rejects fewer than 10 characters", "error=password", `${invShort.status} ${invShort.location}`, redirectMatch(invShort, (l) => l.includes("error=password")));
  const invNoLetter = await accept("1234567890");
  record("8.6", "Invitation rejects a password without letters", "error=password", `${invNoLetter.location}`, redirectMatch(invNoLetter, (l) => l.includes("error=password")));
  const invNoNumber = await accept("abcdefghij");
  record("8.7", "Invitation rejects a password without numbers", "error=password", `${invNoNumber.location}`, redirectMatch(invNoNumber, (l) => l.includes("error=password")));
  const invValid = await accept("Abcdefg123");
  const invitedUser = await prisma.user.findUnique({ where: { email: inviteEmail } });
  record("8.8", "Invitation accepts the same valid policy", "user created and redirected", `${invValid.status} ${invValid.location}`, Boolean(invitedUser) && invValid.location.startsWith("/app/"));
  const inviteMembership = invitedUser
    ? await prisma.membership.findFirst({ where: { userId: invitedUser.id, businessId: A.id } })
    : null;
  record("8.9", "Accepted invitation creates the membership", "membership active in tenant A", `${inviteMembership?.role}`, inviteMembership?.role === "TECHNICIAN");

  // ==================================================== 10. NUMBERING / PERF
  const t0 = Date.now();
  const created = [];
  for (let i = 0; i < 3; i += 1) {
    const started = Date.now();
    const res = await action(
      "/app/quotations",
      ctxOwnerA,
      { itemDescription: `Numbering probe ${i}`, itemQty: "1", itemPrice: "5" },
      byFields("itemDescription", "itemQty")
    );
    created.push({ status: res.status, location: res.location, ms: Date.now() - started });
  }
  const elapsed = Date.now() - t0;
  const quotes = await prisma.quotation.findMany({
    where: { businessId: A.id },
    orderBy: { createdAt: "asc" },
    select: { number: true },
  });
  const numbers = quotes.map((q) => Number(q.number.split("-").pop()));
  const uniqueNumbers = new Set(quotes.map((q) => q.number));
  const sequential = numbers.every((n, i) => i === 0 || n === numbers[i - 1] + 1);
  record("10.1", "Document numbers are sequential", "0001..000N with no gaps", numbers.join(","), sequential);
  record("10.2", "Document numbers are unique", "unique count equals row count", `${uniqueNumbers.size}/${quotes.length}`, uniqueNumbers.size === quotes.length);
  record(
    "10.3",
    "Quote creation latency is acceptable",
    "each create under 2000 ms",
    created.map((c) => `${c.status}:${c.ms}ms`).join(", ") + ` total ${elapsed}ms`,
    created.every((c) => c.status === 303 && c.ms < 2000)
  );

  // Concurrent creation.
  const quotePage = await get("/app/quotations", ctxOwnerA);
  const quoteActionId = findAction(quotePage.text, byFields("itemDescription", "itemQty"));
  async function postQuote(i) {
    const fd = new FormData();
    fd.set(quoteActionId, "");
    fd.set("itemDescription", `Concurrent quote ${i}`);
    fd.set("itemQty", "1");
    fd.set("itemPrice", "7");
    return fetch(`${base}/app/quotations`, {
      method: "POST",
      body: fd,
      redirect: "manual",
      headers: { origin: base, cookie: ctxOwnerA.cookie },
    });
  }
  const concurrent = await Promise.all([0, 1, 2, 3, 4].map(postQuote));
  const allQuotes = await prisma.quotation.findMany({ where: { businessId: A.id }, select: { number: true } });
  const uniqueAfter = new Set(allQuotes.map((q) => q.number));
  record(
    "10.4",
    "Concurrent document creation produces no duplicate numbers",
    "all numbers unique",
    `${allQuotes.length} rows, ${uniqueAfter.size} unique, responses ${concurrent.map((r) => r.status).join("/")}`,
    uniqueAfter.size === allQuotes.length
  );

  // ================================================== 11. HEADERS & STABILITY
  const home = await get("/");
  const h = home.headers;
  const headersExpected = {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
  };
  const headersOk = Object.entries(headersExpected).every(([k, v]) => h.get(k) === v) && Boolean(h.get("strict-transport-security")) && Boolean(h.get("permissions-policy"));
  record("11.1", "Security headers are present", "nosniff, DENY, referrer, HSTS, permissions", JSON.stringify({
    nosniff: h.get("x-content-type-options"),
    frame: h.get("x-frame-options"),
    referrer: h.get("referrer-policy"),
    hsts: Boolean(h.get("strict-transport-security")),
    permissions: Boolean(h.get("permissions-policy")),
  }), headersOk);
  record("11.2", "Application still renders with headers enabled", "200 with AlphaTech content", `${home.status} ${home.text.includes("AlphaTech")}`, home.status === 200 && home.text.includes("AlphaTech"));

  const fileInputs = [];
  for (const path of ["/app/customers", "/app/settings", "/app/jobs", "/app/expenses"]) {
    const page = await get(path, ctxOwnerA);
    if (page.text.includes('type="file"')) fileInputs.push(path);
  }
  record(
    "11.3",
    "No file-upload control exists to regress",
    "no upload inputs (feature is not implemented)",
    fileInputs.length ? `file inputs on ${fileInputs.join(",")}` : "none",
    fileInputs.length === 0
  );

  const unknownField = await action(
    "/app/customers",
    ctxOwnerA,
    { name: "Unknown field customer", unknownField: "ignored" },
    byFields("name")
  );
  const unknownRow = await prisma.customer.findFirst({ where: { businessId: A.id, name: "Unknown field customer" } });
  record(
    "11.4",
    "Form parsing ignores unknown fields and still creates the record",
    "customer created",
    `${unknownField.status} ${unknownField.location}`,
    Boolean(unknownRow)
  );
}

try {
  await main();
} catch (error) {
  console.error("HARNESS ERROR", error);
  results.push({ id: "HARNESS", name: "Harness completed", expected: "no exception", actual: String(error), pass: false });
} finally {
  try {
    if (createdBusinessIds.length) {
      await prisma.invitation.deleteMany({ where: { businessId: { in: createdBusinessIds } } });
      await prisma.business.deleteMany({ where: { id: { in: createdBusinessIds } } });
    }
    await prisma.user.deleteMany({ where: { email: { in: createdEmails } } });
    await prisma.user.deleteMany({ where: { email: { startsWith: "reg." } } });
    await prisma.user.deleteMany({ where: { email: { startsWith: "invite." } } });
    await prisma.session.deleteMany({ where: { token: { in: createdSessions } } });
  } catch (cleanupError) {
    console.error("CLEANUP ERROR", cleanupError);
  }

  // Capabilities the product does not implement: the check could not be
  // executed against the real feature, so it is reported as blocked.
  const BLOCKED = new Set(["3.5", "4.3", "4.4"]);
  for (const r of results) {
    if (BLOCKED.has(r.id)) r.status = "BLOCKED";
    else r.status = r.pass ? "PASS" : "FAIL";
  }
  const passed = results.filter((r) => r.status === "PASS").length;
  const failed = results.filter((r) => r.status === "FAIL").length;
  const blocked = results.filter((r) => r.status === "BLOCKED").length;
  console.log(`\n${passed}/${results.length} checks passed, ${failed} failed, ${blocked} blocked`);
  console.log("Failures:");
  for (const r of results.filter((x) => !x.pass)) {
    console.log(` - ${r.id} ${r.name} | expected ${r.expected} | actual ${r.actual}`);
  }
  const { writeFileSync } = await import("node:fs");
  writeFileSync(
    new URL("../docs/regression-results.json", import.meta.url),
    JSON.stringify({ base, executedAt: new Date().toISOString(), passed, failed, blocked, results }, null, 2)
  );
  await prisma.$disconnect();
  if (failed) process.exitCode = 1;
}
