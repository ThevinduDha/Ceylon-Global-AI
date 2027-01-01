import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { api, backend, fits, guard, loadFixtures, login, messages, newAccount, origin, output,
  report, root, saveFixtures, signup, token } from "./local-demo.mjs";

const config = guard();
const localEnv = readFileSync(path.join(root, "backend/.env"), "utf8");
assert.ok(/^CEYLON_PAYMENT_SIMULATION_ENABLED=true\s*$/m.test(localEnv), "Local simulation must be enabled.");
assert.ok(!/^CEYLON_PAYHERE_SANDBOX_ENABLED=true\s*$/m.test(localEnv), "Provider payments must be disabled.");
const fixtures = loadFixtures();
assert.ok(fixtures.phase2ReportsComplete && fixtures.products.tea && fixtures.products.herbal);
const checks = [];
const directory = path.join(output, "marketplace");
mkdirSync(directory, { recursive: true });
const browser = await chromium.launch({ headless: true });
let stage = "startup";

async function json(bearer, route, method = "GET", body, expected = 200) {
  const response = await backend(bearer, route, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  assert.equal(response.status, expected, `${method} ${route.split("?")[0]} must return ${expected} (received ${response.status}).`);
  return response.json();
}

try {
  stage = "publish fictional catalogue through owner APIs";
  const owner = await token(fixtures.accounts.multi, config.publishable);
  const photoContext = await browser.newContext({ viewport: { width: 400, height: 400 } });
  const photoPage = await photoContext.newPage();
  await photoPage.setContent('<body style="margin:0;background:#eee;display:grid;place-items:center;height:100vh;font:24px sans-serif;text-align:center">FICTIONAL<br>VERIFICATION<br>NO REAL PRODUCT</body>');
  const pixels = await photoPage.screenshot();
  await photoContext.close();
  const selected = [];
  for (const label of ["tea", "herbal"]) {
    let product = await json(owner.bearer, "/me/products/" + fixtures.products[label].id);
    if (!product.primary_image) {
      const form = new FormData();
      form.set("expected_revision", String(product.revision));
      form.set("alt_text", "Fictional verification image; no real product pictured");
      form.set("file", new Blob([pixels], { type: "image/png" }), "fictional.png");
      const uploaded = await fetch(api + "/me/products/" + product.id + "/images", { method: "POST",
        headers: { Authorization: "Bearer " + owner.bearer, "Idempotency-Key": randomUUID() }, body: form, signal: AbortSignal.timeout(30000) });
      assert.equal(uploaded.status, 201, `Synthetic local photo upload must succeed (HTTP ${uploaded.status}).`);
      product = (await uploaded.json()).product;
    }
    if (product.status !== "active") product = (await json(owner.bearer, "/me/products/" + product.id + "/status", "PUT",
      { status: "active", expected_revision: product.revision })).product;
    fixtures.products[label] = product;
    selected.push({ product_id: product.id, image_id: product.primary_image.id });
  }
  let portfolioResponse = await backend(owner.bearer, "/me/portfolio", { method: "POST" });
  assert.ok([200, 201].includes(portfolioResponse.status));
  let portfolio = await portfolioResponse.json();
  portfolio = await json(owner.bearer, "/me/portfolio", "PUT", { expected_revision: portfolio.revision,
    portfolio: { title: "Fictional Developer B verification collection", introduction: "Synthetic local demonstration. No actual products or transactions.",
      cover_image_id: selected[0].image_id, items: selected } });
  const preview = await json(owner.bearer, "/me/portfolio/preview");
  assert.deepEqual(preview.issues, []);
  portfolio = await json(owner.bearer, "/me/portfolio/publish", "POST", { expected_revision: portfolio.revision, approval_token: preview.approval_token });
  portfolio = await json(owner.bearer, "/me/portfolio/discovery", "POST", { expected_revision: portfolio.revision, discoverable: true });
  const publicPage = await fetch(api + "/public/portfolios/" + portfolio.publication.slug);
  assert.equal(publicPage.status, 200);
  const edition = await publicPage.json();
  const offers = {};
  for (const label of ["tea", "herbal"]) {
    const product = fixtures.products[label];
    await json(owner.bearer, "/me/artisan/marketplace/offers/" + product.id, "PUT",
      { revision: product.revision, enabled: true, available_quantity: label === "tea" ? 10 : null });
    const item = edition.items.find(value => value.name === product.name);
    assert.ok(item);
    const response = await fetch(api + "/marketplace/offers/" + item.image.asset_id);
    assert.equal(response.status, 200);
    offers[label] = (await response.json()).offer;
    assert.equal(offers[label].selling_unit, label === "tea" ? "pack" : "bottle");
  }
  saveFixtures(fixtures);
  checks.push({ case: "real upload, publication, discovery and explicit offer approval", passed: true });

  stage = "Buyer automatic sign-in and checkout";
  const buyerContext = await browser.newContext();
  const buyerPage = await buyerContext.newPage();
  if (!fixtures.accounts.buyer) {
    const buyer = newAccount("buyer", "buyer");
    await signup(buyerPage, buyer); fixtures.accounts.buyer = buyer; saveFixtures(fixtures);
  } else await login(buyerPage, fixtures.accounts.buyer);
  const buyer = await token(fixtures.accounts.buyer, config.publishable);
  const otherContext = await browser.newContext();
  const otherPage = await otherContext.newPage();
  if (!fixtures.accounts.otherBuyer) {
    const other = newAccount("other-buyer", "buyer");
    await signup(otherPage, other); fixtures.accounts.otherBuyer = other; saveFixtures(fixtures);
  }
  const other = await token(fixtures.accounts.otherBuyer, config.publishable);
  await otherContext.close();
  const baseline = await json(buyer.bearer, "/me/buyer/marketplace/orders");
  assert.equal(baseline.simulation_enabled, true); assert.equal(baseline.provider_enabled, false);
  const orders = [];
  for (const [label, outcome] of [["tea", "success"], ["tea", "failed"], ["tea", "cancelled"], ["herbal", "success"]]) {
    stage = "real checkout " + label + " " + outcome;
    await buyerPage.goto(origin + "/buyer/checkout?asset=" + offers[label].asset_id, { timeout: 120000 });
    await buyerPage.getByLabel(messages.Marketplace.quantity, { exact: true }).fill(label === "tea" ? "2" : "1");
    for (const width of [375, 768, 1440]) { await buyerPage.setViewportSize({ width, height: 1000 }); await fits(buyerPage); }
    const created = buyerPage.waitForResponse(r => r.url() === origin + "/api/marketplace?action=buy", { timeout: 120000 });
    await buyerPage.getByRole("button", { name: messages.Marketplace.confirm, exact: true }).click();
    const response = await created; assert.equal(response.status(), 200);
    const purchase = response.request().postDataJSON();
    const initial = (await response.json()).order;
    assert.equal(initial.payment_mode, "simulation"); assert.equal(initial.payment_status, "pending");
    assert.equal(initial.total, label === "tea" ? "1800.00" : "750.00");
    assert.equal(initial.snapshot.selling_unit, label === "tea" ? "pack" : "bottle");
    if (label === "herbal") { assert.equal(initial.snapshot.volume, "100.00"); assert.equal(initial.snapshot.volume_unit, "ml"); }
    const repeated = await json(buyer.bearer, "/me/buyer/marketplace/orders", "POST", purchase);
    assert.equal(repeated.order.reference, initial.reference);
    if (label === "tea") assert.equal((await json(owner.bearer, "/me/artisan/marketplace/offers/" + fixtures.products.tea.id)).available_quantity, outcome === "success" ? 8 : 6);
    const completed = buyerPage.waitForResponse(r => r.url().includes("action=simulate&id=" + initial.reference), { timeout: 120000 });
    await buyerPage.getByRole("button", { name: messages.Marketplace["simulate_" + outcome], exact: true }).click();
    const paid = await completed; assert.equal(paid.status(), 200);
    const order = await paid.json();
    assert.equal(order.payment_status, outcome === "success" ? "verified" : outcome);
    assert.equal(order.provider_reference, null);
    assert.deepEqual(await json(buyer.bearer, "/me/buyer/marketplace/orders/" + order.reference + "/simulation", "POST", { outcome }), order);
    assert.equal((await backend(other.bearer, "/me/buyer/marketplace/orders/" + order.reference + "/simulation", { method: "POST", body: JSON.stringify({ outcome }) })).status, 409);
    assert.equal((await backend(buyer.bearer, "/me/buyer/marketplace/orders/" + order.reference + "/simulation", { method: "POST", body: JSON.stringify({ outcome: outcome === "success" ? "cancelled" : "success" }) })).status, 409);
    assert.equal((await json(owner.bearer, "/me/artisan/marketplace/offers/" + fixtures.products.tea.id)).available_quantity, 8);
    orders.push(order); checks.push({ case: label + " " + outcome, retries_stable: true, cross_buyer_denied: true, stock_correct: true, unit_snapshotted: true });
    console.log("PASS real " + label + " " + outcome + "; stable retries, ownership and stock.");
    await buyerPage.screenshot({ path: path.join(directory, label + "-" + outcome + ".png"), fullPage: true });
  }
  stage = "three-actor order consistency and fulfilment";
  const artisanOrders = await json(owner.bearer, "/me/artisan/marketplace/orders");
  const buyerOrders = await json(buyer.bearer, "/me/buyer/marketplace/orders");
  const operator = await token(fixtures.accounts.operator, config.publishable);
  const monitor = await json(operator.bearer, "/me/operator/marketplace");
  for (const order of orders) for (const records of [artisanOrders.orders, buyerOrders.orders, monitor.recent]) {
    const saved = records.find(value => value.reference === order.reference); assert.ok(saved);
    assert.equal(saved.total, order.total); assert.equal(saved.payment_status, order.payment_status);
  }
  const success = orders[0];
  assert.equal((await backend(owner.bearer, "/me/artisan/marketplace/orders/" + success.reference, { method: "PATCH", body: JSON.stringify({ status: "fulfilled" }) })).status, 409);
  for (const status of ["processing", "fulfilled"]) await json(owner.bearer, "/me/artisan/marketplace/orders/" + success.reference, "PATCH", { status });
  assert.equal((await backend(owner.bearer, "/me/artisan/marketplace/orders/" + orders[1].reference, { method: "PATCH", body: JSON.stringify({ status: "processing" }) })).status, 409);
  assert.equal((await json(other.bearer, "/me/buyer/marketplace/orders")).orders.some(value => orders.some(order => order.reference === value.reference)), false);
  checks.push({ case: "three actor consistency, sequential fulfilment, failed-order and cross-buyer isolation", passed: true });
  await buyerPage.goto(origin + "/buyer/dashboard?view=orders", { timeout: 120000 });
  for (const order of orders) await buyerPage.getByText(order.reference, { exact: true }).waitFor({ timeout: 120000 });
  stage = "real Buyer order confirmation PDFs";
  const article = buyerPage.locator("article").filter({ hasText: success.reference });
  await article.locator("summary").click();
  for (const [locale, language] of [["en", "English"], ["si", "සිංහල"], ["ta", "தமிழ்"]]) {
    const pending = buyerPage.waitForEvent("download", { timeout: 120000 });
    await article.getByRole("button", { name: messages.Marketplace.download + " · " + language, exact: true }).click();
    const download = await pending; const file = path.join(directory, "order-confirmation-" + locale + ".pdf");
    await download.saveAs(file); assert.equal(readFileSync(file).subarray(0, 5).toString(), "%PDF-");
    checks.push({ case: "owned Buyer PDF " + locale, downloaded: true });
    console.log("PASS real owned Buyer confirmation PDF in " + locale + ".");
  }
  for (const [account, url] of [[fixtures.accounts.multi, "/orders"], [fixtures.accounts.operator, "/operator/dashboard"]]) {
    const context = await browser.newContext(); const page = await context.newPage(); await login(page, account);
    await page.goto(origin + url, { timeout: 120000 });
    for (const order of orders) await page.getByText(order.reference, { exact: true }).waitFor({ timeout: 120000 });
    for (const width of [375, 768, 1440]) { await page.setViewportSize({ width, height: 1000 }); await fits(page); }
    await context.close();
  }
  fixtures.phase3Complete = true; fixtures.orders = orders; saveFixtures(fixtures);
  report("phase-03-marketplace", checks);
  console.log("PASS real local simulation, three-actor orders and multilingual confirmation PDFs; no provider payment.");
} catch (error) {
  report("phase-03-marketplace-failed", [...checks, { stage, failure: error.message.split("\n")[0] }]);
  console.error("Live marketplace check failed at " + stage + ": " + error.message.split("\n")[0]); process.exitCode = 1;
} finally { await browser.close(); }
