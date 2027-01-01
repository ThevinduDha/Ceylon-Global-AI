import { createSign, generateKeyPairSync } from "node:crypto";
import { readFile } from "node:fs/promises";
import { captureLightReportDialog, downloadReportLanguages } from "../report-download";
import { expect, test, type NextFixture, type Page } from "next/experimental/testmode/playwright";

import en from "../../src/i18n/messages/en.json";
import ta from "../../src/i18n/messages/ta.json";
import si from "../../src/i18n/messages/si.json";
import { createTranslator } from "next-intl";
import { localeCookie } from "../../src/i18n/locales";
import { showcaseHref } from "../../src/features/portfolio/portfolio-contract";
import { date, product, productId } from "../fixtures/product-studio";

const t = en.ActorDashboard;
const uuid = "614a1b78-b707-4e2a-b324-e3162c69082d";
const publicId = "49098f28-474d-4686-8544-61cc49779630";
const slug = "artisan-0123456789abcdef";
const buyer = "/buyer/dashboard";
const operator = "/operator/dashboard";
const browserOrigin = `http://localhost:${Number(process.env.CEYLON_READINESS_BROWSER_PORT ?? 3000)}`;
type Role = "artisan" | "buyer" | "operator";
const image = { asset_id: product.images[0].id, width: 480, height: 320, alt_text: "Illustrative craft display" };
const gallery = { kind: "product", target: publicId, slug, name: "Fictional handloom textile",
  business_name: "Fictional Coast Atelier", category: "apparel", image, has_contact: true };
const otherGallery = { ...gallery, target: productId, name: "Fictional batik wrap", category: "accessory",
  image: { ...image, asset_id: product.images[1].id, alt_text: "Illustrative batik study" }, has_contact: false };
const offer = { gallery_id: publicId, asset_id: image.asset_id, slug, revision: 1, price: "1250.00",
  currency: "LKR", availability: "in_stock", minimum_quantity: 2, lead_time_days: 3, materials: ["cotton"],
  length: "30.00", width: "40.00", height: null, dimension_unit: "cm", weight: "100.00", weight_unit: "g", craft_type: "handloom" };
const order = { reference: "98000000-0000-4000-8000-000000000001", snapshot: { name: gallery.name,
  business_name: gallery.business_name, slug, description: "Fictional textile", image }, unit_price: "1250.00",
  quantity: 2, total: "2500.00", currency: "LKR", payment_status: "pending", order_status: "placed",
  sandbox: true, created_at: date, updated_at: date, provider_reference: null };
const market = [{ synthetic: false, observations: 9, complete: 6 }, { synthetic: true, observations: 21, complete: 18 }];
const operations = {
  as_of: date, market, sources: [{ code: "fixture-register", name: "Fictional registry", kind: "trade",
    permission: "verified", eligible: true, last_completed: date }],
  ingestion: [{ source: "fixture-register", kind: "trade", status: "succeeded", synthetic: false, started_at: date,
    accepted: 6, rejected: 3, quarantined: 0 }],
  quality: [{ synthetic: false, outcome: "accepted", count: 6 }],
  knowledge: [{ jurisdiction: "EU", language: "en", documents: 2, chunks: 7 }],
  trade: { rows: 15, available: 14, last_retrieved: date },
  vision: "disabled", consultant: "deterministic", api: "responding",
};
const trade = { kind: "aggregate_trade", observations: [2022, 2023, 2024].map((year) => ({
  indicator_code: "BX.GSR.MRCH.CD", economy_code: "DEU", reporting_year: year, unit: "current_usd",
  observed_value: year === 2023 ? null : "2500000", observation_status: year === 2023 ? "missing" : "observed",
  retrieved_at: date, source_revision: "fixture", attribution: "Fixture for World Bank rendering",
})) };
const owner = { id: uuid, profile: { id: uuid, full_name: "Fictional artisan" }, onboarding_status: "complete",
  business: { id: publicId, name: "Fictional Coast Atelier", business_type: "small_business", district_code: "galle",
    province_code: "southern", business_stage: "selling", primary_craft: "batik", sales_channels: [], objectives: [],
    market_experience: null, onboarding_completed_at: date, created_at: date, updated_at: date, revision: 1 } };

