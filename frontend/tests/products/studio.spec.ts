import { expect, test, type Page } from "@playwright/test";
import en from "../../src/i18n/messages/en.json";
import si from "../../src/i18n/messages/si.json";
import ta from "../../src/i18n/messages/ta.json";
import type { ProductDetail } from "../../src/features/products/product-contract";
import type { Analysis } from "../../src/features/products/studio/studio-contract";
import { analysis, current, date, missing } from "../fixtures/product-studio";

const t = en.ProductStudio;
const id = process.env.CEYLON_STUDIO_PRODUCT_ID;
const email = process.env.CEYLON_STUDIO_EMAIL;
const password = process.env.CEYLON_STUDIO_PASSWORD;
const mode = process.env.CEYLON_STUDIO_RUN;
const productPath = "/products/" + id;
const api = "/api" + productPath;
const artifacts = "tests/products/test-results/studio";
test.skip(!id || !email || !password, "Requires a disposable local studio fixture");

async function enter(page: Page) {
  if (!email || !/^studio-verify-[a-f0-9]{32}@example\.test$/.test(email) || !password ||
    !id || !/^[a-f0-9-]{36}$/.test(id)) throw new Error("Disposable studio fixture required.");
  await page.goto("/login");
  await page.getByLabel(en.Auth.email, { exact: true }).fill(email);
  await page.getByLabel(en.Auth.password, { exact: true }).fill(password);
  await page.getByRole("button", { name: en.Auth.login.title, exact: true }).click();
  await expect(page).toHaveURL(/dashboard$/);
  await page.goto(productPath);
  await page.getByRole("link", { name: t.title, exact: true }).click();
  await expect(page.getByRole("heading", { name: t.title })).toBeVisible();
  const first = page.getByRole("button", { name: "Select photo 1 for analysis" });
  await first.press("ArrowRight");
  const second = page.getByRole("button", { name: "Select photo 2 for analysis" });
  await expect(second).toBeFocused();
  await expect(second).toHaveAttribute("aria-pressed", "true");
  const preview = page.getByRole("region", { name: en.Products.gallery }).getByRole("img", { name: "Fictional geometric scarf study" });
  const src = new URL((await preview.getAttribute("src"))!, page.url());
  expect(src.origin).toBe(new URL(page.url()).origin);
  expect(src.pathname).toMatch(new RegExp("^" + api + "/images/"));
  const photograph = await page.request.get(src.href);
  expect(photograph.status()).toBe(200);
  expect(photograph.headers()["cache-control"]).toContain("no-store");
  expect(photograph.headers()["content-type"]).toBe("image/webp");
}

async function capture(page: Page, name: string, region?: string | null, folder = "browser-fixture") {
  if (region) await page.getByRole("heading", { name: region }).scrollIntoViewIfNeeded();
  else if (region === undefined) await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator("main img").evaluateAll(async (images) => {
    await Promise.all(images.map((item) => (item as HTMLImageElement).decode().catch(() => undefined)));
  });
  await page.screenshot({ path: artifacts + "/" + folder + "/" + name + ".png", animations: "disabled",
    style: "nextjs-portal { visibility: hidden; }" });
}

async function theme(page: Page, mode: "light" | "dark" | "system") {
  await page.getByRole("button", { name: /Appearance/ }).click();
  await page.getByRole("menuitemradio", { name: en.Appearance[mode], exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", mode === "light" ? "light" : "dark");
}

async function fits(page: Page, width: number) {
  await page.setViewportSize({ width, height: 1000 });
  const overflow = await page.locator("html").evaluate((root) => root.scrollWidth - root.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function reviewAndConfirm(page: Page, screenshotFolder: string) {
  const save = page.waitForResponse((response) => response.url().endsWith("/review") && response.request().method() === "PUT");
  await page.getByRole("button", { name: t.saveReview }).click();
  expect((await save).status()).toBe(200);
  await expect(page.getByText(t.reviewSaved)).toBeVisible();
  await capture(page, "04-confirmation-summary", t.summaryTitle, screenshotFolder);
  await page.getByRole("button", { name: t.openConfirm }).click();
  const dialog = page.getByRole("dialog", { name: t.openConfirm });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: en.ProductEditor.cancel })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: t.openConfirm }).click();
  return dialog;
}

