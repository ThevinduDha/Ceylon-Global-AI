import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import path from "node:path";
import { backend, fits, guard, loadFixtures, login, messages, origin, output, report, token } from "./local-demo.mjs";

const config = guard();
const fixtures = loadFixtures();
const operator = await token(fixtures.accounts.operator, config.publishable);
const response = await backend(operator.bearer, "/me/operator/dashboard");
assert.equal(response.status, 200);
const data = await response.json();
assert.equal(data.trade.rows, 90); assert.equal(data.trade.available, 89);
assert.equal(data.knowledge.reduce((sum, row) => sum + row.documents, 0), 2);
assert.equal(data.knowledge.reduce((sum, row) => sum + row.chunks, 0), 122);
for (const source of ["world-bank-wdi", "eur-lex"]) {
  assert.ok(data.sources.find(value => value.code === source && value.eligible && value.last_completed));
  assert.ok(data.ingestion.find(value => value.source === source && value.status === "succeeded" && !value.synthetic));
}
assert.equal(data.vision, "disabled"); assert.equal(data.portfolio, "disabled");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await login(page, fixtures.accounts.operator);
  await page.goto(origin + "/operator/dashboard?view=evidence", { timeout: 120000 });
  await page.getByRole("table", { name: messages.ActorDashboard.quality, exact: true }).waitFor({ timeout: 120000 });
  assert.ok(await page.getByText("world-bank-wdi", { exact: true }).count());
  await fits(page);
  await page.screenshot({ path: path.join(output, "phase-05-operator-evidence.png"), fullPage: true, animations: "disabled", timeout: 45000 });
  await page.goto(origin + "/operator/dashboard?view=sources", { timeout: 120000 });
  for (const code of ["world-bank-wdi", "eur-lex"]) {
    await page.getByText(data.sources.find(source => source.code === code).name, { exact: true }).waitFor({ timeout: 120000 });
  }
} finally { await browser.close(); }
report("phase-05-evidence", [{ case: "real Operator evidence projection and UI", trade_rows: 90, observed_values: 89,
  documents: 2, chunks: 122, sources_and_runs_visible: true, model_calls: 0 }]);
console.log("PASS real Operator evidence projection and UI; 90 WDI rows, two documents, 122 eligible chunks.");
