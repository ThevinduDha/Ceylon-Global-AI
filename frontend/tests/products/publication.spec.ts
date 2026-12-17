import { expect, test, type Page } from "@playwright/test";

import en from "../../src/i18n/messages/en.json";
import si from "../../src/i18n/messages/si.json";
import ta from "../../src/i18n/messages/ta.json";

const phase = process.env.CEYLON_SHOWCASE_PHASE;
test.skip(!phase, "Requires isolated local publication fixtures");
const directory = "tests/products/test-results/publication";
const slug = process.env.CEYLON_SHOWCASE_SLUG ?? "";
const path = "/showcase/" + slug;
const t = en.Publication;

async function capture(page: Page, name: string, fullPage = true) {
  const images = page.locator("main img");
  await images.evaluateAll(async (items) => {
    await Promise.all(items.map(async (item) => {
      const image = item as HTMLImageElement;
      image.loading = "eager";
      await image.decode();
    }));
  });
  await page.screenshot({ path: directory + "/" + name + ".png", fullPage,
    animations: "disabled", style: "nextjs-portal { visibility: hidden; }" });
}

async function signIn(page: Page) {
  const email = process.env.CEYLON_SHOWCASE_EMAIL ?? "";
  const password = process.env.CEYLON_SHOWCASE_PASSWORD ?? "";
  if (!/^publication-verify-[0-9a-f]{32}@example\.test$/.test(email) || !password) throw new Error("Isolated owner required");
  await page.goto("/login");
  await page.getByLabel(en.Auth.email, { exact: true }).fill(email);
  await page.getByLabel(en.Auth.password, { exact: true }).fill(password);
  await page.getByRole("button", { name: en.Auth.login.title, exact: true }).click();
  await expect(page).toHaveURL(/dashboard$/);
}

test("owner approves the exact saved portrait collection and copies the live public link", async ({ page, browser }) => {
  test.skip(phase !== "publish");
  const anonymous = await browser.newContext();
  try {
    const buyer = await anonymous.newPage();
    const before = await buyer.goto(path);
    expect(before?.status()).toBe(404);
    expect(before?.headers()["cache-control"]).toContain("no-store");
    await expect(buyer.getByRole("heading", { name: en.Showcase.unavailable })).toBeVisible();
    await signIn(page);
    await page.goto("/portfolio");
    await expect(page.getByRole("link", { name: t.review })).toBeVisible();
    await capture(page, "publication-controls");
    await page.getByRole("link", { name: t.review }).click();
    await expect(page.getByRole("heading", { name: t.approval })).toBeVisible();
    await expect(page.locator(".showcase-hero")).toHaveAttribute("data-cover", "upright");
    await capture(page, "exact-preview");
    await page.getByRole("button", { name: t.approve }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await capture(page, "exact-preview-approval", false);
    await dialog.getByRole("button", { name: t.approve }).click();
    await expect(page).toHaveURL(/\/portfolio$/);
    await expect(page.getByRole("link", { name: t.view })).toHaveAttribute("href", path);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByRole("button", { name: t.copy }).click();
    await expect(page.getByText(t.copied)).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL(path, page.url()).href);
    await capture(page, "published-management");
    const response = await buyer.reload();
    expect(response?.status()).toBe(200);
    expect(response?.headers()["cache-control"]).toContain("no-store");
    expect(response?.headers()["x-robots-tag"]).toContain("noindex");
    await expect(buyer.locator(".showcase-grid")).toHaveAttribute("data-single", "true");
    await expect(buyer.locator(".showcase-cover img")).toHaveJSProperty("complete", true);
    expect(await buyer.locator(".showcase-cover img").evaluate((img: HTMLImageElement) =>
      img.naturalHeight > img.naturalWidth)).toBe(true);
    expect(await buyer.content()).not.toMatch(/4921\.37|production_cost|object_key|owner_profile_id|access_token/);
    await buyer.setViewportSize({ width: 1440, height: 1000 });
    await capture(buyer, "single-product-portrait");
  } finally { await anonymous.close(); }
});

test("anonymous buyers see the multi-product catalogue across locales, themes and viewport sizes", async ({ page }) => {
  test.skip(phase !== "multi");
  expect((await page.goto(path))?.status()).toBe(200);
  await expect(page.locator(".showcase-grid li")).toHaveCount(Number(process.env.CEYLON_SHOWCASE_ITEMS ?? 3));
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex.*nofollow/);
  const image = page.locator(".showcase-cover img");
  await expect(image).toHaveAttribute("src", /^\/api\/public\/portfolios\/artisan-/);
  const photo = await page.request.get((await image.getAttribute("src"))!);
  expect(photo.status()).toBe(200);
  expect(photo.headers()["content-type"]).toBe("image/webp");
  expect(photo.headers()["cache-control"]).toBe("no-store");
  for (const width of [320, 375, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(await page.locator("html").evaluate((html) => html.scrollWidth - html.clientWidth)).toBeLessThanOrEqual(1);
    expect(await image.evaluate((img) => img.getBoundingClientRect().width <= innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await capture(page, "showcase-desktop-light-multi");
  const appearance = page.getByRole("button", { name: /appearance|system/i });
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: en.Navigation.language })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(appearance).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitemradio", { name: en.Appearance.dark, exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await capture(page, "showcase-desktop-dark");
  await page.setViewportSize({ width: 375, height: 850 });
  await capture(page, "showcase-mobile");
  const title = await page.locator(".showcase-heading h1").textContent();
  for (const [locale, language, collection] of [
    ["si", "සිංහල", si.Showcase.collection], ["ta", "தமிழ்", ta.Showcase.collection],
  ]) {
    await page.getByRole("button", { name: locale === "si" ? en.Navigation.language : si.Navigation.language }).click();
    await page.getByRole("menuitemradio", { name: language, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("heading", { name: collection })).toBeVisible();
    expect(await page.locator(".showcase-heading h1").textContent()).toBe(title);
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    expect(await page.locator("html").evaluate((html) => html.scrollWidth - html.clientWidth)).toBeLessThanOrEqual(1);
    await capture(page, "showcase-" + locale + "-200");
  }
});

test("unpublication confirmation withdraws the page and previously approved image URL", async ({ page, browser }) => {
  test.skip(phase !== "unpublish");
  const anonymous = await browser.newContext();
  try {
    const buyer = await anonymous.newPage();
    expect((await buyer.goto(path))?.status()).toBe(200);
    const asset = (await buyer.locator(".showcase-cover img").getAttribute("src"))!;
    await buyer.goto("/showcase/artisan-0000000000000000");
    await signIn(page);
    await page.goto("/portfolio");
    await page.getByRole("button", { name: t.unpublish, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(t.unpublishConfirm);
    await dialog.getByRole("button", { name: t.unpublish, exact: true }).click();
    await expect(page.getByText(t.unpublishedNow)).toBeVisible();
    await buyer.goBack();
    await expect(buyer.getByRole("heading", { name: en.Showcase.unavailable })).toBeVisible();
    const missing = await buyer.reload();
    expect(missing?.status()).toBe(404);
    await expect(buyer.getByRole("heading", { name: en.Showcase.unavailable })).toBeVisible();
    expect((await buyer.request.get(asset)).status()).toBe(404);
    await capture(buyer, "showcase-unavailable");
  } finally { await anonymous.close(); }
});