async function controlledServices(page: Page, next: NextFixture, role: Role, marketplace = false, simulation = false) {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const key = { ...publicKey.export({ format: "jwk" }), kid: "fixture", use: "sig", key_ops: ["verify"], alg: "ES256" };
  const now = Math.floor(Date.now() / 1000);
  const issuer = "http://127.0.0.1:54321/auth/v1";
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const jwt = encode({ alg: "ES256", typ: "JWT", kid: key.kid }) + "." + encode({
    iss: issuer, sub: uuid, aud: "authenticated", role: "authenticated",
    session_id: publicId, iat: now, exp: now + 1800, is_anonymous: false, aal: "aal1",
    amr: [{ method: "password", timestamp: now }],
  });
  const token = jwt + "." + createSign("SHA256").update(jwt).sign({ key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url");
  const user = { id: uuid, email_confirmed_at: date, user_metadata: { full_name: `Fictional ${role}` } };
  const session = { access_token: token, refresh_token: "browser-fixture", expires_at: now + 1800, user };
  const state = { saved: false, withdrawn: false, payment: "pending" };
  const currentOrder = () => ({ ...order, payment_mode: simulation ? "simulation" : "provider", payment_status: state.payment,
    order_status: ["failed", "cancelled"].includes(state.payment) ? "cancelled" : "placed" });
  const methods: string[] = [];
  const photo = await readFile("public/images/brand/royal-product-showcase.webp");
  const batik = await readFile("public/images/brand/luxury-batik.webp");
  next.onFetch((request) => {
    const url = new URL(request.url);
    if (url.hostname !== "127.0.0.1") return undefined;
    const path = url.pathname;
    if (url.port === "54321") {
      if (path.endsWith("/jwks.json")) return Response.json({ keys: [key] });
      if (path === "/auth/v1/user" && request.headers.get("authorization") === "Bearer " + token) return Response.json(user);
      if (path === "/auth/v1/logout") return new Response(null, { status: 204 });
    }
    if (url.port !== "8000") return undefined;
    if (path === "/public/portfolios/" + slug) {
      if (state.withdrawn) return new Response(null, { status: 404 });
      const body = JSON.stringify({ slug, title: "Fictional collection", introduction: "Controlled fictional products",
        business_name: gallery.business_name, contact: { email: "public-sales@example.com" },
        cover_image: image, items: [{ name: gallery.name, category: gallery.category, craft_type: "handloom",
          description: "Fictional textile", image }] });
      return new Response(body, { headers: { "Content-Type": "application/json", "Content-Length": String(Buffer.byteLength(body)) } });
    }
    if (path.startsWith("/public/portfolios/") && path.includes("/images/")) {
      const asset = path.endsWith(otherGallery.image.asset_id) ? batik : photo;
      return new Response(new Uint8Array(asset), {
        headers: { "Content-Type": "image/webp", "Content-Length": String(asset.length) },
      });
    }
    if (path === "/marketplace/offers/" + image.asset_id) return Response.json({ offer: marketplace && !state.withdrawn ? offer : null });
    if (request.headers.get("authorization") !== "Bearer " + token) return new Response(null, { status: 401 });
    const audience = path.split("/")[2];
    if (!["buyer", "operator", "artisan"].includes(audience) ? role !== "artisan" : audience !== role) {
      return new Response(null, { status: 403 });
    }
    if (path.endsWith("/workspace")) return Response.json({ access: "granted" });
    if (path === "/me") return Response.json(owner);
    if (path === "/me/products") {
      const item = { id: productId, name: product.name, category: product.category, craft_type: product.craft_type,
        status: "active", revision: product.revision, primary_image: null, created_at: date, updated_at: date };
      return Response.json({ items: [item], next_cursor: null });
    }
    if (path === `/me/products/${productId}`) return Response.json({ ...product, images: [], primary_image: null });
    if (path === "/me/portfolio") return new Response(null, { status: 404 });
    if (path === "/me/artisan/dashboard") return Response.json({
      catalogue: [{ category: "apparel", status: "active", count: 31 }, { category: "accessory", status: "archived", count: 3 }],
      studio: [{ state: "succeeded", created_at: date }],
      readiness: [{ id: "business", status: "scored", score_bp: 8000, coverage_bp: 10000 },
        { id: "documentation", status: "withheld", score_bp: null, coverage_bp: 2000 }], trade,
    });
    if (simulation && path === `/me/buyer/marketplace/orders/${order.reference}/simulation` && request.method === "POST") {
      return request.json().then(({ outcome }) => {
        state.payment = outcome === "success" ? "verified" : outcome;
        return Response.json(currentOrder());
      });
    }
    if (path === "/me/buyer/marketplace/orders" && request.method === "POST") return Response.json({ order: currentOrder(), checkout: null });
    if (path === "/me/buyer/marketplace/orders" || path === "/me/artisan/marketplace/orders") return Response.json({ orders: marketplace ? [currentOrder()] : [], provider_enabled: false, simulation_enabled: simulation });
    if (path === "/me/operator/marketplace") return Response.json({ counts: marketplace ? { pending: 1 } : {}, totals: {}, recent: marketplace ? [order] : [], provider_enabled: false });
    if (path === "/me/operator/dashboard") return Response.json(operations);
    if (path === "/me/buyer/gallery") return Response.json({
      items: state.withdrawn || url.searchParams.get("q") === "unmatched"
        ? [] : [{ ...gallery, saved: state.saved, ...(marketplace ? { offer, craft_type: "handloom" } : {}) }, { ...otherGallery, saved: false }], next_page: null,
    });
    if (path === "/me/buyer/saved") return Response.json({ items: state.saved ? [{
      kind: "product", target: publicId, item: state.withdrawn ? null : { ...gallery, saved: true },
    }] : [], next_page: null });
    if (path === `/me/buyer/saved/product/${publicId}`) {
      methods.push(request.method);
      state.saved = request.method === "PUT";
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 404 });
  });
  await page.context().addCookies([{ url: browserOrigin, name: "sb-127-auth-token",
    value: "base64-" + encode(session), httpOnly: true, sameSite: "Lax" }]);
  return { state, methods };
}

async function fits(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
}

async function capture(page: Page, path: string) {
  await page.evaluate(() => document.fonts.ready);
  const options = { animations: "disabled", caret: "initial", style: "nextjs-portal { visibility: hidden !important; }" } as const;
  await page.screenshot({ ...options, path });
  await page.screenshot({ ...options, path: path.replace(/\.png$/, "-full.png"), fullPage: true });
}

test("Artisan shows owner totals, retained context and keyboard navigation", async ({ page, next }, info) => {
  await controlledServices(page, next, "artisan");
  await page.goto(`/dashboard?productId=${productId}`);
  await expect(page.getByRole("heading", { name: /Fictional artisan/ })).toBeVisible();
  await expect(page.getByText("34", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: t.quickActions }).getByRole("link", { name: t.studio })).toHaveAttribute("href", `/products/${productId}/studio`);
  await expect(page.getByRole("table", { name: t.readinessDimensions })).toContainText("Score withheld");
  await expect(page.getByRole("table", { name: t.categoryDistribution })).toContainText("31");
  await expect(page.locator(".recharts-bar-rectangle").first()).toBeAttached();
  await fits(page);
  await capture(page, info.outputPath("artisan.png"));
  if (page.viewportSize()!.width >= 1024) {
    const toggle = page.getByRole("button", { name: t.collapse });
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: t.expand })).toHaveAttribute("aria-expanded", "false");
    await page.reload();
    await expect(page.getByRole("button", { name: t.expand })).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#workspace-sidebar").getByRole("link", { name: en.Workspace.overview })).toHaveAttribute("aria-current", "page");
  } else {
    const open = page.getByRole("button", { name: en.Navigation.open });
    await open.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog").getByRole("link", { name: en.Workspace.overview })).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
  }
  expect((await page.goto(operator))?.status()).toBe(404);
});

