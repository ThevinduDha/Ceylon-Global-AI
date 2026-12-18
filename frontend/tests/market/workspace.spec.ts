import { createSign, generateKeyPairSync } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test, type NextFixture, type Page } from "next/experimental/testmode/playwright";

import en from "../../src/i18n/messages/en.json";
import si from "../../src/i18n/messages/si.json";
import ta from "../../src/i18n/messages/ta.json";
import { operations, type Input, type Operation, type Scope } from "../../src/features/market-intelligence/contract";
import type { ConsultantQuery } from "../../src/features/export-consultant/contract";
import type { AssessmentInput } from "../../src/features/export-readiness/contract";
import { productChangeSchema, productInputSchema, replacementSchema, statusChangeSchema } from "../../src/features/products/product-edit-contract";
import type { ProductDetail } from "../../src/features/products/product-contract";
import { consultation } from "../fixtures/export-consultant";
import { assessment, availability as readinessAvailability } from "../fixtures/export-readiness";
import { availability, gaps, matches, pricing } from "../fixtures/market-intelligence";
import { analysis, analysisId, date, missing, product, productId } from "../fixtures/product-studio";
import { captureFinalPolish } from "../final-polish-capture";
import { captureLightReportDialog, downloadReportLanguages } from "../report-download";

const productPath = "/products/" + productId;
const marketPath = productPath + "/market-intelligence";
const t = en.MarketIntelligence;
const secondId = "49098f28-474d-4686-8544-61cc49779630";
const owner = "614a1b78-b707-4e2a-b324-e3162c69082d";
const businessId = "48ece65b-59d4-4baf-8e5e-3e69fbd01c87";
const alternate = { ...product, id: secondId, name: "Fictional woven bag", revision: 1, images: [], primary_image: null };
const fixtureProduct = { ...product, production_technique: "wax_resist", images: [], primary_image: null };
const responses = { availability, matches, pricing, gaps };
const browserOrigin = `http://localhost:${Number(process.env.CEYLON_MARKET_BROWSER_PORT ?? 3000)}`;

test("downloads the current fictional pricing result as a PDF", async ({ page, next }, info) => {
  await controlledServices(page, next, true);
  if (browserOrigin !== "http://localhost:3000") {
    await page.route("**/api/products/*/market-intelligence/pricing", async route => {
      const input = operations.pricing.request.parse(route.request().postDataJSON());
      const result = pricing(input);
      if (!input.costs) {
        await route.fulfill({ json: result });
        return;
      }
      await route.fulfill({ json: { ...result, cost_guidance: { ...result.cost_guidance, status: "ok",
        currency: "LKR", offer_basis: "each", cost_total: "100.00", break_even_price: "100.00", target_price: "125.00",
        target_kind: "markup_on_cost", target_rate: "0.25", percentage_fee_rate: "0", production_basis: "explicit_owner_value" } } });
    });
  }
  await page.goto(marketPath + "?destination=GBR");
  await page.getByRole("button", { name: t.exploreDemo }).click();
  await page.getByRole("tab", { name: t.tabs.pricing }).click();
  await page.getByRole("button", { name: t.checkPrices }).click();
  await expect(page.getByText(t.fiveNumbers)).toBeVisible();
  await page.getByRole("combobox", { name: t.codes.production, exact: true }).selectOption("known");
  await page.getByRole("textbox", { name: t.amountFor.replace("{name}", t.codes.production) }).fill("70.00");
  for (const [component, amount] of [["packaging", "10.00"], ["seller_shipping", "20.00"]] as const) {
    await page.getByRole("combobox", { name: t.codes[component], exact: true }).selectOption("known");
    await page.getByRole("textbox", { name: t.amountFor.replace("{name}", t.codes[component]) }).fill(amount);
  }
  for (const component of ["fixed_fees", "other"] as const) {
    await page.getByRole("combobox", { name: t.codes[component], exact: true }).selectOption("not_applicable");
  }
  await page.getByRole("textbox", { name: t.fee }).fill("0");
  await page.getByRole("combobox", { name: t.target, exact: true }).selectOption("markup_on_cost");
  await page.getByRole("textbox", { name: t.targetRate }).fill("0.25");
  await page.getByRole("button", { name: t.calculate }).click();
  await downloadReportLanguages(page, info, "pricing", "en");
  await fits(page, 375, "en", "final-pricing-mobile");
  await appearance(page, "light");
  await fits(page, 1440, "en", "final-pricing-desktop");
  await captureLightReportDialog(page, info, "pricing", "en");
});

