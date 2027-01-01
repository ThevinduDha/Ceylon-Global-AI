import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { backend, fits, guard, loadFixtures, login, messages, origin, output, report, root, token } from "./local-demo.mjs";

const config = guard();
const env = readFileSync(path.join(root, "backend/.env"), "utf8");
for (const flag of ["GEMINI_ENABLED", "GEMINI_PRODUCT_ENABLED", "GEMINI_PORTFOLIO_ENABLED", "GEMINI_CONSULTANT_ENABLED",
  "LOCAL_VISION_ENABLED", "LOCAL_PORTFOLIO_DESCRIPTION_ENABLED", "LOCAL_CONSULTANT_ARTICLE1_ENABLED"]) {
  const value = env.match(new RegExp("^CEYLON_" + flag + "=([^\\r\\n]*)", "m"))?.[1].trim() ?? "false";
  assert.ok(value === "false", "This acceptance requires all model features disabled (including their default).");
}
const fixtures = loadFixtures();
const operator = await token(fixtures.accounts.operator, config.publishable);
const response = await backend(operator.bearer, "/me/operator/dashboard");
assert.equal(response.status, 200);
const data = await response.json();
assert.equal(data.vision, "disabled"); assert.equal(data.portfolio, "disabled"); assert.equal(data.consultant, "deterministic");
const owner = await token(fixtures.accounts.multi, config.publishable);
const draft = await backend(owner.bearer, "/me/portfolio/description", { method: "POST", body: JSON.stringify({
  language: "en", craft: "wood_carving", category: "woodcraft", material: "wood", confirmed: true,
}) });
assert.equal(draft.status, 503, "Disabled generation must return unavailable, not a fabricated draft.");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await login(page, fixtures.accounts.operator);
  await page.goto(origin + "/operator/dashboard", { timeout: 120000 });
  const panel = page.getByRole("region", { name: messages.ActorDashboard.runtime });
  await panel.waitFor({ timeout: 120000 });
  assert.equal(await panel.getByText(messages.ActorDashboard.runtimeValue.disabled, { exact: true }).count(), 2);
  assert.equal(await panel.getByText(messages.ActorDashboard.runtimeValue.deterministic, { exact: true }).count(), 1);
  await fits(page);
  await page.screenshot({ path: path.join(output, "phase-04-operator-disabled.png"), fullPage: true });
} finally { await browser.close(); }
report("phase-04-ai-disabled", [{ case: "all model flags disabled; actual Operator contract truthful", passed: true },
  { case: "actual authenticated portfolio generation fails closed", status: 503, model_calls: 0 },
  { case: "real Operator password sign-in and disabled/deterministic UI", passed: true }]);
console.log("PASS real local disabled AI contract and unavailable drafting; no model request made.");