test("recovers a saved review and an explicit confirmation from a clean Studio URL", async ({ page }) => {
  test.skip(mode !== "r5", "Requires the isolated local R5 controlled analyzer");
  await enter(page);
  const initial = await (await page.request.get(api)).json() as ProductDetail;
  const photo = initial.images[1];
  const studioPath = productPath + "/studio";

  await page.route("**" + api + "/ai-analyses", async (route) => {
    expect(route.request().method()).toBe("POST");
    expect((await route.fetch()).status()).toBe(201);
    await route.abort();
  }, { times: 1 });
  await page.getByRole("button", { name: t.analyzePhoto }).click();
  await expect(page.getByRole("button", { name: t.recoverAnalysis })).toBeVisible();

  await page.goto(studioPath);
  await expect(page).toHaveURL(new RegExp(studioPath + "$"));
  await expect(page.getByRole("heading", { name: t.reviewTitle })).toBeVisible();
  await expect(page.getByRole("button", { name: "Select photo 2 for analysis" })).toHaveAttribute("aria-pressed", "true");
  const recovered = await page.request.get(api + "/ai-analyses");
  expect(recovered.headers()["cache-control"]).toContain("no-store");
  const draft = (await recovered.json()).latest_analysis as Analysis;
  expect(draft).toMatchObject({ image_id: photo.id, base_revision: initial.revision, review_state: "current" });

  await page.getByLabel("Review decision for " + en.Products.category).selectOption("reject");
  await page.getByLabel("Review decision for " + en.Products.coloursLabel).selectOption("accept");
  await page.getByRole("button", { name: t.saveReview }).click();
  await expect(page.getByText(t.reviewSaved)).toBeVisible();
  const before = await (await page.request.get(api)).json() as ProductDetail;
  expect(before).toEqual(initial);
  await page.goto(studioPath);
  await expect(page.getByLabel("Review decision for " + en.Products.category)).toHaveValue("reject");

  const confirmationPath = api + "/ai-analyses/" + draft.id + "/confirm";
  await page.route("**" + confirmationPath, async (route) => {
    expect((await route.fetch()).status()).toBe(200);
    await route.abort();
  }, { times: 1 });
  await page.getByRole("button", { name: t.openConfirm }).click();
  await page.getByRole("dialog").getByRole("button", { name: t.applyConfirmation }).click();
  await expect(page.getByRole("button", { name: t.recoverConfirmation })).toBeVisible();
  await page.goto(studioPath);
  await expect(page.getByText("Confirmed at catalogue revision " + (initial.revision + 1) + ".")).toBeVisible();
  await expect(page.getByRole("button", { name: t.openConfirm })).toHaveCount(0);
  const after = await (await page.request.get(api)).json() as ProductDetail;
  expect(after).toMatchObject({ revision: initial.revision + 1, colours: ["blue", "yellow"],
    category: initial.category, description: initial.description, materials: initial.materials });

  await page.getByRole("button", { name: t.generate }).click();
  const intelligence = page.getByRole("region", { name: t.intelligenceTitle });
  await expect(intelligence.getByRole("alert")).toContainText(t.errors.embeddingUnavailable);
  await expect(intelligence.getByText(t.embeddingStates.missing, { exact: true })).toBeVisible();

  await fits(page, 1440);
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await theme(page, "dark");
  await fits(page, 1024);
  await theme(page, "light");
  await fits(page, 768);
  await theme(page, "system");
  await fits(page, 375);
  for (const [menu, language, catalogue] of [
    [en.Navigation.language, "සිංහල", si],
    [si.Navigation.language, "தமிழ்", ta],
  ] as const) {
    await page.getByRole("button", { name: menu, exact: true }).click();
    await page.getByRole("menuitemradio", { name: language, exact: true }).click();
    await expect(page.getByRole("heading", { name: catalogue.ProductStudio.reviewTitle })).toBeVisible();
    await fits(page, 375);
  }
});

