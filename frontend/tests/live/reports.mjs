import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fits, guard, loadFixtures, login, messages, newAccount, origin, output,
  provisionOperator, report, saveFixtures } from "./local-demo.mjs";

const config = guard();
const fixtures = loadFixtures();
assert.ok(fixtures.phase2Complete && fixtures.products.batik, "Run the live catalogue acceptance first.");
const checks = [];
const release = process.argv.includes("--release");
const reportName = release ? "phase-08-reports" : "phase-02-reports";
const directory = path.join(output, release ? "release-reports" : "reports");
mkdirSync(directory, { recursive: true });
let stage = "startup";
const browser = await chromium.launch({ headless: true });

async function downloads(page, kind) {
  for (const [language, label] of [["en", "English"], ["si", "Sinhala"], ["ta", "Tamil"]]) {
    stage = kind + " " + language;
    await page.getByRole("button", { name: messages.Enhancements.download, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: new RegExp("^" + label) }).check();
    const pending = page.waitForEvent("download", { timeout: 120000 }).catch(() => null);
    const response = page.waitForResponse(value => value.url() === origin + "/api/reports" && value.request().method() === "POST", { timeout: 120000 });
    await dialog.getByRole("button", { name: messages.Enhancements.downloadPdf, exact: true }).click();
    const status = (await response).status();
    assert.equal(status, 200, `Authenticated ${kind} ${language} report must succeed (HTTP ${status}).`);
    const download = await pending;
    assert.ok(download, "Successful report must be downloaded by the browser.");
    const file = path.join(directory, kind + "-" + language + ".pdf");
    await download.saveAs(file);
    const bytes = readFileSync(file);
    assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
    assert.ok(bytes.length > 15000);
    checks.push({ kind, language, valid_pdf: true, bytes: bytes.length });
    console.log("PASS real authenticated " + kind + " PDF in " + language + ".");
  }
}

try {
  const artisanContext = await browser.newContext();
  const artisan = await artisanContext.newPage();
  stage = "Artisan password login";
  await login(artisan, fixtures.accounts.single);
  await artisan.goto(origin + "/products/" + fixtures.products.batik.id + "/export-readiness", { timeout: 120000 });
  stage = "real readiness assessment";
  const assess = artisan.getByRole("button", { name: messages.ExportReadiness.assess, exact: true });
  await assess.waitFor({ state: "visible", timeout: 120000 });
  await assess.click({ timeout: 120000 });
  await artisan.getByRole("button", { name: messages.Enhancements.download, exact: true }).waitFor({ state: "visible", timeout: 120000 });
  await fits(artisan);
  await downloads(artisan, "readiness");

  stage = "trusted local Operator fixture";
  if (!fixtures.accounts.operator) {
    fixtures.accounts.operator = newAccount("operator", "operator");
    await provisionOperator(fixtures.accounts.operator, config);
    saveFixtures(fixtures);
  }
  const operatorContext = await browser.newContext();
  const operator = await operatorContext.newPage();
  await login(operator, fixtures.accounts.operator);
  await operator.goto(origin + "/operator/dashboard?view=evidence", { timeout: 120000 });
  await downloads(operator, "data-quality");
  stage = "existing CSV export";
  const csv = operator.waitForEvent("download", { timeout: 30000 });
  await operator.getByRole("button", { name: messages.Enhancements.csv, exact: true }).click();
  const csvDownload = await csv;
  const csvFile = path.join(directory, "data-quality.csv");
  await csvDownload.saveAs(csvFile);
  assert.ok(readFileSync(csvFile).length > 0);
  checks.push({ kind: "data-quality-csv", downloaded: true });
  fixtures.phase2ReportsComplete = true; saveFixtures(fixtures);
  report(reportName, checks);
} catch (error) {
  report(reportName + "-failed", [...checks, { stage, failure: error.message.split("\n")[0] }]);
  console.error("Live report check failed at " + stage + ": " + error.message.split("\n")[0]);
  process.exitCode = 1;
} finally { await browser.close(); }