test("Payment simulation confirms three outcomes and reloads My Orders in three languages", async ({ page, next }, info) => {
  const fixture = await controlledServices(page, next, "buyer", true, true);
  for (const [locale, messages, outcome] of [["en", en, "success"], ["si", si, "failed"], ["ta", ta, "cancelled"]] as const) {
    fixture.state.payment = "pending";
    await page.context().addCookies([{ url: browserOrigin, name: localeCookie, value: locale }]);
    await page.goto(`/buyer/checkout?asset=${image.asset_id}`);
    await page.getByRole("button", { name: messages.Marketplace.confirm }).click();
    const choice = outcome === "success" ? messages.Marketplace.simulate_success : outcome === "failed" ? messages.Marketplace.simulate_failed : messages.Marketplace.simulate_cancelled;
    const confirmation = outcome === "success" ? messages.Marketplace.simulation_verified : outcome === "failed" ? messages.Marketplace.simulation_failed : messages.Marketplace.simulation_cancelled;
    await page.getByRole("button", { name: choice }).click();
    await expect(page.getByText(confirmation)).toBeVisible();
    await fits(page);
    await capture(page, info.outputPath("payment-simulation-" + locale + ".png"));
    await page.getByRole("link", { name: messages.Marketplace.myOrders, exact: true }).last().click();
    await expect(page.getByText(order.reference, { exact: true })).toBeVisible();
    await expect(page.getByText(confirmation)).toBeVisible();
    await page.reload();
    await expect(page.getByText(confirmation)).toBeVisible();
    await expect(page.getByRole("button", { name: choice })).toHaveCount(0);
    await fits(page);
  }
});

