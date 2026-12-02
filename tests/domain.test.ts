import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { can, ROLES } from "../lib/rbac";
import { CURRENCIES, convertCents, isSupportedCurrency, money, toCents } from "../lib/money";
import { INDUSTRIES, PLANS, industryPreset } from "../lib/catalog";
import { PLAN } from "../lib/plans";
import { hashPassword, verifyPassword } from "../lib/password";

describe("rbac", () => {
  it("grants the owner full workspace control", () => {
    for (const permission of ["crm.manage", "finance.manage", "team.manage", "settings.manage"] as const) {
      assert.equal(can("OWNER", permission), true, permission);
    }
  });

  it("denies finance writes to field roles", () => {
    assert.equal(can("TECHNICIAN", "finance.manage"), false);
    assert.equal(can("TECHNICIAN", "finance.view"), false);
    assert.equal(can("PROJECT_MANAGER", "finance.manage"), false);
    assert.equal(can("SALESPERSON", "settings.manage"), false);
  });

  it("gives the accountant money access but not settings", () => {
    assert.equal(can("ACCOUNTANT", "finance.manage"), true);
    assert.equal(can("ACCOUNTANT", "settings.manage"), false);
  });

  it("denies every permission to an unknown role", () => {
    assert.equal(can("GHOST", "crm.view"), false);
    assert.equal(can("", "crm.view"), false);
  });

  it("exposes exactly the eight supported roles", () => {
    assert.equal(ROLES.length, 8);
    assert.deepEqual(
      ROLES.map((r) => r.value).sort(),
      ["ACCOUNTANT", "ADMIN", "EMPLOYEE", "MANAGER", "OWNER", "PROJECT_MANAGER", "SALESPERSON", "TECHNICIAN"]
    );
  });

});

describe("money", () => {
  it("parses decimals into integer minor units", () => {
    assert.equal(toCents("1,240.50"), 124050);
    assert.equal(toCents("0.01"), 1);
    assert.equal(toCents(""), 0);
  });

  it("only converts with an explicit positive rate", () => {
    assert.equal(convertCents(100000, 0.0385), 3850);
    assert.equal(convertCents(1000, 2), 2000);
  });

  it("formats each supported currency", () => {
    assert.match(money(448500, "USD"), /4,485\.00/);
    assert.match(money(50000, "ZiG"), /^ZiG /);
    assert.equal(CURRENCIES.length, 9);
    assert.equal(isSupportedCurrency("USD"), true);
    assert.equal(isSupportedCurrency("XYZ"), false);
  });
});

describe("catalog", () => {
  it("ships twelve industry profiles with categories", () => {
    assert.equal(INDUSTRIES.length, 12);
    for (const industry of INDUSTRIES) {
      assert.ok(industry.categories.length >= 4, industry.slug);
    }
    assert.equal(industryPreset("unknown-trade").slug, "construction");
  });

  it("keeps plan pricing in a single source of truth", () => {
    for (const [id, definition] of Object.entries(PLAN)) {
      const listing = PLANS.find((p) => p.id === id);
      assert.ok(listing, id);
      assert.equal(listing.priceCents, definition.priceCents, id);
      assert.equal(listing.seats, definition.seats, id);
    }
  });
});

describe("password hashing", () => {
  it("round-trips a password", async () => {
    const stored = await hashPassword("FixturePassword123!");
    assert.match(stored, /^s2\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    assert.equal(await verifyPassword("FixturePassword123!", stored), true);
    assert.equal(await verifyPassword("FixturePassword123", stored), false);
  });

  it("salts each hash independently", async () => {
    const a = await hashPassword("same-password");
    const b = await hashPassword("same-password");
    assert.notEqual(a, b);
    assert.equal(await verifyPassword("same-password", a), true);
    assert.equal(await verifyPassword("same-password", b), true);
  });

  it("rejects malformed stored values", async () => {
    assert.equal(await verifyPassword("x", "plaintext"), false);
    assert.equal(await verifyPassword("x", "s1$aa$bb"), false);
    assert.equal(await verifyPassword("x", "s2$$"), false);
  });
});
