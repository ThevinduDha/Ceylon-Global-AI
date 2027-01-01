import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { backend, fits, frontend, guard, loadFixtures, login, messages, origin, output, report, root, token } from "./local-demo.mjs";

const config = guard();
const env = readFileSync(path.join(root, "backend/.env"), "utf8");
for (const flag of ["GEMINI_ENABLED", "LOCAL_VISION_ENABLED", "LOCAL_PORTFOLIO_DESCRIPTION_ENABLED", "LOCAL_CONSULTANT_ARTICLE1_ENABLED"]) {
  assert.ok((env.match(new RegExp("^CEYLON_" + flag + "=([^\\r\\n]*)", "m"))?.[1].trim() ?? "false") === "false", "Model integrations must remain off.");
}
const fixtures = loadFixtures();
const owner = await token(fixtures.accounts.single, config.publishable);
const productResponse = await backend(owner.bearer, "/me/products/" + fixtures.products.batik.id);
assert.equal(productResponse.status, 200);
const product = await productResponse.json();
const checks = [];
for (const [market, currency] of [["USA", "USD"], ["GBR", "GBP"], ["DEU", "EUR"], ["FRA", "EUR"], ["AUS", "AUD"]]) {
  const query = new URLSearchParams({ expected_revision: String(product.revision), evidence_mode: "observed", target_market: market,
    currency, offer_basis: "each" });
  const response = await backend(owner.bearer, "/me/products/" + product.id + "/market-intelligence/availability?" + query);
  assert.equal(response.status, 200, "Real market availability must be readable.");
  const data = await response.json();
  assert.equal(data.status, "missing_product_information"); assert.equal(data.asking_price_cohort.status, "unavailable");
  assert.equal(data.trade_context.observations.length, 15);
  assert.ok(data.trade_context.observations.every(value => value.economy_code === market && value.attribution));
  checks.push({ case: market + " observed context", aggregate_observations: 15, price_withheld: true });
}
console.log("PASS five markets: actual aggregate WDI context and no invented asking prices.");
const question = "What does Regulation 1007/2011 Article 90 cover?";
async function consult(body, expected) {
  const response = await backend(owner.bearer, "/me/export-consultant/query", { method: "POST", body: JSON.stringify(body) });
  assert.equal(response.status, expected, "Actual consultant response must match its evidence/generation boundary.");
  return response.json();
}
for (const language of ["en", "si", "ta"]) {
  const data = await consult({ question, response_language: language, target_jurisdiction: "EU" }, 200);
  assert.equal(data.status, "insufficient_evidence"); assert.equal(data.language, language);
  assert.equal(data.mode, "predefined"); assert.equal(data.retrieval.mode, "lexical");
  assert.deepEqual(data.claims, []); assert.deepEqual(data.citations, []); assert.equal(data.model, null);
  checks.push({ case: "unsupported provision " + language, localized_abstention: true, lexical_only: true });
}
const disabled = await consult({ question: "What does Regulation 1007/2011 Article 1 cover?", response_language: "en", target_jurisdiction: "EU" }, 503);
assert.equal(disabled.error.code, "GENERATION_UNAVAILABLE");
const outside = await consult({ question: "What customs duties apply to a scarf?", response_language: "en", target_jurisdiction: "US" }, 200);
assert.equal(outside.status, "out_of_scope"); assert.deepEqual(outside.claims, []);
checks.push({ case: "supported evidence with AI off", generation_unavailable: true, unsupported_scope_abstains: true });
const other = await token(fixtures.accounts.multi, config.publishable);
const foreign = await backend(other.bearer, "/me/export-consultant/query", { method: "POST", body: JSON.stringify({ question,
  product_context: { product_id: product.id, expected_revision: product.revision }, target_jurisdiction: "EU" }) });
assert.equal(foreign.status, 404);
checks.push({ case: "cross-owner attached product", status: 404 });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await login(page, fixtures.accounts.single);
  await page.goto(origin + "/export-consultant", { timeout: 120000 });
  await page.locator("#consultation-question").fill(question);
  await page.locator("#consultation-target").selectOption("EU");
  await page.getByLabel(messages.ExportConsultant.context.language, { exact: true }).selectOption("ta");
  const pending = page.waitForResponse(value => value.url() === origin + "/api/export-consultant/query", { timeout: 120000 });
  await page.getByRole("button", { name: messages.ExportConsultant.composer.submit, exact: true }).click();
  assert.equal((await pending).status(), 200);
  const tamil = JSON.parse(readFileSync(path.join(frontend, "src/i18n/messages/ta.json"), "utf8"));
  await page.getByRole("heading", { name: tamil.ExportConsultant.result.insufficient.title, exact: true }).waitFor({ timeout: 120000 });
  for (const width of [375, 768, 1440]) { await page.setViewportSize({ width, height: 1000 }); await fits(page); }
  await page.screenshot({ path: path.join(output, "phase-06-tamil-abstention.png"), fullPage: true, animations: "disabled", timeout: 45000 });
  checks.push({ case: "real consultant UI", tamil_response: true, viewports: [375, 768, 1440] });
} finally { await browser.close(); }
report("phase-06-intelligence", checks);
console.log("PASS actual multilingual evidence abstention, owner isolation and AI-disabled delivery.");
