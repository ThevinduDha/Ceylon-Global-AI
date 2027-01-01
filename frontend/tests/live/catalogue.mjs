import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import path from "node:path";
import { api, backend, fits, guard, loadFixtures, messages, newAccount, origin, output,
  report, saveFixtures, signup, token } from "./local-demo.mjs";

const config = guard();
const fixtures = loadFixtures();
const checks = [];
let stage = "startup";
const browser = await chromium.launch({ headless: true });

async function onboard(page, account, crafts, other = null) {
  const t = messages.Onboarding;
  await page.getByLabel(t.fields.name, { exact: true }).fill(account.business);
  await page.getByLabel(t.fields.business_type, { exact: true }).selectOption("small_business");
  await page.getByLabel(t.fields.district_code, { exact: true }).selectOption("galle");
  await page.getByLabel(t.fields.business_stage, { exact: true }).selectOption("selling");
  await page.locator("#primary-crafts-toggle").click();
  assert.equal(await page.getByRole("checkbox").count(), 14);
  for (const craft of crafts) await page.getByRole("checkbox", { name: t.options[craft], exact: true }).check();
  if (other) await page.getByLabel(t.otherCraftDetail, { exact: true }).fill(other);
  await fits(page);
  await page.locator("#primary-crafts-toggle").click();
  await page.getByRole("button", { name: t.continue, exact: true }).click();
  const pending = page.waitForResponse(response => response.url() === origin + "/onboarding/complete" && response.request().method() === "POST", { timeout: 120000 });
  await page.getByRole("button", { name: t.submit, exact: true }).click();
  const status = (await pending).status();
  assert.ok(status === 200 || status === 201, `Onboarding must persist the selected crafts (HTTP ${status}).`);
  await page.waitForURL(origin + "/dashboard", { timeout: 120000 });
}

async function product(page, owner, label, category, fields, expected) {
  stage = "create " + label;
  await page.goto(origin + "/products/new", { timeout: 120000 });
  if (category) await page.locator('select[name="category"]').selectOption(category);
  else assert.equal(await page.locator('select[name="category"]').count(), 0);
  assert.equal(await page.locator('select[name="craft_type"]').count(), 0);
  await page.locator('[name="name"]').fill("Fictional " + label);
  for (const [key, value] of Object.entries(fields)) {
    if (key === "materials") {
      for (const material of value) await page.getByRole("checkbox", { name: messages.Products.materials[material], exact: true }).check();
    } else if (["production_technique", "dimension_unit", "weight_unit", "volume_unit", "currency", "availability", "selling_unit"].includes(key)) {
      await page.locator('select[name="' + key + '"]').selectOption(value);
    } else await page.locator('[name="' + key + '"]').fill(value);
  }
  if (category === "tea" || category === "herbal_ayurvedic") {
    assert.equal(await page.locator('[name="length"]').count(), 0);
    assert.equal(await page.locator('[name="colours"]').count(), 0);
  }
  if (category === "tea") assert.equal(await page.locator('[name="volume"]').count(), 0);
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await fits(page);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(output, label + ".png"), fullPage: true });
  const pending = page.waitForResponse(response => response.url() === origin + "/api/products" && response.request().method() === "POST", { timeout: 120000 });
  await page.getByRole("button", { name: messages.ProductEditor.saveDraft, exact: true }).click();
  const response = await pending;
  assert.equal(response.status(), 201, "Product must be saved, not only rendered.");
  await page.waitForURL(/\/products\/[0-9a-f-]+\/edit/, { timeout: 120000 });
  const id = new URL(page.url()).pathname.split("/")[2];
  const read = await backend(owner.bearer, "/me/products/" + id);
  assert.equal(read.status, 200);
  const saved = await read.json();
  for (const [key, value] of Object.entries(expected)) assert.deepEqual(saved[key], value, label + " persisted " + key);
  fixtures.products[label] = { id, owner: owner.subject };
  saveFixtures(fixtures);
  checks.push({ case: label, persisted: true, viewports: [375, 768, 1440] });
  console.log("PASS " + label + ": real save/read, inferred craft, contextual fields and responsive layout.");
  return id;
}

