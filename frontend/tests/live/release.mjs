import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { api, backend, guard, loadFixtures, messages, newAccount, origin, report, saveFixtures, signup, token } from "./local-demo.mjs";

const config = guard();
const fixtures = loadFixtures();
const health = await fetch(api + "/health"); assert.equal(health.status, 200);
const specification = await (await fetch(api + "/openapi.json")).json();
assert.ok(specification.components.schemas.Business.properties.primary_crafts);
assert.ok(specification.components.schemas.ProductDetail.properties.volume);
assert.equal((await fetch(api + "/me")).status, 401);
assert.equal((await fetch(api + "/auth/enrol/operator", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status, 404);
const checks = [{ case: "current API contracts, liveness, anonymous denial and no public Operator enrollment", passed: true }];
const browser = await chromium.launch();
let stage = "registration";
try {
  for (const role of ["artisan", "buyer"]) {
    stage = "fresh " + role + " password registration";
    const context = await browser.newContext(); const page = await context.newPage();
    const account = newAccount("release-" + role, role);
    await signup(page, account);
    fixtures.accounts["release" + (role === "artisan" ? "Artisan" : "Buyer")] = account; saveFixtures(fixtures);
    assert.equal(await page.locator('input[autocomplete="one-time-code"]').count(), 0);
    await page.reload({ timeout: 120000 });
    assert.equal(new URL(page.url()).pathname, role === "artisan" ? "/onboarding" : "/buyer/dashboard");
    const session = await token(account, config.publishable);
    assert.equal((await backend(session.bearer, "/me/operator/dashboard")).status, 403);
    checks.push({ case: role + " fresh signup", mandatory_otp: false, automatically_signed_in: true,
      session_survives_reload: true, operator_denied: true });
    console.log("PASS fresh " + role + " signup and automatic sign-in without mandatory OTP.");
    await context.close();
  }
  stage = "Operator and observed evidence";
  const operator = await token(fixtures.accounts.operator, config.publishable);
  const response = await backend(operator.bearer, "/me/operator/dashboard"); assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.vision, "disabled"); assert.equal(data.portfolio, "disabled"); assert.equal(data.consultant, "deterministic");
  assert.equal(data.trade.rows, 90); assert.equal(data.knowledge.reduce((n, row) => n + row.chunks, 0), 122);
  stage = "recovery request entry";
  const page = await browser.newPage(); await page.goto(origin + "/forgot-password", { timeout: 120000 });
  await page.getByRole("heading", { name: messages.Auth.forgot.title, exact: true }).waitFor({ timeout: 120000 });
  await page.locator('input[name="email"]').waitFor({ timeout: 120000 });
  assert.equal(await page.locator('input[name="password"]').count(), 0);
  checks.push({ case: "recovery request entry remains separate from password reset", passed: true,
    note: "OTP lifecycle is covered by backend/frontend regressions; this smoke sends no recovery email" });
  checks.push({ case: "Operator access, retained evidence and AI-off state", passed: true });
  fixtures.phase8SmokeComplete = true; saveFixtures(fixtures); report("phase-08-smoke", checks);
  console.log("PASS final local registration, access boundaries, recovery entry and AI-off evidence smoke.");
} catch (error) {
  report("phase-08-smoke-failed", [...checks, { stage, failure: error.message.split("\n")[0] }]);
  console.error("Final local smoke stopped at " + stage + ": " + error.message.split("\n")[0]); process.exitCode = 1;
} finally { await browser.close(); }