test("Buyer filters, saves and removes a withdrawn item without a historical preview", async ({ page, next }, info) => {
  const fixture = await controlledServices(page, next, "buyer");
  await page.goto(buyer);
  await expect(page.getByRole("heading", { name: en.Portals.buyer.name })).toBeVisible();
  await expect(page.getByRole("link", { name: t.contact })).toHaveAttribute("href", `/showcase/${slug}#showcase-contact`);
  await expect.poll(() => page.getByRole("img", { name: image.alt_text }).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await fits(page);
  await capture(page, info.outputPath("buyer.png"));
  await page.getByRole("button", { name: `${t.save} · ${gallery.name}` }).click();
  await expect(page.getByRole("button", { name: /^Remove ·/ })).toBeVisible();
  await page.goto(buyer + "?view=saved");
  await expect(page.getByText(gallery.name)).toBeVisible();
  fixture.state.withdrawn = true;
  await page.reload();
  await expect(page.getByText(t.unavailableSaved)).toBeVisible();
  await expect(page.getByText(gallery.name)).toHaveCount(0);
  await expect(page.getByRole("link", { name: t.contact })).toHaveCount(0);
  await page.getByRole("button", { name: t.remove }).click();
  await expect(page.getByText(t.emptySaved)).toBeVisible();
  expect(fixture.methods).toEqual(["PUT", "DELETE"]);
  fixture.state.withdrawn = false;
  await page.goto(buyer + "?view=discover");
  await expect(page.getByText(gallery.name)).toBeVisible();
  await page.getByRole("searchbox", { name: t.search }).fill("unmatched");
  await page.getByRole("button", { name: t.search }).click();
  await expect(page).toHaveURL(/q=unmatched/);
  await expect(page.getByText(t.emptyGallery)).toBeVisible();
  expect((await page.goto(operator))?.status()).toBe(404);
});

test("Operator shows classified evidence, responds to locale and can sign out", async ({ page, next }, info) => {
  await controlledServices(page, next, "operator");
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto(operator);
  await expect(page.getByRole("heading", { name: en.Portals.operator.name })).toBeVisible();
  await expect(page.getByRole("table", { name: t.marketEvidence })).toContainText(t.synthetic);
  await expect(page.locator(".recharts-bar-rectangle").first()).toBeVisible();
  await expect(page.getByText(t.runtimeScope, { exact: true })).toBeVisible();
  await fits(page);
  await capture(page, info.outputPath("operator.png"));
  await page.goto(operator + "?view=evidence");
  await expect(page.getByRole("table", { name: t.quality })).toContainText(t.states.accepted);
  expect((await page.goto(buyer))?.status()).toBe(404);
  for (const locale of ["si", "ta"]) {
    await page.context().addCookies([{ url: "http://localhost:3000", name: localeCookie, value: locale }]);
    await page.goto(operator);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await fits(page);
  }
  await page.context().addCookies([{ url: "http://localhost:3000", name: localeCookie, value: "en" }]);
  await page.goto(operator);
  await page.getByRole("button", { name: en.Workspace.accountMenu }).click();
  await page.getByRole("menuitem", { name: en.Account.logout }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto(operator);
  await expect(page).toHaveURL(/\/login\/operator$/);
});

test("Operator exports fictional aggregate data and sees freshness and integration status", async ({ page, next }, info) => {
  await controlledServices(page, next, "operator");
  await page.context().addCookies([{ url: browserOrigin, name: localeCookie, value: "ta" }]);
  await page.goto(operator);
  await expect(page.getByRole("heading", { name: ta.Enhancements.integration })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Supabase Storage", exact: true })).toBeVisible();
  await fits(page);
  await capture(page, info.outputPath("integration.png"));
  await page.goto(operator + "?view=sources");
  await expect(page.getByText(ta.Enhancements.freshness, { exact: false }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(ta.Enhancements.ingestionStart, { exact: false }).filter({ visible: true })).toContainText("UTC");
  await capture(page, info.outputPath("freshness.png"));
  await page.goto(operator + "?view=evidence");
  await downloadReportLanguages(page, info, "data-quality", "ta");
  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: ta.Enhancements.csv }).click();
  await (await csv).saveAs(info.outputPath("data-quality.csv"));
  await expect(await readFile(info.outputPath("data-quality.csv"), "utf8")).toContain('"validation","observed","accepted","6"');
  await fits(page);
  await capture(page, info.outputPath("quality.png"));
  await page.getByRole("button", { name: new RegExp(ta.Appearance.label) }).click();
  await page.getByRole("menuitemradio", { name: ta.Appearance.light, exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await fits(page);
  await capture(page, info.outputPath("quality-desktop.png"));
  await captureLightReportDialog(page, info, "data-quality", "ta");
});

test("Buyer shares the published item and prepares an editable public enquiry", async ({ page, next }, info) => {
  const fixture = await controlledServices(page, next, "buyer");
  await page.goto(buyer);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: async (data: ShareData) => {
      sessionStorage.setItem("fixture-share", data.url ?? "");
    } });
  });
  await page.getByRole("button", { name: en.Enhancements.shareProduct }).first().click();
  const exact = browserOrigin + showcaseHref(slug, image.asset_id);
  expect(await page.evaluate(() => sessionStorage.getItem("fixture-share"))).toBe(exact);
  await expect(page.getByText(en.Enhancements.shared)).toBeVisible();
  const denied = await page.evaluate(async () => (await fetch("/api/reports", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "data-quality", locale: "en", title: "Fixture", subtitle: "Fixture", metrics: [], sections: [], notes: [] }),
  })).status);
  expect(denied).toBe(403);
  await page.getByRole("link", { name: t.showcase }).first().click();
  const enquiry = page.getByRole("link", { name: en.Enhancements.enquire });
  await expect(enquiry).toBeVisible();
  const href = await enquiry.getAttribute("href");
  expect(href).toContain("mailto:public-sales@example.com?");
  const params = new URLSearchParams(href!.split("?")[1]);
  expect(params.get("subject")).toContain(gallery.name);
  expect(params.get("body")).toContain(exact);
  await fits(page);
  await capture(page, info.outputPath("enquiry.png"));
  fixture.state.withdrawn = true;
  expect((await page.reload())?.status()).toBe(404);
  await expect(page.getByRole("link", { name: en.Enhancements.enquire })).toHaveCount(0);
});

