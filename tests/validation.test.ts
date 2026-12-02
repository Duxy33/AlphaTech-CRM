import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  emailField,
  errorCode,
  passwordField,
  passwordProblem,
  PASSWORD_MIN_LENGTH,
  requiredText,
  safeRedirectPath,
  slugify,
  ValidationError,
  wholeNumber,
} from "../lib/validation";

function form(values: Record<string, string>) {
  const fd = new FormData();
  for (const [key, value] of Object.entries(values)) fd.set(key, value);
  return fd;
}

describe("validation: text fields", () => {
  it("requires a non-empty value and trims it", () => {
    assert.equal(requiredText(form({ name: "  Tendai  " }), "name"), "Tendai");
    assert.throws(() => requiredText(form({ name: "   " }), "name"), ValidationError);
  });

  it("enforces minimum and maximum length", () => {
    assert.throws(() => requiredText(form({ a: "ab" }), "a", { min: 3 }), ValidationError);
    assert.equal(requiredText(form({ a: "abcdef" }), "a", { max: 4 }), "abcd");
  });

  it("carries a stable error code for redirects", () => {
    try {
      requiredText(form({}), "email", { code: "missing" });
      assert.fail("expected a validation error");
    } catch (error) {
      assert.equal(errorCode(error), "missing");
      assert.equal(errorCode(new Error("other"), "fallback"), "fallback");
    }
  });
});

describe("validation: email", () => {
  it("accepts a normal address and lowercases it", () => {
    assert.equal(emailField(form({ email: " Owner@AlphaTech.co.zw " }), "email"), "owner@alphatech.co.zw");
  });

  it("rejects malformed addresses", () => {
    for (const value of ["owner", "owner@", "@alphatech.co.zw", "owner@alphatech", "a b@c.co"]) {
      assert.throws(() => emailField(form({ email: value }), "email"), ValidationError, value);
    }
  });
});

describe("validation: password policy", () => {
  it("accepts a compliant password", () => {
    assert.equal(passwordProblem("FixturePassword123!"), null);
    assert.equal(passwordField(form({ password: "FixturePassword123!" }), "password"), "FixturePassword123!");
  });

  it("rejects short, letter-only and number-only passwords", () => {
    assert.notEqual(passwordProblem("short1"), null);
    assert.notEqual(passwordProblem("onlyletterslong"), null);
    assert.notEqual(passwordProblem("1234567890"), null);
    assert.ok(PASSWORD_MIN_LENGTH >= 10);
    assert.throws(() => passwordField(form({ password: "1234567890" }), "password"), ValidationError);
  });
});

describe("validation: slugs", () => {
  it("produces a url-safe slug", () => {
    assert.equal(slugify("Hillside Builders (Pvt) Ltd"), "hillside-builders-pvt-ltd");
    assert.equal(slugify("   "), "workspace");
    assert.equal(slugify("Ünïcode & Cö"), "unicode-co");
  });
});

describe("validation: numbers and redirects", () => {
  it("parses whole numbers with bounds", () => {
    assert.equal(wholeNumber(form({ seats: "12" }), "seats", { min: 1, max: 50 }), 12);
    assert.throws(() => wholeNumber(form({ seats: "0" }), "seats", { min: 1 }), ValidationError);
    assert.equal(wholeNumber(form({}), "seats", { fallback: 3 }), 3);
  });

  it("only accepts same-origin relative redirects", () => {
    assert.equal(safeRedirectPath("/app/jobs"), "/app/jobs");
    assert.equal(safeRedirectPath("https://evil.example"), "/app/dashboard");
    assert.equal(safeRedirectPath("//evil.example"), "/app/dashboard");
    assert.equal(safeRedirectPath("/\\evil"), "/app/dashboard");
    assert.equal(safeRedirectPath(undefined), "/app/dashboard");
  });
});
