import { expect, test, type Page } from "@playwright/test";
import en from "../../src/i18n/messages/en.json";
import si from "../../src/i18n/messages/si.json";
import ta from "../../src/i18n/messages/ta.json";

const artifact = process.env.CEYLON_EDITOR_ARTIFACTS ?? "tests/products/test-results/editor";
const e = en.ProductEditor;
const name = "Handwoven Indigo · බතික් · கைத்தறி";
const revisedName = name + " 02";
const privateResponse = /sb_secret_[A-Za-z0-9_-]{16,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}|\/storage\/v1|object_key/i;

test.skip(!process.env.CEYLON_EDITOR_EMAIL_A, "Requires the isolated local editor fixtures");

async function signIn(page: Page, owner: "A" | "B") {
  const email = process.env["CEYLON_EDITOR_EMAIL_" + owner];
  const password = process.env.CEYLON_EDITOR_PASSWORD;
  if (!email || !/^editor-verify-[a-f0-9]{32}@example\.test$/.test(email) || !password) throw new Error("Local editor fixture unavailable.");
  await page.goto("/login");
  try {
    await page.getByLabel(en.Auth.email, { exact: true }).fill(email);
    await page.getByLabel(en.Auth.password, { exact: true }).fill(password);
  } catch {
    throw new Error("The local disposable login fields were unavailable.");
  }
  await page.getByRole("button", { name: en.Auth.login.title, exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function capture(page: Page, file: string) {
  await page.screenshot({ path: artifact + "/" + file + ".png", animations: "disabled", style: "nextjs-portal { visibility: hidden; }" });
}

async function fits(page: Page) {
  const layout = await page.locator("html").evaluate((root) => ({
    overflow: root.scrollWidth - root.clientWidth,
    offenders: [...root.querySelectorAll("main *")].filter((node) => node.getBoundingClientRect().right > root.clientWidth + 1)
      .slice(0, 8).map((node) => [node.tagName, node.id, node.getBoundingClientRect().right]),
  }));
  expect(layout.overflow, JSON.stringify(layout.offenders)).toBeLessThanOrEqual(1);
}

test("two owners manage a private draft across retries, concurrent edits, image operations and lifecycle changes", async ({ browser, page }) => {
  test.setTimeout(240_000);
  await page.goto("/products/new");
  await expect(page).toHaveURL(/\/login$/);
  await signIn(page, "A");
  const activeProducts = page.locator("#workspace-sidebar").getByRole("link", { name: en.Workspace.products, exact: true });
  await activeProducts.click();
  await expect(page).toHaveURL(/\/products$/);
  await expect(activeProducts).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#workspace-sidebar").getByRole("link", { name: en.Workspace.portfolio, exact: true })).toHaveAttribute("href", "/portfolio");
  await page.getByRole("link", { name: e.add }).first().click();
  await expect(page.getByRole("heading", { name: e.add })).toBeVisible();
  await expect(activeProducts).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: e.saveDraft }).click();
  await expect(page.getByLabel(e.name)).toBeFocused();
  await page.getByLabel(e.name).fill(name);
  await page.getByLabel(e.category).selectOption("accessory");
  await page.getByLabel(en.Products.craftType).selectOption("handloom");
  await page.getByLabel(en.Products.sellingPrice).fill("999999999.99");
  await page.getByLabel(en.Products.productionCost).fill("0");
  await page.getByLabel(e.currency).selectOption("LKR");
  await page.getByLabel(en.Products.technique).selectOption("hand_weaving");
  await page.getByLabel("Cotton", { exact: true }).check();

  const creationKeys: (string | undefined)[] = [];
  const startDraft = "**/api/products";
  await page.route(startDraft, async (route) => {
    if (route.request().method() !== "POST") { await route.continue(); return; }
    creationKeys.push(route.request().headers()["idempotency-key"]);
    if (creationKeys.length === 1) {
      const response = await route.fetch({ maxRetries: 0 });
      expect(response.status()).toBe(201);
      await route.abort();
    } else await route.continue();
  });
  await page.getByRole("button", { name: e.saveDraft }).click();
  await expect(page.getByRole("button", { name: e.retrySame })).toBeVisible();
  await page.getByRole("button", { name: e.retrySame }).click();
  await expect(page).toHaveURL(/\/products\/[a-f0-9-]+\/edit#product-images$/);
  await expect(page.getByLabel(e.name)).toHaveValue(name);
  expect(creationKeys).toHaveLength(2);
  expect(creationKeys[0]).toBeTruthy();
  expect(creationKeys[1]).toBe(creationKeys[0]);
  const productUrl = new URL(page.url()).pathname.replace(/\/edit$/, "");
  const api = "/api" + productUrl;
  const restored = await page.request.get(api);
  const first = await restored.json();
  expect(restored.headers()["cache-control"]).toContain("no-store");
  expect(JSON.stringify(first)).not.toMatch(privateResponse);
  expect(first).toMatchObject({ status: "draft", selling_price: "999999999.99", production_cost: "0.00", materials: ["cotton"] });

  // A second tab makes a real version change while the editor retains its original draft.
  const sameOrigin = { Origin: "http://localhost:3000" };
  const updated = await page.request.put(api, { headers: sameOrigin, data: {
    product: { name: name + " saved elsewhere", category: "accessory", craft_type: "handloom",
      selling_price: "999999999.99", production_cost: "0.00", currency: "LKR", materials: ["cotton"], production_technique: "hand_weaving" },
    expected_revision: first.revision,
  } });
  expect(updated.status()).toBe(200);
  await page.getByLabel(e.name).fill(revisedName);
  await page.getByLabel(en.Products.productionCost).clear();
  await page.getByRole("button", { name: e.save, exact: true }).click();
  await expect(page.getByRole("heading", { name: e.conflictTitle })).toBeVisible();
  await expect(page.getByLabel(e.name)).toHaveValue(revisedName);
  await page.getByRole("button", { name: e.keepDraft }).click();
  await page.getByRole("button", { name: e.save, exact: true }).click();
  await expect(page.getByText(e.saved)).toBeVisible();
  expect(await (await page.request.get(api)).json()).toMatchObject({ name: revisedName, production_cost: null });

  async function upload(file: number, alternative: string, replace = false) {
    const input = page.locator("#product-image-file");
    await input.setInputFiles(artifact + "/sample-" + file + ".png");
    await expect(page.getByRole("img", { name: e.preview })).toBeVisible();
    const form = input.locator("..");
    await form.getByLabel(e.alt).fill(alternative);
    const finished = page.waitForResponse((response) => response.url().includes(api + "/images") &&
      response.request().method() === (replace ? "PUT" : "POST"));
    await form.getByRole("button", { name: replace ? e.replace : e.upload, exact: true }).click();
    const response = await finished;
    expect(response.status()).toBe(replace ? 200 : 201);
    expect(response.headers()["cache-control"]).toContain("no-store");
    const result = await response.json();
    expect(JSON.stringify(result)).not.toMatch(privateResponse);
    await expect(page.getByText(replace ? e.replaceDone : e.uploadDone)).toBeVisible();
    return result.image_id as string;
  }
  const oldImage = await upload(1, "Indigo sample");
  const second = await upload(2, "Ochre sample");
  const makePrimary = page.getByRole("button", { name: "Make photo 2 primary" });
  await makePrimary.focus();
  await makePrimary.press("Enter");
  await expect(page.getByText(e.orderDone)).toBeVisible();
  expect((await (await page.request.get(api)).json()).primary_image.id).toBe(second);
  await page.getByRole("button", { name: "Move photo 1 later" }).click();
  await expect(page.getByText(e.orderDone)).toBeVisible();
  expect((await (await page.request.get(api)).json()).primary_image.id).toBe(oldImage);
  await page.getByRole("button", { name: "Replace photo 1" }).click();
  await expect(page.getByRole("img", { name: "Indigo sample" })).toBeVisible();
  const image = await upload(3, "Replacement sample", true);
  const readHref = api + "/images/" + image;
  const photo = await page.request.get(readHref);
  expect(photo.ok()).toBeTruthy();
  expect(photo.headers()["content-type"]).toBe("image/webp");
  expect(photo.headers()["cache-control"]).toContain("no-store");
  expect((await page.request.get(api + "/images/" + oldImage)).status()).toBe(404);

  await page.getByRole("button", { name: "Remove photo 2" }).click();
  const remove = page.getByRole("dialog", { name: e.removeTitle });
  await expect(remove.getByRole("button", { name: e.cancel })).toBeFocused();
  await remove.getByRole("button", { name: e.remove }).click();
  await expect(page.getByText(e.removeDone)).toBeVisible();
  expect((await page.request.get(api + "/images/" + second)).status()).toBe(404);
  await upload(1, "Indigo detail");

  const other = await browser.newContext();
  try {
    const b = await other.newPage();
    await signIn(b, "B");
    const foreign = await b.request.put(api, { headers: sameOrigin, data: {
      expected_revision: first.revision, product: { name: "Foreign change", category: "accessory", craft_type: "handloom" },
    } });
    expect(foreign.status()).toBe(404);
    expect(await foreign.json()).toEqual({ error: { code: "RESOURCE_NOT_FOUND" } });
    expect((await b.request.delete(readHref + "?expected_revision=1", { headers: sameOrigin })).status()).toBe(404);
    expect((await b.request.get(readHref)).status()).toBe(404);
    await b.goto(productUrl + "/edit");
    await expect(b.getByText(en.Products.missing)).toBeVisible();
  } finally {
    await other.close();
  }

  await page.goto(productUrl);
  async function transition(target: keyof typeof e.lifecycle) {
    const label = e.lifecycle[target];
    await page.getByRole("button", { name: label, exact: true }).click();
    await page.getByRole("dialog", { name: label }).getByRole("button", { name: label }).click();
    await expect(page.getByText(en.Products.status[target], { exact: true })).toBeVisible();
  }
  await transition("active");
  await expect(page.getByRole("button", { name: e.lifecycle.draft })).toHaveCount(0);
  await transition("archived");
  await expect(page.getByRole("link", { name: e.edit })).toHaveCount(0);
  await page.goto(productUrl + "/edit");
  await expect(page).toHaveURL(new RegExp(productUrl + "$"));
  await transition("draft");
  await page.getByRole("link", { name: e.manageImages }).click();
  await expect(page).toHaveURL(/\/edit#product-images$/);
  await reviewLayout(page, productUrl);
});

async function reviewLayout(page: Page, productUrl: string) {
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 950 });
    await fits(page);
  }
  await page.setViewportSize({ width: 375, height: 920 });
  await expect(page.getByRole("button", { name: en.Navigation.open })).toBeVisible();
  await page.getByRole("button", { name: en.Navigation.open }).click();
  const mobileProducts = page.getByRole("dialog").getByRole("link", { name: en.Workspace.products });
  await expect(mobileProducts).toHaveAttribute("aria-current", "page");
  await mobileProducts.press("Enter");
  await expect(page).toHaveURL(/\/products$/);
  await page.goto(productUrl + "/edit#product-images");
  await expect(page.getByRole("button", { name: /Appearance/ })).toBeEnabled();

  await page.getByRole("button", { name: /Appearance/ }).click();
  await page.getByRole("menuitemradio", { name: en.Appearance.dark, exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("heading", { name: e.images }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("heading", { name: e.images })).toBeInViewport();
  await capture(page, "images-mobile-dark");
  await page.getByRole("button", { name: /Appearance/ }).click();
  await page.getByRole("menuitemradio", { name: en.Appearance.system, exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => window.scrollTo(0, 0));
  const current = await page.getByLabel(e.name).inputValue();
  await page.getByLabel(e.name).fill(current + " · unsaved");
  async function language(label: string, option: string) {
    const button = page.getByRole("button", { name: label });
    await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await page.getByRole("menuitemradio", { name: option }).click();
  }
  await language(en.Navigation.language, "සිංහල");
  await expect(page.getByLabel(si.ProductEditor.name)).toHaveValue(current + " · unsaved");
  const enlarged = await page.addStyleTag({ content: ":root { font-size: 200% !important; }" });
  await fits(page);
  await capture(page, "edit-sinhala-200");
  await language(si.Navigation.language, "தமிழ்");
  await expect(page.getByLabel(ta.ProductEditor.name)).toHaveValue(current + " · unsaved");
  await fits(page);
  await capture(page, "edit-tamil-mobile");
  await language(ta.Navigation.language, "English");
  await enlarged.evaluate((style) => style.parentNode?.removeChild(style));
  await page.getByLabel(e.name).fill(current);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture(page, "edit-desktop-light");
  await page.goto("/products/new");
  await expect(page.getByRole("heading", { name: e.add })).toBeVisible();
  await capture(page, "new-desktop-light");
}