test("Sandbox marketplace purchase and multilingual confirmation from fictional records", async ({ page, next }, info) => {
  test.setTimeout(120000);
  await controlledServices(page, next, "buyer", true);
  await page.goto(buyer + "?view=discover");
  await expect(page.getByText("LKR 1250.00")).toBeVisible();
  await expect(page.getByRole("link", { name: en.Marketplace.enquire })).toBeVisible();
  await fits(page);
  await capture(page, info.outputPath("marketplace-gallery.png"));
  await page.getByRole("link", { name: en.Marketplace.details }).first().click();
  await expect(page.getByText("LKR 1250.00")).toBeVisible();
  await fits(page);
  await capture(page, info.outputPath("marketplace-details.png"));
  await page.getByRole("link", { name: en.Marketplace.buy }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.Marketplace.checkout);
  await page.getByRole("spinbutton", { name: en.Marketplace.quantity }).fill("1");
  await expect(page.getByRole("button", { name: en.Marketplace.confirm })).toBeDisabled();
  await page.getByRole("spinbutton", { name: en.Marketplace.quantity }).fill("2");
  await expect(page.getByText("LKR 2500.00").first()).toBeVisible();
  await fits(page);
  await capture(page, info.outputPath("marketplace-checkout.png"));
  await page.getByRole("button", { name: en.Marketplace.confirm }).click();
  await expect(page.getByText(en.Marketplace.orderCreated)).toBeVisible();
  await expect(page.getByText(en.Marketplace.providerDisabled)).toBeVisible();
  await page.goto(buyer + "?view=orders");
  await page.getByText(en.Marketplace.details, { exact: true }).click();
  await fits(page);
  await capture(page, info.outputPath("marketplace-buyer-orders.png"));
  for (const [locale, language] of [["en", "English"], ["si", "සිංහල"], ["ta", "தமிழ்"]]) {
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: en.Marketplace.download + " · " + language }).click();
    const download = await pending;
    await download.saveAs(info.outputPath("order-confirmation-" + locale + ".pdf"));
    expect((await readFile(info.outputPath("order-confirmation-" + locale + ".pdf"))).subarray(0, 4).toString()).toBe("%PDF");
  }
});
test("Sandbox received orders and read-only monitoring use fictional records", async ({ page, next }, info) => {
  await controlledServices(page, next, "artisan", true);
  await page.goto("/orders");
  await expect(page.getByText(order.snapshot.name)).toBeVisible();
  await expect(page.getByRole("button", { name: en.Marketplace.start })).toHaveCount(0);
  await fits(page);
  await capture(page, info.outputPath("marketplace-artisan-orders.png"));
});
test("Sandbox operator marketplace monitoring uses fictional records", async ({ page, next }, info) => {
  await controlledServices(page, next, "operator", true);
  await page.goto(operator);
  await expect(page.getByRole("heading", { name: en.Marketplace.monitor })).toBeVisible();
  await expect(page.getByText(order.snapshot.name)).toBeVisible();
  await expect(page.getByRole("button", { name: en.Marketplace.start })).toHaveCount(0);
  await fits(page);
  await capture(page, info.outputPath("marketplace-operator-orders.png"));
});