try {
  assert.equal((await fetch(api + "/health")).status, 200);
  const single = newAccount("single");
  const singleContext = await browser.newContext();
  const singlePage = await singleContext.newPage();
  stage = "single-craft signup";
  await signup(singlePage, single);
  fixtures.accounts.single = single; saveFixtures(fixtures);
  stage = "single-craft onboarding";
  await onboard(singlePage, single, ["batik"]);
  const singleOwner = await token(single, config.publishable);
  const singleAccount = await (await backend(singleOwner.bearer, "/me")).json();
  assert.deepEqual(singleAccount.business.primary_crafts, ["batik"]);
  checks.push({ case: "single-craft onboarding", persisted: true });
  const singleProduct = await product(singlePage, singleOwner, "batik", null, {
    materials: ["cotton"], production_technique: "wax_resist", length: "100", width: "90", dimension_unit: "cm",
    weight: "100", weight_unit: "g", selling_unit: "piece", selling_price: "1500", currency: "LKR",
    minimum_order_quantity: "1", availability: "in_stock", lead_time_days: "3",
  }, { category: "textile_fabric", craft_type: "batik", materials: ["cotton"], selling_unit: "piece", length: "100.00" });

  stage = "multi-craft signup";
  const multi = newAccount("multi");
  const multiContext = await browser.newContext();
  const multiPage = await multiContext.newPage();
  await signup(multiPage, multi);
  fixtures.accounts.multi = multi; saveFixtures(fixtures);
  stage = "multi-craft onboarding";
  const selected = ["wood_carving", "tea", "herbal_ayurvedic", "other_craft"];
  await onboard(multiPage, multi, selected, "Fictional handmade paper");
  const multiOwner = await token(multi, config.publishable);
  const multiAccount = await (await backend(multiOwner.bearer, "/me")).json();
  assert.deepEqual(multiAccount.business.primary_crafts, [...selected].sort());
  assert.equal(multiAccount.business.other_craft_detail, "Fictional handmade paper");
  await multiPage.goto(origin + "/products/new", { timeout: 120000 });
  const choices = await multiPage.locator('select[name="category"] option').evaluateAll(options => options.map(option => option.value));
  assert.deepEqual(new Set(choices), new Set(["", "woodcraft", "tea", "herbal_ayurvedic", "other_handmade"]));
  checks.push({ case: "multiple crafts and Other", persisted: true, category_choices_scoped: true });
  await product(multiPage, multiOwner, "tea", "tea", {
    materials: ["tea_leaf"], production_technique: "tea_processing", weight: "250", weight_unit: "g",
    selling_unit: "pack", selling_price: "900", currency: "LKR", minimum_order_quantity: "2", availability: "in_stock",
  }, { category: "tea", craft_type: "tea_processing", materials: ["tea_leaf"], weight: "250.00", selling_unit: "pack", length: null, volume: null });
  await product(multiPage, multiOwner, "herbal", "herbal_ayurvedic", {
    materials: ["herb", "oil"], production_technique: "herbal_preparation", volume: "100", volume_unit: "ml",
    selling_unit: "bottle", selling_price: "750", currency: "LKR", availability: "made_to_order", lead_time_days: "5",
  }, { category: "herbal_ayurvedic", craft_type: "herbal_preparation", materials: ["herb", "oil"], volume: "100.00", volume_unit: "ml", selling_unit: "bottle" });
  await product(multiPage, multiOwner, "wood", "woodcraft", {
    materials: ["wood"], production_technique: "wood_carving", length: "12", width: "5", height: "4", dimension_unit: "cm",
    weight: "500", weight_unit: "g", selling_unit: "piece", selling_price: "2000", currency: "LKR", availability: "in_stock",
  }, { category: "woodcraft", craft_type: "wood_carving", materials: ["wood"], height: "4.00", selling_unit: "piece" });
  assert.equal((await backend(multiOwner.bearer, "/me/products/" + singleProduct)).status, 404);
  checks.push({ case: "cross-owner product read", status: 404 });
  fixtures.phase2Complete = true; saveFixtures(fixtures);
  report("phase-02-catalogue", checks);
  console.log("PASS live catalogue workflow; synthetic records retained only in the isolated demo.");
} catch (error) {
  report("phase-02-catalogue-failed", [...checks, { stage, failure: error.message.split("\n")[0] }]);
  console.error("Live catalogue check failed at " + stage + ": " + error.message.split("\n")[0]);
  process.exitCode = 1;
} finally {
  await browser.close();
}
