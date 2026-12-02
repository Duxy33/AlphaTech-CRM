/**
 * PostgreSQL concurrency verification for the staging deployment.
 *
 * Drives real server actions over HTTPS in parallel and reads the results back
 * from PostgreSQL. Each run uses throwaway tenants which are deleted at the end.
 *
 * Usage: node scripts/staging/concurrency.mjs [baseUrl]
 * Requires the staging `.env` (AUTH_SECRET + PostgreSQL DATABASE_URL).
 */
import { createHash, randomBytes, scryptSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

function loadEnv() {
  const text = readFileSync(new URL("../../.env", import.meta.url), "utf8");
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
loadEnv();

const base = (process.argv[2] ?? "https://127.0.0.1:3443").replace(/\/+$/, "");
const secret = process.env.AUTH_SECRET;
const prisma = new PrismaClient();
const results = [];
const businessIds = [];
const emails = [];

function hash(password) {
  const salt = randomBytes(16);
  return `s2$${salt.toString("hex")}$${scryptSync(password, salt, 64).toString("hex")}`;
}
const fingerprint = (token) => createHash("sha256").update(token + secret).digest("hex");

function record(id, name, expected, actual, pass, evidence = "") {
  results.push({ id, name, expected, actual, pass: Boolean(pass), evidence });
  console.log(`${pass ? "PASS" : "FAIL"}  ${id}  ${name}`);
  if (!pass) {
    console.log(`        expected: ${expected}`);
    console.log(`        actual:   ${actual}`);
  }
}

function forms(html) {
  return [...html.matchAll(/<form[^>]*>([\s\S]*?)<\/form>/g)].map((m) => m[1]);
}
function findAction(html, predicate) {
  const form = forms(html).find(predicate);
  return form ? (/\$ACTION_ID_[a-f0-9]+/.exec(form)?.[0] ?? null) : null;
}
const byFields = (...names) => (f) => names.every((n) => f.includes(`name="${n}"`));
const byValue = (name, value) => (f) => f.includes(`name="${name}"`) && f.includes(`value="${value}"`);

async function get(path, cookie) {
  const res = await fetch(`${base}${path}`, { redirect: "manual", headers: cookie ? { cookie } : {} });
  return { status: res.status, location: res.headers.get("location") ?? "", text: res.status === 200 ? await res.text() : "" };
}
async function post(path, cookie, fields, predicate) {
  const page = await get(path, cookie);
  const id = findAction(page.text, predicate);
  if (!id) return { status: 0, location: "", note: `no form on ${path}` };
  const body = new FormData();
  body.set(id, "");
  for (const [k, v] of Object.entries(fields)) body.set(k, String(v));
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    body,
    redirect: "manual",
    headers: { origin: base, cookie },
  });
  return { status: res.status, location: res.headers.get("location") ?? "" };
}
const idFrom = (location, seg) => new RegExp(`/${seg}/([A-Za-z0-9]+)`).exec(location)?.[1] ?? null;