test("Marketplace gallery controls, languages and light theme remain responsive", async ({ page, next }, info) => {
  await controlledServices(page, next, "buyer", true);
  await page.goto(buyer + "?view=discover");
  await page.getByRole("combobox", { name: en.Marketplace.craft, exact: true }).selectOption("handloom");
  await page.getByRole("combobox", { name: en.Marketplace.currency, exact: true }).selectOption("LKR");
  await page.getByLabel(en.Marketplace.minPrice).fill("1000");
  await page.getByLabel(en.Marketplace.maxPrice).fill("1500");
  await page.getByRole("combobox", { name: en.Marketplace.sort, exact: true }).selectOption("price_desc");
  await page.getByRole("button", { name: t.search }).click();
  await expect(page).toHaveURL(/currency=LKR/);
  await expect(page).toHaveURL(/sort=price_desc/);
  await expect(page.getByText("LKR 1250.00")).toBeVisible();
  await page.getByRole("button", { name: new RegExp(en.Appearance.label) }).click();
  await page.getByRole("menuitemradio", { name: en.Appearance.light, exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await fits(page);
  await capture(page, info.outputPath("marketplace-light-en.png"));
  for (const locale of ["si", "ta"]) {
    await page.context().addCookies([{ url: browserOrigin, name: localeCookie, value: locale }]);
    await page.goto(buyer + "?view=orders");
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.getByText("LKR 2500.00")).toBeVisible();
    await fits(page);
    await capture(page, info.outputPath("marketplace-light-" + locale + ".png"));
  }
});

test("Buyer separators and lead times remain correct in every language and theme", async ({ page, next }, info) => {
  await controlledServices(page, next, "buyer", true);
  for (const [locale, messages] of [["en", en], ["si", si], ["ta", ta]] as const) {
    const translate = createTranslator({ locale, messages, namespace: "Marketplace" });
    await page.context().addCookies([{ url: browserOrigin, name: localeCookie, value: locale }]);
    for (const theme of ["light", "dark"] as const) {
      await page.goto(buyer + "?view=discover");
      await page.getByRole("button", { name: new RegExp(messages.Appearance.label) }).click();
      await page.getByRole("menuitemradio", { name: messages.Appearance[theme], exact: true }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.getByText(`${messages.Marketplace.in_stock} · ${messages.Marketplace.minimum} 2`, { exact: true })).toBeVisible();
      await expect(page.getByText(translate("leadTimeSummary", { count: 3 }), { exact: true })).toBeVisible();
      await expect(page.locator("main")).not.toContainText(" ? ");
      await fits(page);
      await capture(page, info.outputPath(`separators-${locale}-${theme}.png`));
      await page.goto(showcaseHref(slug, image.asset_id));
      await expect(page.getByText(translate("leadTimeSummary", { count: 3 }), { exact: true })).toBeVisible();
      await expect(page.locator("main")).not.toContainText(" ? ");
      await fits(page);
    }
  }
});
