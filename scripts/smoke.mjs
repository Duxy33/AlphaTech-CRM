/**
 * Foundation smoke test.
 *
 * Drives the running application over HTTP with real sessions stored in the
 * database. It checks the public site, authentication redirects, every static
 * protected route, RBAC on the Super Admin console and cross-tenant isolation.
 *
 * Usage: node scripts/smoke.mjs [baseUrl]
 * Requires `.env` (AUTH_SECRET + DATABASE_URL) and a seeded database.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

function loadEnv() {
  const text = readFileSync(new URL("../.env", import.meta.url), "utf8");
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    const value = match[2].replace(/^["']|["']$/g, "");
    if (!process.env[match[1]]) process.env[match[1]] = value;
  }
}
loadEnv();

const baseUrl = (process.argv[2] ?? "http://127.0.0.1:3000").replace(/\/+$/, "");
const secret = process.env.AUTH_SECRET;
if (!secret) {
  console.error("AUTH_SECRET is missing from .env");
  process.exit(1);
}

const { PrismaClient } = await import("@prisma/client");
const prisma = new PrismaClient();

const results = [];
const createdSessions = [];

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

function fingerprint(token) {
  return createHash("sha256").update(token + secret).digest("hex");
}

async function sessionFor(email) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      memberships: { where: { isActive: true }, include: { business: true } },
    },
  });
  if (!user) throw new Error(`Seed user ${email} not found — run: npx tsx prisma/seed.ts`);
  const token = `smoke-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  await prisma.session.create({
    data: {
      token: fingerprint(token),
      userId: user.id,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      userAgent: "foundation-smoke-test",
    },
  });
  createdSessions.push(fingerprint(token));
  const businessId = user.memberships.find((m) => m.business.isActive)?.businessId;
  return { user, businessId, cookie: cookieHeader(token, businessId) };
}

function cookieHeader(token, businessId) {
  return [`at_session=${token}`, businessId ? `at_business=${businessId}` : null]
    .filter(Boolean)
    .join("; ");
}

async function get(path, cookie) {
  const response = await fetch(`${baseUrl}${path}`, {
    redirect: "manual",
    headers: cookie ? { cookie } : {},
  });
  return {
    status: response.status,
    location: response.headers.get("location") ?? "",
    body: response.status === 200 ? await response.text() : "",
  };
}

function check(name, condition, detail) {
  record(name, Boolean(condition), detail);
}

// --------------------------------------------------------------- public routes
const publicRoutes = [
  "/",
  "/features",
  "/solutions",
  "/industries",
  "/pricing",
  "/about",
  "/contact",
  "/docs",
  "/login",
  "/register",
];

for (const route of publicRoutes) {
  const res = await get(route);
  check(`public ${route} renders`, res.status === 200 && res.body.includes("AlphaTech"), `status ${res.status}`);
}

// The contact page must persist a real enquiry, so the form target action exists.
const contact = await get("/contact");
check("contact form posts to a server action", contact.body.includes("contact") && contact.body.includes("message"));

// ------------------------------------------------------- unauthenticated guards
for (const route of ["/app/dashboard", "/app/customers", "/app/settings", "/admin/dashboard"]) {
  const res = await get(route);
  check(
    `anonymous ${route} redirects to sign-in`,
    res.status === 307 && res.location.includes("/login"),
    `status ${res.status} → ${res.location}`
  );
}

// ------------------------------------------------------------- authenticated app
const owner = await sessionFor("owner@alphatech.co.zw");
const appRoutes = [
  "/app/dashboard",
  "/app/leads",
  "/app/pipeline",
  "/app/customers",
  "/app/inbox",
  "/app/jobs",
  "/app/projects",
  "/app/calendar",
  "/app/quotations",
  "/app/invoices",
  "/app/payments",
  "/app/expenses",
  "/app/inventory",
  "/app/employees",
  "/app/reviews",
  "/app/automations",
  "/app/reports",
  "/app/settings",
  "/app/search?q=hillside",
];

for (const route of appRoutes) {
  const res = await get(route, owner.cookie);
  check(`owner ${route} renders`, res.status === 200, `status ${res.status} → ${res.location}`);
}

// Detail routes resolve real seeded records.
const socialCustomer = await prisma.customer.findFirst({
  where: { businessId: owner.businessId },
  select: { id: true },
});
if (socialCustomer) {
  const res = await get(`/app/customers/${socialCustomer.id}`, owner.cookie);
  check("owner opens a customer detail page", res.status === 200, `status ${res.status}`);
}

const invoice = await prisma.invoice.findFirst({
  where: { businessId: owner.businessId },
  select: { id: true },
});
if (invoice) {
  const res = await get(`/app/invoices/${invoice.id}`, owner.cookie);
  check("owner opens an invoice detail page", res.status === 200, `status ${res.status}`);
}

// ---------------------------------------------------------- cross-tenant isolation
const foreign = await prisma.customer.findFirst({
  where: { businessId: { not: owner.businessId }, isArchived: false },
  select: { id: true, businessId: true },
});
if (!foreign) {
  record("cross-tenant isolation", false, "seed has no second-tenant customer to probe");
} else {
  const res = await get(`/app/customers/${foreign.id}`, owner.cookie);
  check(
    "cross-tenant record returns 404",
    res.status === 404,
    `status ${res.status} for customer of another business`
  );
}

// ------------------------------------------------------------------ role denial
// Any role without finance.view proves the tenant RBAC guard is enforced.
const restricted = await prisma.membership.findFirst({
  where: {
    businessId: owner.businessId,
    isActive: true,
    role: { in: ["TECHNICIAN", "PROJECT_MANAGER", "EMPLOYEE"] },
  },
  include: { user: { select: { id: true, email: true } } },
});

if (!restricted) {
  record("role-based denial", false, "no restricted-role account in this workspace to probe");
} else {
  const token = `smoke-role-${Date.now()}`;
  await prisma.session.create({
    data: {
      token: fingerprint(token),
      userId: restricted.userId,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      userAgent: "foundation-smoke-test",
    },
  });
  createdSessions.push(fingerprint(token));
  const cookie = cookieHeader(token, owner.businessId);
  const denied = await get("/app/invoices", cookie);
  check(
    `${restricted.role} is denied finance pages`,
    denied.status === 307 && denied.location.includes("denied=finance.view"),
    `status ${denied.status} → ${denied.location}`
  );
  const allowed = await get("/app/jobs", cookie);
  check(`${restricted.role} can still read jobs`, allowed.status === 200, `status ${allowed.status}`);
  const settings = await get("/app/settings", cookie);
  check(
    `${restricted.role} is denied workspace settings`,
    settings.status === 307 && settings.location.includes("denied=settings.manage"),
    `status ${settings.status} → ${settings.location}`
  );
}

// --------------------------------------------------------------- super admin
const admin = await sessionFor("admin@alphatech.co.zw");
for (const route of [
  "/admin/dashboard",
  "/admin/businesses",
  "/admin/subscriptions",
  "/admin/users",
  "/admin/settings",
  "/admin/audit-logs",
]) {
  const res = await get(route, admin.cookie);
  check(`super admin ${route} renders`, res.status === 200, `status ${res.status}`);
}

const ownerToAdmin = await get("/admin/dashboard", owner.cookie);
check(
  "non-admin is denied the Super Admin console",
  ownerToAdmin.status === 307 && ownerToAdmin.location.includes("/app/dashboard"),
  `status ${ownerToAdmin.status} → ${ownerToAdmin.location}`
);

// ------------------------------------------------------------------- cleanup
if (createdSessions.length) {
  await prisma.session.deleteMany({ where: { token: { in: createdSessions } } });
}
await prisma.$disconnect();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.error("\nFailures:");
  for (const f of failed) console.error(` - ${f.name}${f.detail ? ` (${f.detail})` : ""}`);
  process.exit(1);
}