async function controlledServices(page: Page, next: NextFixture, capture = false) {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const key = { ...publicKey.export({ format: "jwk" }), kid: "fixture", use: "sig", key_ops: ["verify"], alg: "ES256" };
  const now = Math.floor(Date.now() / 1000);
  const issuer = "http://127.0.0.1:54321/auth/v1";
  const encode = (data: object) => Buffer.from(JSON.stringify(data)).toString("base64url");
  const parts = encode({ alg: "ES256", typ: "JWT", kid: key.kid }) + "." + encode({
    iss: issuer, sub: owner, aud: "authenticated", role: "authenticated",
    session_id: "b553fe9c-4b3a-4340-81cc-1d37ea904025", iat: now, exp: now + 1800,
    is_anonymous: false, aal: "aal1", amr: [{ method: "password", timestamp: now }],
  });
  const token = parts + "." + createSign("SHA256").update(parts).sign({ key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url");
  const user = { id: owner, email_confirmed_at: date };
  const session = { access_token: token, refresh_token: "browser-fixture", expires_at: now + 1800, user };
  const account = { id: owner, profile: { id: owner, full_name: "Fixture artisan" }, onboarding_status: "complete",
    business: { id: businessId, name: "Fictional atelier", business_type: "small_business", district_code: "galle",
      province_code: "southern", business_stage: "selling", primary_craft: "batik", sales_channels: [], objectives: [],
      market_experience: null, onboarding_completed_at: date, created_at: date, updated_at: date, revision: 1 } };
  const studyPhotos = ["royal-product-showcase.webp", "luxury-batik.webp"];
  const photo = product.images[0];
  const portfolio = {
    id: businessId, title: "Fictional textile collection", introduction: "A fictional catalogue pairing batik and handwoven textiles.",
    revision: 1, created_at: date, updated_at: date, publication: null,
    cover_image_id: photo.id, items: [{ product_id: productId, image_id: photo.id }],
  };
  const cover = { product_id: productId, image_id: photo.id, width: photo.width, height: photo.height, alt_text: photo.alt_text };
  const calls: { name: Operation; scope: Scope }[] = [];
  const state: { revision: number; conflict: boolean; outage: boolean; archived: boolean; onboarding: boolean; waitForMatch?: Promise<void>; waitForPortfolio?: Promise<void>;
    catalogue?: "empty" | "unavailable"; atelierDraft?: ProductDetail; paginateCatalogue?: boolean } = {
    revision: product.revision, conflict: false, outage: false, archived: false, onboarding: false,
  };

  next.onFetch(async (request) => {
    const url = new URL(request.url);
    if (url.hostname !== "127.0.0.1") return undefined;
    if (url.port === "54321") {
      if (url.pathname.endsWith("/jwks.json")) return Response.json({ keys: [key] });
      if (url.pathname === "/auth/v1/user" && request.headers.get("authorization") === "Bearer " + token) return Response.json(user);
    }
    if (url.port !== "8000") return undefined;
    if (request.headers.get("authorization") !== "Bearer " + token) return new Response(null, { status: 401 });
    if (url.pathname === "/me") return Response.json(state.onboarding ? { ...account, onboarding_status: "not_started", business: null } : account);
    if (url.pathname === "/me/products" && request.method === "POST" && state.catalogue === "empty") {
      expect(request.headers.get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/);
      state.atelierDraft = { ...fixtureProduct, ...productInputSchema.parse(await request.json()), revision: 1, status: "draft" };
      return Response.json(state.atelierDraft, { status: 201 });
    }
    if (url.pathname === "/me" + productPath && state.atelierDraft) {
      if (request.method === "PUT") {
        const replacement = replacementSchema.parse(await request.json());
        expect(replacement.expected_revision).toBe(state.atelierDraft.revision);
        state.atelierDraft = { ...state.atelierDraft, ...replacement.product, revision: state.atelierDraft.revision + 1 };
      }
      return Response.json(state.atelierDraft);
    }
    if (url.pathname === "/me" + productPath + "/status" && request.method === "PUT" && state.atelierDraft) {
      const change = statusChangeSchema.parse(await request.json());
      expect(change.expected_revision).toBe(state.atelierDraft.revision);
      state.atelierDraft = { ...state.atelierDraft, status: change.status, revision: state.atelierDraft.revision + 1 };
      return Response.json(productChangeSchema.parse({ product: state.atelierDraft, portfolio_unpublished: false }));
    }
    if (url.pathname === "/me/portfolio" && request.method === "GET") {
      await state.waitForPortfolio;
      return capture ? Response.json(portfolio)
        : Response.json({ error: { code: "RESOURCE_NOT_FOUND" } }, { status: 404 });
    }
    if (capture && url.pathname === "/me/portfolio/preview") return Response.json({
      revision: portfolio.revision, issues: [], approval_token: "a".repeat(75), expires_at: new Date(Date.now() + 300_000).toISOString(),
      candidate: { title: portfolio.title, introduction: portfolio.introduction, business_name: account.business.name,
        cover_image: cover, items: [{ name: product.name, description: product.description, category: product.category,
          craft_type: product.craft_type, image: cover }] },
    });
    if (url.pathname === "/me/export-consultant/query") {
      const input = await request.json() as ConsultantQuery;
      expect(input.target_jurisdiction).toBe("GB");
      expect(input.product_context).toEqual({ product_id: productId, expected_revision: state.revision });
      return Response.json(consultation(input, "out_of_scope"));
    }
    if (url.pathname === `/me${productPath}/export-readiness/availability`) {
      return Response.json(readinessAvailability(productId, state.revision));
    }
    if (url.pathname === `/me${productPath}/export-readiness/assessment`) {
      const input = await request.json() as AssessmentInput;
      expect(input).toEqual({ expected_business_revision: 3, expected_product_revision: state.revision, target_jurisdiction: "GB" });
      return Response.json(assessment(input, productId, true));
    }
    if (capture && url.pathname === `/me${productPath}/ai-analyses/${analysisId}`) return Response.json(analysis);
    if (capture && url.pathname === `/me${productPath}/ai-embeddings`) return Response.json(missing);
    const image = product.images.find(({ id }) => url.pathname === `/me${productPath}/images/${id}`);
    if (capture && image) {
      const bytes = await readFile("public/images/brand/" + studyPhotos[image.position]);
      return new Response(bytes, { headers: { "content-type": "image/webp", "content-length": String(bytes.length) } });
    }
    const current = { ...fixtureProduct, ...(capture ? { images: product.images, primary_image: photo,
      description: "A fictional cotton batik accessory with warm earth tones and a wax-resist finish.",
      currency: "LKR", selling_price: "5400.00", production_cost: "3100.00", minimum_order_quantity: 1 } : {}),
      revision: state.revision, status: state.archived ? "archived" : capture ? "active" : fixtureProduct.status };
    if (url.pathname === "/me/products") {
      if (state.catalogue === "unavailable") return new Response(null, { status: 503 });
      if (state.catalogue === "empty") return Response.json({ items: [], next_cursor: null });
      const query = url.searchParams.get("q")?.toLocaleLowerCase();
      const status = capture ? url.searchParams.get("status") : null;
      const items = [current, alternate].filter((row) => (status && status !== "current" ? row.status === status : row.status !== "archived") &&
        (!query || row.name.toLocaleLowerCase().includes(query)))
        .map(({ id, name, category, craft_type, status, revision, created_at, updated_at, primary_image }) =>
          ({ id, name, category, craft_type, status, revision, created_at, updated_at, primary_image }));
      if (state.paginateCatalogue && !query && !status) {
        const nextPage = url.searchParams.get("cursor") === "fixture-page-2";
        return Response.json({ items: nextPage ? items.slice(1) : items.slice(0, 1), next_cursor: nextPage ? null : "fixture-page-2" });
      }
      return Response.json({ items, next_cursor: null });
    }
    if (url.pathname === "/me" + productPath) return Response.json(current);
    if (url.pathname === "/me/products/" + secondId) return Response.json(alternate);
    if (/^\/me\/products\/[^/]+$/.test(url.pathname)) return new Response(null, { status: 404 });
    const route = url.pathname.match(/^\/me\/products\/([^/]+)\/market-intelligence\/([^/]+)$/);
    if (!route || !Object.hasOwn(operations, route[2])) return capture ? new Response(null, { status: 404 }) : undefined;
    const [, id, name] = route as unknown as [string, string, Operation];
    expect(request.method).toBe(operations[name].method);
    const input = (name === "availability" ? { ...Object.fromEntries(url.searchParams), expected_revision: Number(url.searchParams.get("expected_revision")) }
      : await request.json()) as Input<"gaps">;
    expect(operations[name].request.safeParse(input).success).toBe(true);
    calls.push({ name, scope: input });
    if (state.conflict) {
      state.conflict = false;
      state.revision += 1;
      return Response.json({ error: { code: "PRODUCT_VERSION_CONFLICT" } }, { status: 409 });
    }
    if (state.outage) {
      state.outage = false;
      return Response.json({ error: { code: "SERVICE_UNAVAILABLE" } }, { status: 503 });
    }
    if (name === "matches") await state.waitForMatch;
    if (name === "pricing" && "costs" in input) {
      const result = pricing(input, id);
      const costs = operations.pricing.request.parse(input).costs;
      return Response.json({ ...result, cost_guidance: { ...result.cost_guidance, status: "ok",
        currency: "LKR", offer_basis: "each", cost_total: "100.00", break_even_price: "100.00",
        percentage_fee_rate: "0", production_basis: "explicit_owner_value",
        ...(costs?.target?.kind === "markup_on_cost" && costs.target.rate === "0.25" ? {
          target_kind: "markup_on_cost", target_rate: "0.25", target_price: "125.00",
        } : {}) } });
    }
    if (name === "availability" && input.evidence_mode === "observed") {
      const metadata = { economy_code: input.target_market, reporting_year: 2025, retrieved_at: date,
        source_revision: "fixture", attribution: "Fixture attribution" };
      return Response.json({ ...availability(input, id), trade_context: { kind: "aggregate_trade", observations: [
        { ...metadata, reporting_year: 2022, indicator_code: "BM.GSR.MRCH.CD", unit: "current_usd", observed_value: "1120000000", observation_status: "observed" },
        { ...metadata, reporting_year: 2023, indicator_code: "BM.GSR.MRCH.CD", unit: "current_usd", observed_value: null, observation_status: "missing" },
        { ...metadata, indicator_code: "BM.GSR.MRCH.CD", unit: "current_usd", observed_value: "1234000000", observation_status: "observed" },
        { ...metadata, indicator_code: "NE.TRD.GNFS.ZS", unit: "percent_of_gdp", observed_value: null, observation_status: "missing" },
      ] } });
    }
    return Response.json(responses[name](input, id));
  });

  await page.context().addCookies([{ url: browserOrigin, name: "sb-127-auth-token",
    value: "base64-" + encode(session), httpOnly: true, sameSite: "Lax" }]);
  return { calls, state };
}

async function fits(page: Page, width: number, locale: "en" | "si" | "ta", name: string) {
  await page.setViewportSize({ width, height: 1000 });
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await page.evaluate(async () => { await document.fonts.ready; });
  expect(await page.locator("html").evaluate((root) => root.scrollWidth - root.clientWidth)).toBeLessThanOrEqual(1);
  if (!process.env.CEYLON_MARKET_SKIP_SCREENSHOTS) {
    await page.screenshot({ path: "tests/products/test-results/market-intelligence/" + name + ".png",
      fullPage: true, animations: "disabled", style: "nextjs-portal { visibility: hidden; }" });
  }
}

async function appearance(page: Page, mode: "light" | "dark" | "system", resolved = mode) {
  await page.getByRole("button", { name: /Appearance/ }).click();
  await page.getByRole("menuitemradio", { name: en.Appearance[mode], exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", resolved);
}

async function openAnalysisOptions(page: Page, label: string) {
  const summary = page.locator("details > summary").filter({ hasText: label });
  if (!await summary.evaluate((element) => (element.parentElement as HTMLDetailsElement).open)) {
    await summary.click();
  }
}

test("renders the protected Atelier workflow across operations, languages, themes and viewport widths", async ({ page, next }) => {
  const { calls, state } = await controlledServices(page, next);
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(productPath);
  await page.getByRole("link", { name: t.title, exact: true }).click();
  await expect(page).toHaveURL(marketPath);
  await expect(page.getByRole("heading", { name: t.emptyObservedTitle })).toBeVisible();
  await expect(page.getByText(t.tradeContext.retained, { exact: true })).toBeVisible();
  await expect(page.getByRole("table", { name: t.tradeContext.imports })).toContainText("1,234,000,000");
  await expect(page.getByRole("table", { name: t.tradeContext.imports }).getByRole("row", { name: /^2023/ })).toContainText(t.tradeContext.missing);
  await expect(page.getByRole("figure", { name: t.tradeContext.imports + " · " + t.tradeContext.usd }).locator(".recharts-line")).toBeVisible();
  await expect(page.getByRole("table", { name: t.tradeContext.openness }).getByRole("row").last()).toContainText(t.tradeContext.missing);
  expect(calls.map(({ scope }) => scope.evidence_mode)).toEqual(["observed"]);
  expect(await page.evaluate(() => document.cookie)).not.toContain("sb-127-auth-token");
  await appearance(page, "light");
  await fits(page, 1440, "en", "01-observed-desktop-en-light");

  await page.getByRole("button", { name: t.exploreDemo }).press("Enter");
  await expect(page.getByRole("combobox", { name: t.modeLabel, exact: true })).toBeFocused();
  await expect(page.getByText(t.fictionalNotice)).toBeVisible();
  await expect(page.getByRole("table", { name: t.tradeContext.imports })).toHaveCount(0);
  await expect(page.getByText(t.resolvedSubtype, { exact: false })).toBeVisible();
  const overview = page.getByRole("tab", { name: t.tabs.overview });
  await overview.press("ArrowRight");
  await expect(page.getByRole("tab", { name: t.tabs.matches })).toBeFocused();
  await expect(page.getByRole("tab", { name: t.tabs.matches })).toHaveCSS("outline-style", "solid");
  let releaseMatch = () => {};
  state.waitForMatch = new Promise<void>((resolve) => { releaseMatch = resolve; });
  await page.getByRole("button", { name: t.findMatches }).click();
  await expect(page.getByText(t.loading, { exact: true })).toBeVisible();
  releaseMatch();
  await expect(page.getByRole("heading", { name: "Fictional woven scarf" })).toBeVisible();
  await page.getByText(t.matchDetails, { exact: true }).press("Enter");
  await expect(page.getByRole("tabpanel").getByText("Controlled fictional source · browser-fixture", { exact: false })).toBeVisible();
  await expect(page.getByRole("tabpanel").getByText(t.unknownDetail, { exact: true })).toBeVisible();
  await expect(page.getByText("future_fixture_reason")).toHaveCount(0);
  await fits(page, 1440, "en", "02-comparables-desktop-en-light");

  await page.getByRole("tab", { name: t.tabs.pricing }).click();
  await page.getByRole("combobox", { name: t.codes.production, exact: true }).selectOption("known");
  await page.getByRole("textbox", { name: t.amountFor.replace("{name}", t.codes.production) }).fill("100.00");
  for (const component of ["packaging", "seller_shipping", "fixed_fees", "other"] as const) {
    await page.getByRole("combobox", { name: t.codes[component], exact: true }).selectOption("not_applicable");
  }
  await page.getByRole("textbox", { name: t.fee }).fill("0");
  await page.getByRole("button", { name: t.calculate }).click();
  await expect(page.getByText(t.breakEven, { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: t.costBreakdown })).toBeVisible();
  expect(calls.at(-1)?.scope).toMatchObject({ costs: { production: { state: "known", amount: "100.00" },
    seller_shipping: { state: "not_applicable" }, currency: "LKR", percentage_fee_rate: "0" } });
  const pricingPanel = page.getByRole("tabpanel", { name: t.tabs.pricing });
  await pricingPanel.getByRole("combobox", { name: t.costCurrency }).selectOption("USD");
  await expect(pricingPanel.getByRole("textbox", { name: t.amountFor.replace("{name}", t.codes.production) })).toHaveValue("");
  await pricingPanel.getByText(t.ownerPrice, { exact: true }).press("Enter");
  await pricingPanel.getByRole("checkbox", { name: t.confirmNew }).check();
  await pricingPanel.getByRole("textbox", { name: t.ownerPriceAmount }).fill("31.25");
  await pricingPanel.getByRole("combobox", { name: t.currencyLabel, exact: true }).selectOption("USD");
  await pricingPanel.getByRole("combobox", { name: t.taxBasis, exact: true }).selectOption("excluded");
  await pricingPanel.getByRole("button", { name: t.applyAsking }).click();
  await page.getByRole("button", { name: t.checkPrices }).click();
  await expect(page.getByText(t.fiveNumbers)).toBeVisible();
  for (const statistic of Object.values(t.statistics)) {
    await expect(pricingPanel.getByText(statistic, { exact: true })).toBeVisible();
  }
  expect(calls.at(-1)?.scope).toMatchObject({ owner_asking_price: { amount: "31.25", currency: "USD", tax_basis: "excluded" } });
  await fits(page, 1440, "en", "03-pricing-desktop-en-light");
  await page.getByRole("tab", { name: t.tabs.insights }).click();
  await page.getByRole("combobox", { name: t.comparisonMarket }).selectOption("GBR");
  await page.getByRole("button", { name: t.checkInsights }).click();
  await expect(page.getByText(t.denominator.replace("{count}", "5"))).toBeVisible();
  await expect(page.getByRole("tabpanel").getByText("0%", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: t.codes.confirm_pattern_if_known }))
    .toHaveAttribute("href", productPath + "/studio");
  expect(calls.map(({ name }) => name)).toEqual(expect.arrayContaining(["availability", "matches", "pricing", "gaps"]));
  expect(calls.at(-1)?.scope).toMatchObject({ expected_revision: 3, comparison_market: "GBR", comparison_currency: "GBP" });
  await fits(page, 1440, "en", "04-insights-desktop-en-light");

  await appearance(page, "dark");
  await page.getByRole("button", { name: en.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: "සිංහල" }).click();
  await expect(page.getByRole("heading", { name: si.MarketIntelligence.title })).toBeVisible();
  await fits(page, 768, "si", "05-workspace-tablet-si-dark");

  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.getByRole("button", { name: si.Appearance.current.replace("{mode}", si.Appearance.dark) }).click();
  await page.getByRole("menuitemradio", { name: si.Appearance.system, exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: si.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: "தமிழ்" }).click();
  await expect(page.getByRole("heading", { name: ta.MarketIntelligence.title })).toBeVisible();
  await expect(page.getByRole("tabpanel")).toHaveCSS("animation-name", "none");
  await fits(page, 375, "ta", "06-workspace-mobile-ta-system");
  const local = ta.MarketIntelligence;
  await openAnalysisOptions(page, local.analysisOptions);
  await page.getByRole("combobox", { name: local.modeLabel, exact: true }).selectOption("observed");
  await expect(page.getByText(local.fictionalNotice)).toHaveCount(0);
  await expect(page.getByText(local.denominator.replace("{count}", "5"))).toHaveCount(0);
  await page.getByRole("tab", { name: local.tabs.pricing }).click();
  await expect(page.getByText(local.fiveNumbers)).toHaveCount(0);
  await page.getByRole("tab", { name: local.tabs.matches }).click();
  await expect(page.getByRole("heading", { name: "Fictional woven scarf", includeHidden: true })).toHaveCount(0);
  await page.getByRole("tab", { name: local.tabs.overview }).click();
  await expect(page.getByRole("heading", { name: local.emptyObservedTitle })).toBeVisible();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await fits(page, 1920, "ta", "07-workspace-wide-ta-system");
  expect(errors).toEqual([]);
});

test("controlled Atelier covers empty and unavailable workspaces, localized forms and revisioned lifecycle actions", async ({ page, next }) => {
  const { state } = await controlledServices(page, next);
  const editor = en.ProductEditor;
  const main = page.getByRole("main");
  state.catalogue = "unavailable";
  await page.goto("/dashboard");
  await expect(main.getByText(en.Dashboard.catalogueUnavailable)).toBeVisible();
  await expect(main.getByText(en.Dashboard.emptyCatalogue)).toHaveCount(0);
  await expect(main.getByText(en.Dashboard.currentProducts)).toHaveCount(0);
  state.catalogue = "empty";
  await page.reload();
  await expect(main.getByText(en.Dashboard.emptyCatalogue)).toBeVisible();
  await main.getByRole("link", { name: en.Dashboard.createProduct }).click();
  await expect(page).toHaveURL("/products/new");
  await page.setViewportSize({ width: 375, height: 900 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  const jumpMenu = main.locator("details").filter({ hasText: editor.sections });
  await jumpMenu.locator("summary").press("Enter");
  await main.getByRole("navigation", { name: editor.sections }).getByRole("link", { name: en.Products.measurements }).press("Enter");
  await expect(main.locator("#product-measurements")).toBeFocused();
  await expect(jumpMenu).not.toHaveAttribute("open", "");
  await main.getByRole("button", { name: editor.saveDraft }).press("Enter");
  const name = main.getByLabel(editor.name, { exact: false });
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveAccessibleDescription(/.+/);
  const draftName = "Fictional coastal wrap";
  await name.fill(draftName);
  await page.getByRole("button", { name: en.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: "සිංහල" }).click();
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(si.ProductEditor.add);
  await expect(main.getByLabel(si.ProductEditor.name, { exact: false })).toHaveValue(draftName);
  expect(await page.locator("html").evaluate((root) => root.scrollWidth - root.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: si.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await main.locator('[name="category"]').selectOption("accessory");
  await main.locator('[name="craft_type"]').selectOption("batik");
  await main.getByRole("button", { name: editor.saveDraft }).click();
  await expect(page).toHaveURL(productPath + "/edit#product-images");
  await expect(name).toHaveValue(draftName);
  await name.fill(draftName + " II");
  await main.getByRole("button", { name: editor.save, exact: true }).click();
  await expect(main.getByText(editor.saved, { exact: true })).toBeVisible();
  await page.goto(productPath);
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(draftName + " II");
  const archive = main.getByRole("button", { name: editor.lifecycle.archived });
  await archive.press("Enter");
  const dialog = page.getByRole("dialog", { name: editor.lifecycle.archived });
  await expect(dialog.getByRole("button", { name: editor.cancel, exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(archive).toBeFocused();
  await archive.click();
  await dialog.getByRole("button", { name: editor.lifecycle.archived }).click();
  await expect(main.getByText(en.Products.status.archived, { exact: true })).toBeVisible();
  await main.getByRole("button", { name: editor.lifecycle.draft }).click();
  await page.getByRole("dialog", { name: editor.lifecycle.draft }).getByRole("button", { name: editor.lifecycle.draft }).click();
  await expect(main.getByText(en.Products.status.draft, { exact: true })).toBeVisible();
  expect(state.atelierDraft?.revision).toBe(4);
});

test("connects the dashboard, product, pricing, consultation and readiness action return", async ({ page, next }) => {
  const { state } = await controlledServices(page, next);
  const ready = en.ExportReadiness;
  const consult = en.ExportConsultant;
  await page.goto("/dashboard");
  const dashboard = page.getByRole("region", { name: en.Dashboard.next });
  await expect(dashboard.getByText(en.Dashboard.portfolio.uninitialized)).toBeVisible();
  await dashboard.getByRole("link", { name: product.name }).click();
  await expect(page).toHaveURL(`/dashboard?productId=${productId}`);
  await dashboard.locator(`a[href="${productPath}"]`).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(product.name);
  await page.getByRole("navigation", { name: en.Dashboard.productTools }).getByRole("link", { name: t.title }).click();
  await page.getByRole("combobox", { name: t.marketLabel }).selectOption("GBR");
  await expect(page.getByRole("heading", { name: t.emptyObservedTitle })).toBeVisible();
  await expect(page.getByRole("table", { name: t.tradeContext.imports })).toBeVisible();
  await page.getByRole("tab", { name: t.tabs.pricing }).click();
  await page.getByRole("combobox", { name: t.codes.production, exact: true }).selectOption("known");
  await page.getByRole("textbox", { name: t.amountFor.replace("{name}", t.codes.production) }).fill("100.00");
  for (const component of ["packaging", "seller_shipping", "fixed_fees", "other"] as const) {
    await page.getByRole("combobox", { name: t.codes[component], exact: true }).selectOption("not_applicable");
  }
  await page.getByRole("textbox", { name: t.fee }).fill("0");
  await page.getByRole("button", { name: t.calculate }).click();
  await expect(page.getByText(t.breakEven, { exact: true })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: en.Workspace.consultant, exact: true }).click();
  await expect(page.getByRole("combobox", { name: consult.context.target })).toHaveValue("");
  await page.getByRole("button", { name: consult.context.attach }).click();
  const hint = "Use suggested destination: United Kingdom";
  await page.getByRole("button", { name: hint }).click();
  await page.getByRole("textbox", { name: consult.composer.label }).fill("Can you check the pilot scope for this textile?");
  await page.getByRole("button", { name: consult.composer.submit }).click();
  await expect(page.getByRole("heading", { name: consult.result.outside.title })).toBeVisible();
  await page.getByRole("link", { name: consult.context.readiness }).click();
  await page.getByRole("button", { name: hint }).click();
  await page.getByRole("button", { name: ready.assess }).click();
  const plan = page.getByRole("region", { name: ready.actionHeading });
  await expect(plan).toBeVisible();
  await expect(page.getByText(ready.readinessStatus.withheld, { exact: true }).first()).toBeVisible();
  await plan.getByRole("link", { name: ready.workflow.product_editor }).first().click();
  await expect(page).toHaveURL(`${productPath}/edit?destination=GB&from=readiness`);
  await page.getByLabel(en.ProductEditor.name, { exact: false }).fill("Unsaved fixture edit");
  await page.getByRole("button", { name: ready.returnToAssessment }).click();
  const discard = page.getByRole("dialog", { name: en.ProductEditor.discardTitle });
  await expect(discard).toBeVisible();
  await discard.getByRole("button", { name: en.ProductEditor.discard, exact: true }).click();
  await expect(plan).toHaveCount(0);
  await expect(page.getByRole("button", { name: hint })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(`${productPath}/edit?destination=GB&from=readiness`);
  await page.goForward();
  await expect(page.getByRole("button", { name: hint })).toBeVisible();
  await expect(plan).toHaveCount(0);
  await page.getByRole("button", { name: hint }).click();
  await page.getByRole("navigation", { name: ready.productNavigation }).getByRole("link", { name: ready.returnDashboard }).click();
  await expect(page).toHaveURL(`/dashboard?productId=${productId}&destination=GB`);
  await page.goto(`/dashboard?productId=828840af-5824-4bee-bc66-aa567a470eb5`);
  await expect(dashboard.getByText(en.Dashboard.selectionMissing)).toBeVisible();
  state.archived = true;
  await page.goto(`/dashboard?productId=${productId}`);
  await expect(dashboard.getByText(en.Dashboard.selectionMissing)).toBeVisible();
  await page.goto(productPath);
  await expect(page.getByRole("navigation", { name: en.Dashboard.productTools })).toHaveCount(0);
});

test("cancels older matching when market and evidence mode change", async ({ page, next }) => {
  const { calls, state } = await controlledServices(page, next);
  await page.goto(marketPath);
  await expect(page.getByRole("heading", { name: t.emptyObservedTitle })).toBeVisible();
  await page.getByRole("button", { name: t.exploreDemo }).click();
  await page.getByRole("tab", { name: t.tabs.matches }).click();

  let release = () => {};
  state.waitForMatch = new Promise<void>((resolve) => { release = resolve; });
  try {
    await page.getByRole("button", { name: t.findMatches }).click();
    await expect.poll(() => calls.find(({ name }) => name === "matches")?.scope)
      .toMatchObject({ target_market: "USA", currency: "USD", evidence_mode: "synthetic_demo" });
    const aborted = page.waitForEvent("requestfailed", (request) =>
      request.url().endsWith("/market-intelligence/matches") && request.postDataJSON().evidence_mode === "synthetic_demo");
    await page.getByRole("combobox", { name: t.marketLabel }).selectOption("GBR");
    await page.getByRole("combobox", { name: t.modeLabel, exact: true }).selectOption("observed");
    expect((await aborted).failure()?.errorText).toContain("ERR_ABORTED");

    state.waitForMatch = undefined;
    await page.getByRole("button", { name: t.findMatches }).click();
    await expect(page.getByRole("tabpanel").getByText(t.codes.no_authorized_evidence)).toBeVisible();
    release();
    expect(calls.filter(({ name }) => name === "matches").at(-1)?.scope)
      .toMatchObject({ target_market: "GBR", currency: "GBP", evidence_mode: "observed" });
    await expect(page.getByRole("heading", { name: "Fictional woven scarf", includeHidden: true })).toHaveCount(0);
  } finally {
    release();
  }
});

test("recovers from outage and revision conflict, then resets scope on product change", async ({ page, next }) => {
  await page.goto("/market-intelligence");
  await expect(page).toHaveURL("/login");
  const { state, calls } = await controlledServices(page, next);
  await page.goto("/market-intelligence");
  await page.getByRole("searchbox", { name: t.searchProducts }).fill("textile");
  await page.getByRole("button", { name: t.search, exact: true }).click();
  await expect(page).toHaveURL("/market-intelligence?q=textile");
  await expect(page.getByRole("link", { name: /Fictional woven bag/ })).toHaveCount(0);
  await page.getByRole("link", { name: /Fictional textile study/ }).click();
  await expect(page.getByRole("heading", { name: t.emptyObservedTitle })).toBeVisible();
  const consultant = page.getByRole("main").getByRole("link", { name: en.Workspace.consultant, exact: true });
  await expect(consultant).toHaveAttribute("href", `/export-consultant?productId=${product.id}`);
  state.outage = true;
  await page.getByRole("combobox", { name: t.marketLabel }).selectOption("GBR");
  await expect(consultant).toHaveAttribute("href", `/export-consultant?productId=${product.id}&destination=GB`);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(t.codes.SERVICE_UNAVAILABLE);
  await page.getByRole("button", { name: t.retry }).click();
  await expect(page.getByRole("heading", { name: t.emptyObservedTitle })).toBeVisible();

  state.conflict = true;
  await page.getByRole("tab", { name: t.tabs.matches }).click();
  await page.getByRole("button", { name: t.findMatches }).click();
  await expect(page.getByText(t.productRefreshed)).toBeVisible();
  await expect(page.getByText(t.revision.replace("{revision}", "4"), { exact: true })).toBeVisible();
  await page.getByRole("button", { name: t.findMatches }).click();
  await expect.poll(() => calls.filter(({ name }) => name === "matches").at(-1)?.scope.expected_revision).toBe(4);
  await openAnalysisOptions(page, t.analysisOptions);
  await page.getByRole("combobox", { name: t.modeLabel, exact: true }).selectOption("synthetic_demo");
  await expect(page.getByText(t.fictionalNotice)).toBeVisible();
  await page.getByRole("combobox", { name: t.productLabel, exact: true }).selectOption(secondId);
  await expect(page).toHaveURL("/products/" + secondId + "/market-intelligence?destination=GBR");
  await expect(page.getByRole("combobox", { name: t.marketLabel })).toHaveValue("GBR");
  await openAnalysisOptions(page, t.analysisOptions);
  await expect(page.getByRole("combobox", { name: t.modeLabel, exact: true })).toHaveValue("observed");
  await expect(page.getByRole("heading", { name: t.emptyObservedTitle })).toBeVisible();
});

test("verifies the redesigned application workspaces with fictional data", async ({ page, next }) => {
  test.setTimeout(180_000);
  const { calls, state } = await controlledServices(page, next, true);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (entry) => {
    if (entry.type() === "error" && /hydration|hydrated/i.test(entry.text())) errors.push(entry.text());
  });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 1000 });

  async function capture(name: string, fullPage = true) {
    await page.evaluate(async (includeOffscreen) => {
      window.scrollTo(0, 0);
      await document.fonts.ready;
      for (const image of document.images) {
        if (includeOffscreen) image.scrollIntoView({ block: "nearest" });
        if (includeOffscreen || image.getBoundingClientRect().top < innerHeight) await image.decode().catch(() => undefined);
      }
      window.scrollTo(0, 0);
    }, fullPage);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(page.viewportSize()!.width);
    if (process.env.CEYLON_WORKSPACE_CAPTURE === "1") {
      await page.screenshot({ path: `../docs/architecture/assets/phase-12-6c-workspace-redesign/${name}.png`,
        animations: "disabled", fullPage, style: "nextjs-portal { visibility: hidden; }" });
    }
  }

  const dashboard = `/dashboard?productId=${productId}&destination=GBR`;
  await page.goto(dashboard);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Welcome, Fixture artisan");
  await expect(main.getByText(en.Dashboard.portfolio.draft)).toBeVisible();
  await expect(page.locator("#workspace-sidebar [aria-current=page]")).toHaveText(en.Workspace.overview);
  const band = main.locator(".workspace-band");
  await expect(band).toHaveCSS("background-color", "rgb(16, 36, 59)");
  await expect(band).toHaveCSS("color", "rgb(248, 243, 231)");
  await expect(page.locator(".application-workspace")).toHaveCSS("background-color", "rgb(242, 245, 248)");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: en.Accessibility.skip })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(main).toBeFocused();
  await main.blur();
  await capture("01-dashboard-light");
  const desktopLotus = page.locator("#workspace-sidebar [data-brand-mark=lotus-bloom]");
  await expect(desktopLotus).toBeVisible();
  await expect(desktopLotus).toHaveCSS("width", "36px");
  await captureFinalPolish(page, "lotus-dashboard-light", undefined, "CEYLON_LOTUS_CAPTURE");
  await captureFinalPolish(page, "08-dashboard-light");

  await appearance(page, "dark");
  await expect(band).toHaveCSS("background-color", "rgb(20, 42, 65)");
  await expect(page.locator(".application-workspace")).toHaveCSS("background-color", "rgb(16, 24, 32)");
  await capture("02-dashboard-dark");
  await expect(desktopLotus).toHaveCSS("color", "rgb(228, 197, 137)");
  await captureFinalPolish(page, "lotus-dashboard-dark", undefined, "CEYLON_LOTUS_CAPTURE");
  await captureFinalPolish(page, "09-dashboard-dark");

  await appearance(page, "light");
  await page.setViewportSize({ width: 375, height: 850 });
  const menu = page.getByRole("button", { name: en.Navigation.open });
  await menu.press("Enter");
  const drawer = page.getByRole("dialog", { name: en.Workspace.navigation });
  await expect(drawer).toBeVisible();
  expect(await drawer.evaluate((node) => parseFloat(getComputedStyle(node).transitionDuration))).toBeLessThanOrEqual(0.001);
  await capture("03-dashboard-mobile-navigation", false);
  await expect(drawer.locator("[data-brand-mark=lotus-bloom]")).toBeVisible();
  await captureFinalPolish(page, "lotus-workspace-mobile-navigation", undefined, "CEYLON_LOTUS_CAPTURE");
  await captureFinalPolish(page, "10-dashboard-mobile-navigation");
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await page.setViewportSize({ width: 1440, height: 1000 });

  state.paginateCatalogue = true;
  await page.getByRole("navigation", { name: en.Workspace.navigation }).getByRole("link", { name: en.Workspace.products }).click();
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(en.Products.title);
  await main.getByRole("link", { name: en.Products.nextPage }).click();
  await expect(page).toHaveURL("/products?cursor=fixture-page-2");
  await expect(main.getByRole("link", { name: alternate.name })).toBeVisible();
  await main.getByRole("link", { name: en.Products.firstPage }).click();
  await main.getByRole("searchbox", { name: en.Products.search }).fill("textile");
  await main.getByRole("combobox", { name: en.Products.lifecycle }).selectOption("active");
  await main.getByRole("button", { name: en.Products.apply }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/products"
    && url.searchParams.get("q") === "textile" && url.searchParams.get("status") === "active");
  await expect(main.getByRole("link", { name: alternate.name })).toHaveCount(0);
  state.paginateCatalogue = false;
  await main.getByRole("link", { name: en.Products.clear }).click();
  await expect(page).toHaveURL("/products");
  await expect(main.getByRole("link", { name: product.name })).toBeVisible();
  await expect.poll(() => main.locator("img").first().evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await capture("04-product-catalogue");
  await main.getByRole("link", { name: product.name }).click();
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(product.name);
  await expect.poll(() => main.locator("img").first().evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await capture("05-product-details");

  await page.goto(`${productPath}/studio?analysis=${analysisId}`);
  await expect(main.getByRole("heading", { name: en.ProductStudio.reviewTitle })).toBeVisible();
  await expect(main.getByText(en.ProductStudio.embeddingStatus, { exact: true })).toBeVisible();
  await capture("06-ai-product-studio");

  let showPortfolio!: () => void;
  state.waitForPortfolio = new Promise<void>((resolve) => { showPortfolio = resolve; });
  await page.getByRole("navigation", { name: en.Workspace.navigation }).getByRole("link", { name: en.Workspace.portfolio }).click();
  try {
    await expect(main.getByRole("status")).toHaveText(en.Portfolio.loading);
    await expect(main.locator("[data-slot=skeleton]").first()).toHaveCSS("animation-name", "none");
    await captureFinalPolish(page, "11-portfolio-loading", main);
  } finally {
    showPortfolio();
  }
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Fictional textile collection");
  await expect(main.getByRole("heading", { name: en.Publication.status })).toBeVisible();
  const description = main.locator("summary").filter({ hasText: en.Portfolio.assistance.title });
  const introduction = main.getByRole("region", { name: en.Portfolio.details }).locator("textarea");
  await expect(introduction).toBeVisible();
  await introduction.focus();
  await page.keyboard.press("Tab");
  await expect(description).toBeFocused();
  await expect(description).toHaveCSS("outline-style", "solid");
  await description.press("Enter");
  await expect(main.getByLabel(en.Portfolio.assistance.language)).toBeVisible();
  await description.press("Enter");
  await expect(main.getByLabel(en.Portfolio.assistance.language)).toBeHidden();
  await capture("07-digital-portfolio");
  if (process.env.CEYLON_H55_CAPTURE === "1") {
    await page.screenshot({ path: "playwright-report/h55-portfolio-en-1440-light.png", animations: "disabled", fullPage: true,
      style: "nextjs-portal { visibility: hidden; }" });
  }
  await fits(page, 1920, "en", "portfolio-wide");
  await fits(page, 768, "en", "portfolio-tablet");
  await appearance(page, "dark");
  await page.getByRole("button", { name: en.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: "தமிழ்" }).click();
  await fits(page, 375, "ta", "portfolio-mobile-tamil-dark");
  await expect(main.getByRole("region", { name: ta.Portfolio.details })).toBeVisible();
  if (process.env.CEYLON_H55_CAPTURE === "1") {
    await capture("portfolio-mobile-tamil-dark");
    await page.screenshot({ path: "playwright-report/h55-portfolio-ta-375-dark.png", animations: "disabled", fullPage: true,
      style: "nextjs-portal { visibility: hidden; }" });
  }
  await page.getByRole("button", { name: ta.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await appearance(page, "light");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await main.getByRole("link", { name: en.Publication.review }).click();
  await expect(page).toHaveURL("/portfolio/preview");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const approve = main.getByRole("button", { name: en.Publication.approve });
  const approvalDialog = page.getByRole("dialog");
  await approve.press("Enter");
  await expect(approvalDialog).toBeVisible();
  await expect(approvalDialog).toHaveCSS("transition-property", "opacity, scale");
  await expect(approvalDialog).toHaveCSS("transition-duration", "0.22s");
  await page.keyboard.press("Escape");
  await expect(approvalDialog).toBeHidden();
  await expect(approve).toBeFocused();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await approve.press("Enter");
  await expect(approvalDialog).toBeVisible();
  expect(await approvalDialog.evaluate((node) => parseFloat(getComputedStyle(node).transitionDuration))).toBeLessThanOrEqual(0.001);
  await page.keyboard.press("Escape");
  await expect(approvalDialog).toBeHidden();

  await page.goto(`${marketPath}?destination=GBR`);
  await expect(main.getByRole("heading", { name: t.emptyObservedTitle })).toBeVisible();
  await expect(main.getByRole("table", { name: t.tradeContext.imports })).toBeVisible();
  expect(calls.at(-1)?.scope.evidence_mode).toBe("observed");
  await capture("08-market-intelligence");
  await main.getByRole("button", { name: t.exploreDemo }).click();
  await expect(main.getByText(t.fictionalNotice)).toBeVisible();
  await main.getByRole("tab", { name: t.tabs.pricing }).click();
  await main.getByRole("button", { name: t.checkPrices }).click();
  await expect(main.getByText(t.fiveNumbers)).toBeVisible();
  await main.getByRole("combobox", { name: t.codes.production, exact: true }).selectOption("known");
  await main.getByRole("textbox", { name: t.amountFor.replace("{name}", t.codes.production) }).fill("100.00");
  for (const component of ["packaging", "seller_shipping", "fixed_fees", "other"] as const) {
    await main.getByRole("combobox", { name: t.codes[component], exact: true }).selectOption("not_applicable");
  }
  await main.getByRole("textbox", { name: t.fee }).fill("0");
  await main.getByRole("button", { name: t.calculate }).click();
  await expect(main.getByText(t.breakEven, { exact: true })).toBeVisible();
  await capture("09-pricing-intelligence");
  await appearance(page, "dark");
  const distribution = main.locator("figure").filter({ hasText: t.fiveNumbers });
  await expect(distribution.locator("svg")).toHaveCSS("color", "rgb(171, 202, 241)");
  await openAnalysisOptions(page, t.analysisOptions);
  await expect(main.getByRole("combobox", { name: t.modeLabel })).toHaveCSS("background-color", "rgb(19, 31, 43)");
  await appearance(page, "light");

  const consult = en.ExportConsultant;
  await main.getByRole("link", { name: en.Workspace.consultant, exact: true }).click();
  await main.getByRole("button", { name: consult.context.attach }).click();
  await main.getByRole("combobox", { name: consult.context.target }).selectOption("GB");
  await main.getByRole("button", { name: consult.suggestions.labelling, exact: true }).click();
  await main.getByRole("button", { name: consult.composer.submit }).click();
  await expect(main.getByRole("heading", { name: consult.result.outside.title })).toBeVisible();
  await capture("10-export-consultant");

  const ready = en.ExportReadiness;
  await main.getByRole("link", { name: consult.context.readiness }).click();
  await main.getByRole("button", { name: "Use suggested destination: United Kingdom" }).click();
  await main.getByRole("button", { name: ready.assess }).click();
  await expect(main.getByRole("meter", { name: ready.coverage })).toBeVisible();
  await main.locator("#readiness-breakdown + div summary").first().press("Enter");
  await capture("11-export-readiness");

  await page.getByRole("button", { name: en.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: "සිංහල" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "si");
  await page.setViewportSize({ width: 768, height: 1000 });
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(si.ExportReadiness.title);
  await capture("12-workspace-sinhala-tablet");
  await expect(main.getByRole("heading", { level: 1 })).toHaveCSS("font-family", /Noto Sans Sinhala/);
  await captureFinalPolish(page, "12-readiness-sinhala-tablet");

  await page.getByRole("button", { name: si.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: "தமிழ்" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ta");
  await page.setViewportSize({ width: 375, height: 850 });
  await page.goto(dashboard);
  await expect(main.getByRole("heading", { level: 1 })).toContainText("Fixture artisan");
  await expect(main.getByRole("heading", { name: ta.Dashboard.next })).toBeVisible();
  await capture("13-dashboard-tamil-mobile");
  await expect(main.getByRole("heading", { level: 1 })).toHaveCSS("font-family", /Noto Sans Tamil/);
  await captureFinalPolish(page, "13-dashboard-tamil-mobile");

  await page.goto(`${marketPath}?destination=GBR`);
  await expect(main.getByRole("table", { name: ta.MarketIntelligence.tradeContext.imports })).toBeVisible();
  await capture("14-market-intelligence-mobile");

  const mobileMenu = page.getByRole("button", { name: ta.Navigation.open });
  const mobileDrawer = page.getByRole("dialog", { name: ta.Workspace.navigation });
  await mobileMenu.press("Enter");
  await mobileDrawer.getByRole("link", { name: ta.Workspace.settings, exact: true }).press("Enter");
  await expect(page).toHaveURL("/settings");
  await expect(mobileDrawer).toBeHidden();
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(ta.Settings.title);
  await mobileMenu.press("Enter");
  await expect(mobileDrawer.getByRole("link", { name: ta.Workspace.settings, exact: true })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await expect(mobileMenu).toBeFocused();

  const root = page.locator("html");
  const dark = main.getByRole("radio", { name: ta.Appearance.dark, exact: true });
  await expect(dark).toBeEnabled();
  await dark.press("Space");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(root).toHaveAttribute("lang", "ta");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(dark).toBeChecked();
  const system = main.getByRole("radio", { name: ta.Appearance.system, exact: true });
  await expect(system).toBeEnabled();
  await system.press("Space");
  await expect(root).toHaveAttribute("data-theme", "light");
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await expect(root).toHaveAttribute("data-theme", "dark");

  await main.getByRole("link", { name: ta.Settings.editor, exact: true }).click();
  await expect(page).toHaveURL("/settings/business");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(ta.Settings.editor);
  await expect(main.getByRole("textbox", { name: ta.Onboarding.fields.name, exact: false })).toHaveValue("Fictional atelier");
  await page.goto("/products/new");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(ta.ProductEditor.add);
  await page.goto("/account");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(ta.Account.title);
  state.onboarding = true;
  await page.goto("/dashboard");
  await expect(page).toHaveURL("/onboarding");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(ta.Onboarding.title);
  expect(errors).toEqual([]);
});