test("reviews a private product at three widths, locales and appearance modes using controlled analysis responses", async ({ page }) => {
  test.skip(mode !== "browser" && mode !== "all", "Set CEYLON_STUDIO_RUN to browser or all");
  await enter(page);
  const initial = await (await page.request.get(api)).json() as ProductDetail;
  const photo = initial.images[1];
  const result: Analysis = { ...analysis, product_id: initial.id, image_id: photo.id, base_revision: initial.revision };
  const product = { ...initial, revision: initial.revision + 1, colours: ["blue", "yellow"] };
  const saved: Analysis = { ...result, review_revision: 1, review_decisions: {
    category: { action: "reject" }, colours: { action: "accept" },
  } };
  let stage = 0;
  let release = () => {};
  const wait = new Promise<void>((resolve) => { release = resolve; });
  const pair = { ...current.embeddings!, product_id: product.id, image_id: photo.id, product_revision: product.revision };
  await page.route("**" + api + "/ai-analyses", async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ image_id: photo.id, expected_revision: initial.revision });
    await wait;
    await route.fulfill({ status: 201, json: result });
  });
  await page.route("**" + api + "/ai-analyses/*/review", async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ expected_review_revision: 0, decisions: saved.review_decisions });
    await route.fulfill({ json: saved });
  });
  await page.route("**" + api + "/ai-analyses/*/confirm", async (route) => {
    expect(route.request().postDataJSON()).toEqual({ expected_revision: initial.revision, expected_review_revision: 1 });
    stage = 1;
    await route.fulfill({ json: { product, analysis: { ...saved, review_state: "confirmed",
      confirmed_revision: product.revision, confirmed_at: date, allowed_actions: [],
      confirmed_values: { colours: { basis: "human_confirmed", source: "suggestion", value: product.colours } } } } });
  });
  await page.route("**" + api + "/ai-embeddings", async (route) => {
    if (route.request().method() === "POST") {
      stage = 2;
      await route.fulfill({ status: 201, json: pair });
      return;
    }
    await route.fulfill({ json: stage === 2 ? { status: "current", product_revision: product.revision, embeddings: pair } :
      { ...missing, product_revision: stage === 1 ? product.revision : initial.revision } });
  });
  await fits(page, 1440);
  await capture(page, "01-initial-desktop");
  await page.getByRole("button", { name: t.analyzePhoto }).click();
  await expect(page.getByText(t.pending.analyze)).toBeVisible();
  await expect(page.getByRole("button", { name: t.analyzePhoto })).toBeDisabled();
  await capture(page, "02-analyzing");
  release();
  await expect(page.getByRole("heading", { name: t.reviewTitle })).toBeVisible();
  await capture(page, "03-structured-results", t.reviewTitle);
  await page.getByLabel("Review decision for " + en.Products.category).selectOption("reject");
  await page.getByLabel("Review decision for " + en.Products.coloursLabel).selectOption("accept");
  const dialog = await reviewAndConfirm(page, "browser-fixture");
  await capture(page, "04-confirmation-dialog", null);
  await dialog.getByRole("button", { name: t.applyConfirmation }).click();
  await expect(page.getByText("Confirmed at catalogue revision " + product.revision + ".")).toBeVisible();
  await page.getByRole("button", { name: t.generate }).click();
  await expect(page.getByText(t.embeddingStates.current, { exact: true })).toBeVisible();
  await capture(page, "05-current-intelligence", t.intelligenceTitle);

  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await theme(page, "dark");
  await fits(page, 768);
  await capture(page, "06-dark-tablet");
  await theme(page, "light");
  await theme(page, "system");
  await fits(page, 375);
  await capture(page, "07-dark-mobile");
  for (const [currentMenu, language, catalogue, file] of [
    [en.Navigation.language, "සිංහල", si, "08-sinhala-mobile"],
    [si.Navigation.language, "தமிழ்", ta, "09-tamil-mobile"],
  ] as const) {
    await page.getByRole("button", { name: currentMenu, exact: true }).click();
    await page.getByRole("menuitemradio", { name: language, exact: true }).click();
    await expect(page.getByRole("heading", { name: catalogue.ProductStudio.title })).toBeVisible();
    await fits(page, 375);
    await capture(page, file);
  }
});

test("verifies the unmocked loopback response and deliberate recovery when inference is unavailable", async ({ page }) => {
  test.skip(mode !== "unavailable" && mode !== "all" && mode !== "resource", "Requires a local unavailable-inference run");
  expect((await page.request.get(api + "/ai-embeddings")).status()).toBe(401);
  await enter(page);
  const before = await (await page.request.get(api)).json();
  const unavailableCode = mode === "resource" ? "PROVIDER_UNAVAILABLE" : "SERVICE_UNAVAILABLE";
  const attempts = mode === "resource" ? 1 : 2;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const request = page.waitForResponse((response) => response.url().endsWith("/ai-analyses") && response.request().method() === "POST");
    await page.getByRole("button", { name: t.analyzePhoto, exact: true }).click();
    const response = await request;
    expect(response.status()).toBe(503);
    const { error } = await response.json();
    expect(error.code).toBe(unavailableCode);
    await expect(page.getByRole("region", { name: t.analysisTitle }).getByRole("alert")).toContainText(t.errors.unavailable);
    await expect(page.getByRole("link", { name: t.editManually })).toHaveAttribute("href", productPath + "/edit");
    if (mode === "resource") {
      expect(error.analysis_id).toMatch(/^[a-f0-9-]{36}$/);
      const status = await page.request.get(api + "/ai-analyses/" + error.analysis_id);
      expect(status.status()).toBe(200);
      expect(await status.json()).toMatchObject({ state: "failed", failure: { code: unavailableCode, retryable: true } });
      await expect(page.getByRole("button", { name: t.retryAnalysis, exact: true })).toBeEnabled();
    }
  }
  expect(await (await page.request.get(api)).json()).toEqual(before);
  await capture(page, mode === "resource" ? "worker-resource-unavailable" : "provider-unavailable", t.analysisTitle, "loopback");
});

