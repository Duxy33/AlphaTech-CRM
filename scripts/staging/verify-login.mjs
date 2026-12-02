/** Verifies the real sign-in flow and session cookie flags against staging. */
const base = (process.argv[2] ?? "https://127.0.0.1:3443").replace(/\/+$/, "");
const password = process.env.STAGING_PASSWORD;
if (!password) {
  console.error("STAGING_PASSWORD is required (the seeded owner password).");
  process.exit(1);
}

const html = await (await fetch(`${base}/login`)).text();
const form = [...html.matchAll(/<form[^>]*>([\s\S]*?)<\/form>/g)]
  .map((m) => m[1])
  .find((f) => f.includes('name="email"'));
if (!form) throw new Error("login form not found");
const actionId = /\$ACTION_ID_[a-f0-9]+/.exec(form)?.[0];
if (!actionId) throw new Error("login action id not found");

async function login(password) {
  const body = new FormData();
  body.set(actionId, "");
  body.set("email", "owner@alphatech.co.zw");
  body.set("password", password);
  return fetch(`${base}/login`, { method: "POST", body, redirect: "manual", headers: { origin: base } });
}

const bad = await login("WrongPassword123");
console.log("wrong-password", bad.status, bad.headers.get("location"));

const good = await login(password);
const setCookie = good.headers.getSetCookie().join(" ; ");
console.log("valid-login", good.status, good.headers.get("location"));
console.log("cookie-flags", setCookie.replace(/at_session=[a-f0-9]+/, "at_session=<redacted>"));

const cookie = setCookie.split(";")[0];
for (const path of ["/app/dashboard", "/app/customers", "/app/reports", "/api/health"]) {
  const res = await fetch(`${base}${path}`, { redirect: "manual", headers: { cookie } });
  console.log("session-page", path, res.status, res.headers.get("location") ?? "");
}

const anonymous = await fetch(`${base}/app/dashboard`, { redirect: "manual" });
console.log("anonymous-dashboard", anonymous.status, anonymous.headers.get("location"));