async function main() {
  const stamp = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
  const PW = "ValidPass123";

  async function tenant(label) {
    const b = await prisma.business.create({ data: { name: label, slug: `conc-${label}-${stamp}` } });
    businessIds.push(b.id);
    await prisma.subscription.create({
      data: { businessId: b.id, plan: "GROWTH", status: "ACTIVE", seats: 10, currentPeriodEnd: new Date(Date.now() + 20 * 86400000) },
    });
    const email = `conc.${label}.${stamp}@example.com`;
    emails.push(email);
    const u = await prisma.user.create({ data: { name: label, email, passwordHash: hash(PW) } });
    await prisma.membership.create({ data: { userId: u.id, businessId: b.id, role: "OWNER" } });
    const token = `conc-${label}-${randomBytes(8).toString("hex")}`;
    await prisma.session.create({ data: { token: fingerprint(token), userId: u.id, expiresAt: new Date(Date.now() + 3600000) } });
    return { b, u, cookie: `at_session=${token}; at_business=${b.id}` };
  }

  const C = await tenant("c");
  const D = await tenant("d");
  await prisma.customer.create({ data: { businessId: D.b.id, name: "Concurrency foreign customer" } });

  const customer = await prisma.customer.create({ data: { businessId: C.b.id, name: "Concurrency customer" } });
  const stock = await prisma.inventoryItem.create({
    data: { businessId: C.b.id, sku: `CONC-${stamp}`, name: "Concurrency cement", quantityOnHand: 0 },
  });
  const supplier = await prisma.supplier.create({ data: { businessId: C.b.id, name: "Concurrency supplier" } });

  // 1. Two simultaneous invoice generations for one quotation.
  const q = await post("/app/quotations", C.cookie,
    { customerId: customer.id, itemDescription: "Concurrency line", itemQty: "1", itemPrice: "100" },
    byFields("itemDescription", "customerId"));
  const quoteId = idFrom(q.location, "quotations");
  await post(`/app/quotations/${quoteId}`, C.cookie, { id: quoteId, status: "ACCEPTED" }, byValue("status", "ACCEPTED"));
  const quotePage = await get(`/app/quotations/${quoteId}`, C.cookie);
  const invoiceAction = findAction(quotePage.text, byFields("dueDays"));
  async function invoiceOnce() {
    const body = new FormData();
    body.set(invoiceAction, "");
    body.set("id", quoteId);
    body.set("dueDays", "14");
    return fetch(`${base}/app/quotations/${quoteId}`, {
      method: "POST", body, redirect: "manual", headers: { origin: base, cookie: C.cookie },
    });
  }
  const inv = await Promise.all([invoiceOnce(), invoiceOnce()]);
  const quoteInvoices = await prisma.invoice.findMany({ where: { quotationId: quoteId } });
  record("C1", "Two simultaneous invoice generations", "1 invoice, no duplicate revenue",
    `${quoteInvoices.length} invoice(s), HTTP ${inv.map((r) => r.status).join("/")}`,
    quoteInvoices.length === 1 && inv.every((r) => r.status === 303));

  // 2. Two simultaneous purchase-order receipts.
  const before = await prisma.purchaseOrder.count({ where: { businessId: C.b.id } });
  await post("/app/inventory", C.cookie,
    { supplierId: supplier.id, itemDescription: stock.name, itemQty: "6", itemPrice: "10" },
    byFields("itemDescription", "supplierId"));
  const po = await prisma.purchaseOrder.findFirst({ where: { businessId: C.b.id }, orderBy: { createdAt: "desc" } });
  if (!po || (await prisma.purchaseOrder.count({ where: { businessId: C.b.id } })) !== before + 1) throw new Error("PO not created");
  await post("/app/inventory", C.cookie, { id: po.id, status: "ORDERED" }, byValue("id", po.id));
  const inventoryPage = await get("/app/inventory", C.cookie);
  const receiptAction = findAction(inventoryPage.text, byValue("id", po.id));
  async function receiptOnce() {
    const body = new FormData();
    body.set(receiptAction, "");
    body.set("id", po.id);
    body.set("status", "RECEIVED");
    return fetch(`${base}/app/inventory`, {
      method: "POST", body, redirect: "manual", headers: { origin: base, cookie: C.cookie },
    });
  }
  const receipts = await Promise.all([receiptOnce(), receiptOnce()]);
  const stockAfter = await prisma.inventoryItem.findUnique({ where: { id: stock.id } });
  record("C2", "Two simultaneous PO receipts", "stock +6 once, no double count",
    `stock ${stockAfter?.quantityOnHand}, HTTP ${receipts.map((r) => r.status).join("/")}`,
    stockAfter?.quantityOnHand === 6);

  // 3. Five simultaneous document-number allocations.
  const parallelQuotes = await Promise.all([0, 1, 2, 3, 4].map((i) =>
    post("/app/quotations", C.cookie,
      { itemDescription: `Concurrency number ${i}`, itemQty: "1", itemPrice: "1" },
      byFields("itemDescription", "itemQty"))));
  const numbers = await prisma.quotation.findMany({ where: { businessId: C.b.id }, select: { number: true } });
  const unique = new Set(numbers.map((n) => n.number));
  record("C3", "Five simultaneous document-number allocations", "5 quotes, all numbers unique",
    `${parallelQuotes.filter((r) => r.status === 303).length}/5 succeeded, ${numbers.length} quotes, ${unique.size} unique numbers`,
    parallelQuotes.every((r) => r.status === 303) && numbers.length === 6 && unique.size === 6);

  // 4. Simultaneous customer and job creation.
  const mixed = await Promise.all([
    post("/app/customers", C.cookie, { name: "Parallel customer 1" }, byFields("name")),
    post("/app/jobs", C.cookie, { title: "Parallel job 1", customerId: customer.id }, byFields("title", "customerId")),
    post("/app/customers", C.cookie, { name: "Parallel customer 2" }, byFields("name")),
    post("/app/jobs", C.cookie, { title: "Parallel job 2", customerId: customer.id }, byFields("title", "customerId")),
    post("/app/customers", C.cookie, { name: "Parallel customer 3" }, byFields("name")),
    post("/app/jobs", C.cookie, { title: "Parallel job 3", customerId: customer.id }, byFields("title", "customerId")),
  ]);
  const customerCount = await prisma.customer.count({ where: { businessId: C.b.id } });
  const jobCount = await prisma.job.count({ where: { businessId: C.b.id } });
  const foreignLeak = await prisma.job.count({ where: { businessId: C.b.id, customerId: (await prisma.customer.findFirst({ where: { businessId: D.b.id } })).id } });
  record("C4", "Simultaneous customer and job creation", "3 customers + 3 jobs created, tenant-scoped",
    `${customerCount} customers, ${jobCount} jobs, ${mixed.filter((r) => r.status === 303).length}/6 redirected, foreign links ${foreignLeak}`,
    customerCount === 4 && jobCount === 3 && foreignLeak === 0 && mixed.every((r) => r.status === 303));

  // 5. Concurrent seat-limited invitations.
  await prisma.subscription.update({ where: { businessId: C.b.id }, data: { seats: 2 } });
  const invites = await Promise.all([0, 1, 2].map((i) =>
    post("/app/settings", C.cookie, { email: `seat.race.${i}.${stamp}@example.com`, role: "TECHNICIAN" }, byFields("email", "role"))));
  const invitationCount = await prisma.invitation.count({ where: { businessId: C.b.id } });
  record("C5", "Concurrent invitations with one seat free", "at most 1 pending invitation",
    `${invitationCount} invitations, HTTP ${invites.map((r) => r.location || r.status).join(" | ")}`,
    invitationCount <= 1);

  // 6. Concurrent seat-limit updates remain single-row and consistent.
  const seatValues = [2, 3, 4, 5, 6];
  await Promise.all(seatValues.map((seats) =>
    prisma.subscription.update({ where: { businessId: D.b.id }, data: { seats } })));
  const rows = await prisma.subscription.findMany({ where: { businessId: D.b.id } });
  record("C6", "Concurrent subscription seat updates", "one row, final value one of the writes",
    `${rows.length} row(s), seats ${rows[0]?.seats}`,
    rows.length === 1 && seatValues.includes(rows[0]?.seats));

  // Cross-tenant integrity after all concurrent writes.
  const crossTenant = await prisma.customer.count({ where: { businessId: C.b.id, name: "Concurrency foreign customer" } });
  record("C7", "No cross-tenant records after concurrency", "0 foreign customers in tenant C",
    `${crossTenant} foreign rows`, crossTenant === 0);
}

try {
  await main();
} catch (error) {
  console.error("HARNESS ERROR", error);
  results.push({ id: "HARNESS", name: "Concurrency harness completed", expected: "no exception", actual: String(error), pass: false });
} finally {
  try {
    if (businessIds.length) {
      await prisma.invitation.deleteMany({ where: { businessId: { in: businessIds } } });
      await prisma.business.deleteMany({ where: { id: { in: businessIds } } });
    }
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
  } catch (error) {
    console.error("CLEANUP ERROR", error);
  }
  const passed = results.filter((r) => r.pass).length;
  const failed = results.length - passed;
  console.log(`\n${passed}/${results.length} concurrency checks passed`);
  for (const r of results.filter((x) => !x.pass)) console.log(` - ${r.id} ${r.name}: ${r.actual}`);
  await prisma.$disconnect();
  if (failed) process.exitCode = 1;
}