test("persists genuine analysis and confirms known fictional colours", async ({ page }, testInfo) => {
  const cpu = mode === "cpu";
  test.skip(!cpu && mode !== "live", "Set CEYLON_STUDIO_RUN to cpu or live after qualification");
  await enter(page);
  await capture(page, "01-initial", undefined, "live");
  const before = await (await page.request.get(api)).json() as ProductDetail;
  const timer = Date.now();
  const waiting = page.waitForResponse((response) => response.url().endsWith("/ai-analyses") && response.request().method() === "POST", { timeout: 60_000 })
    .then((response) => ({ response, analysisMs: Date.now() - timer }));
  await page.getByRole("button", { name: t.analyzePhoto }).click();
  await expect(page.getByText(t.pending.analyze)).toBeVisible();
  await capture(page, "02-analyzing", t.analysisTitle, "live");
  const { response, analysisMs } = await waiting;
  const body = await response.json();
  await testInfo.attach("analysis", { body: JSON.stringify({ status: response.status(), ms: analysisMs,
    error: body.error?.code, suggestions: body.suggestions }), contentType: "application/json" });
  expect(response.status(), JSON.stringify(body.error)).toBe(201);
  const actual = body as Analysis;
  expect(actual.image_id).toBe(before.images[1].id);
  expect(actual.model.provider).toBe(cpu ? "local-openclip-cpu-v5" : "local-openclip-hybrid");
  await expect(page.getByRole("heading", { name: t.reviewTitle })).toBeVisible();
  await capture(page, "03-structured-results", t.reviewTitle, "live");
  const known = ["blue", "yellow"];
  const observed = actual.suggestions?.colours.value;
  const matches = JSON.stringify(observed?.slice().sort()) === JSON.stringify(known);
  const colourDecision = matches ? "accept" : "correct";
  await page.getByLabel("Review decision for " + en.Products.coloursLabel).selectOption(colourDecision);
  if (!matches) {
    const correction = page.getByRole("group", { name: "Corrected value for " + en.Products.coloursLabel });
    for (const [colour, label] of Object.entries(en.Products.colours)) {
      const box = correction.getByRole("checkbox", { name: label, exact: true });
      if (!known.includes(colour) && await box.isChecked()) await box.uncheck();
    }
    for (const colour of known) await correction.getByRole("checkbox", {
      name: en.Products.colours[colour as "blue" | "yellow"], exact: true,
    }).check();
  }
  const dialog = await reviewAndConfirm(page, "live");
  expect(await (await page.request.get(api)).json()).toEqual(before);
  await capture(page, "04-confirmation-dialog", null, "live");
  const confirmation = page.waitForResponse((result) => result.url().endsWith("/confirm") && result.request().method() === "POST");
  await dialog.getByRole("button", { name: t.applyConfirmation }).click();
  const confirmed = await confirmation;
  expect(confirmed.status()).toBe(200);
  const { product: replacement } = await confirmed.json();
  const authoritative = await (await page.request.get(api)).json();
  expect(authoritative).toEqual(replacement);
  expect(authoritative).toEqual({ ...before, colours: known, revision: before.revision + 1, updated_at: authoritative.updated_at });
  await expect(page.getByText("Confirmed at catalogue revision " + authoritative.revision + ".")).toBeVisible();
  if (cpu) {
    await page.goto(productPath + "/studio");
    await expect(page.getByText(t.embeddingProfileUnverified)).toBeVisible();
    await expect(page.getByRole("button", { name: t.generate })).toHaveCount(0);
    const status = await page.request.get(api + "/ai-analyses");
    expect(await status.json()).toMatchObject({ latest_analysis: {
      id: actual.id, model: actual.model, review_state: "confirmed", confirmed_revision: authoritative.revision,
    } });
    return;
  }
  const startEmbedding = Date.now();
  const generation = page.waitForResponse((reply) => reply.url().endsWith("/ai-embeddings") && reply.request().method() === "POST", { timeout: 60_000 })
    .then((reply) => ({ reply, embeddingMs: Date.now() - startEmbedding }));
  await page.getByRole("button", { name: t.generate }).click();
  const { reply: generated, embeddingMs } = await generation;
  expect(generated.status()).toBe(201);
  const embeddings = await (await page.request.get(api + "/ai-embeddings")).json();
  expect(embeddings).toMatchObject({ status: "current", product_revision: authoritative.revision,
    embeddings: { analysis_id: actual.id, image_id: actual.image_id } });
  await expect(page.getByText(t.embeddingStates.current, { exact: true })).toBeVisible();
  await capture(page, "05-current-intelligence", t.intelligenceTitle, "live");
  await testInfo.attach("confirmation-and-embedding", { body: JSON.stringify({ decision: colourDecision,
    revisions: [before.revision, authoritative.revision], colours: authoritative.colours,
    embeddingMs, status: embeddings.status }), contentType: "application/json" });
});
