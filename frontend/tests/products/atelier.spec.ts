import { expect, test, type Page } from "@playwright/test";

import en from "../../src/i18n/messages/en.json";
import si from "../../src/i18n/messages/si.json";
import ta from "../../src/i18n/messages/ta.json";

const artifacts = "tests/products/test-results/atelier";
const hero = "/products/" + process.env.CEYLON_ATELIER_HERO_ID;
const heroName = process.env.CEYLON_ATELIER_HERO_NAME!;
const solo = "/products/" + process.env.CEYLON_ATELIER_SOLO_ID;
const widths = [320, 375, 768, 1024, 1440, 1920];

test.skip(!process.env.CEYLON_ATELIER_HERO_ID, "Requires the isolated local atelier catalogue fixtures");

async function signIn(page: Page, owner: "A" | "B") {
  const email = process.env["CEYLON_EDITOR_EMAIL_" + owner];
  const password = process.env.CEYLON_EDITOR_PASSWORD;
  if (!email || !/^editor-verify-[a-f0-9]{32}@example\.test$/.test(email) || !password) throw new Error("Local atelier fixture unavailable.");
  await page.goto("/login");
  try {
    await page.getByLabel(en.Auth.email, { exact: true }).fill(email);
    await page.getByLabel(en.Auth.password, { exact: true }).fill(password);
  } catch { throw new Error("Disposable login fields unavailable."); }
  await page.getByRole("button", { name: en.Auth.login.title, exact: true }).click();
  await expect(page).toHaveURL(/dashboard$/);
}

async function appearance(page: Page, mode: "light" | "dark" | "system") {
  const control = page.getByRole("button", { name: /Appearance/ });
  await expect(control).toBeEnabled();
  await control.click();
  await page.getByRole("menuitemradio", { name: en.Appearance[mode], exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", mode === "system" ? "light" : mode);
}

async function language(page: Page, menu: string, language: string) {
  const control = page.getByRole("button", { name: menu });
  await expect(control).toBeEnabled();
  await control.click();
  await expect(control).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("menuitemradio", { name: language, exact: true }).click();
}

async function fits(page: Page, label: string) {
  const state = await page.locator("html").evaluate((root) => ({
    overflow: root.scrollWidth - root.clientWidth,
    offenders: [...root.querySelectorAll("main *")].filter((node) => node.getBoundingClientRect().right > root.clientWidth + 1)
      .slice(0, 6).map((node) => [node.tagName, node.id, Math.round(node.getBoundingClientRect().right)]),
  }));
  expect(state.overflow, label + " " + JSON.stringify(state.offenders)).toBeLessThanOrEqual(1);
}

async function capture(page: Page, file: string, fromTop = true) {
  if (fromTop) await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.locator("main img").evaluateAll(async (images) => {
    await Promise.all(images.filter((node) => {
      const bounds = node.getBoundingClientRect();
      return bounds.bottom >= 0 && bounds.top < window.innerHeight;
    }).map((node) => (node as HTMLImageElement).decode().catch(() => undefined)));
  });
  await page.screenshot({ path: artifacts + "/" + file + ".png", animations: "disabled",
    style: "nextjs-portal { visibility: hidden; }" });
}

async function contrast(page: Page) {
  const failures = await page.locator(".product-atelier").evaluate((root) => {
    const computed = getComputedStyle(root);
    function luminance(name: string) {
      const token = computed.getPropertyValue("--" + name).trim();
      const value = /^#[0-9a-f]{3}$/i.test(token)
        ? "#" + [...token.slice(1)].map((digit) => digit + digit).join("") : token;
      if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error("Expected a resolved colour for " + name);
      return [1, 3, 5].map((index) => Number.parseInt(value.slice(index, index + 2), 16) / 255)
        .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
        .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
    }
    const pairs: [string, string, number][] = [
      ["foreground", "background", 4.5], ["foreground", "card", 4.5],
      ["muted-foreground", "background", 4.5], ["muted-foreground", "atelier-photo", 4.5],
      ["muted-foreground", "atelier-rail", 4.5], ["primary-foreground", "primary", 4.5],
      ["secondary-foreground", "secondary", 4.5], ["warning", "warning-soft", 4.5],
      ["success", "success-soft", 4.5], ["destructive", "destructive-soft", 4.5],
      ["destructive-foreground", "destructive", 4.5], ["input", "card", 3], ["ring", "background", 3],
    ];
    return pairs.flatMap(([ink, surface, minimum]) => {
      const a = luminance(ink);
      const b = luminance(surface);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      return ratio < minimum ? [ink + " on " + surface + " " + ratio.toFixed(2)] : [];
    });
  });
  expect(failures).toEqual([]);
}

test("populated atelier supports retrieval, URL filters, cursor history, private gallery and multilingual review", async ({ page }) => {
  test.setTimeout(240_000);
  await signIn(page, "A");
  await page.locator("#workspace-sidebar").getByRole("link", { name: en.Workspace.products, exact: true }).click();
  const heading = page.getByRole("heading", { name: en.Products.title });
  await expect(heading).toBeVisible();
  await expect(page.getByRole("link", { name: process.env.CEYLON_ATELIER_LONG_NAME })).toBeVisible();
  await expect(page.getByText("20 products on this page")).toBeVisible();
  await contrast(page);
  await capture(page, "catalogue-desktop-light");

  await page.getByRole("link", { name: en.Products.nextPage }).click();
  await expect(page).toHaveURL(/cursor=/);
  const finalPage = page.getByRole("region", { name: en.Products.collection });
  await expect(finalPage.getByRole("article").first()).toBeVisible();
  const finalCount = await finalPage.getByRole("article").count();
  expect(finalCount).toBeLessThan(20);
  await expect(finalPage.getByText(finalCount + (finalCount === 1 ? " product" : " products") + " on this page")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/products$/);
  await page.goForward();
  await expect(page).toHaveURL(/cursor=/);
  await page.getByRole("link", { name: en.Products.firstPage }).click();
  await expect(page).toHaveURL(/\/products$/);

  const summary = page.getByText(en.Products.filterOptions, { exact: true });
  await summary.press("Enter");
  await expect(page.getByLabel(en.Products.category, { exact: true })).toBeVisible();
  await page.getByRole("searchbox").fill("ÉCHARPE");
  await page.getByLabel(en.Products.category, { exact: true }).selectOption("accessory");
  await page.getByLabel(en.Products.craftType).selectOption("batik");
  await page.getByLabel(en.Products.lifecycle).selectOption("active");
  await page.getByLabel(en.Products.sortLabel).selectOption("oldest");
  await page.getByRole("button", { name: en.Products.apply }).click();
  await expect(page).toHaveURL((url) => Object.entries({
    category: "accessory", craft_type: "batik", status: "active", sort: "oldest",
  }).every(([key, value]) => url.searchParams.get(key) === value));
  await expect(page.getByRole("link", { name: heroName, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Remove Batik filter" })).toBeVisible();
  const queryUrl = page.url();
  await appearance(page, "dark");
  await expect(page).toHaveURL(queryUrl);
  await contrast(page);
  await language(page, en.Navigation.language, "සිංහල");
  await expect(page.getByRole("heading", { name: si.Products.title })).toBeVisible();
  await expect(page).toHaveURL(queryUrl);
  await page.setViewportSize({ width: 768, height: 1000 });
  await fits(page, "Sinhala filters");
  await capture(page, "sinhala-catalogue");
  await page.setViewportSize({ width: 375, height: 915 });
  const large = await page.addStyleTag({ content: ":root { font-size: 200% !important; }" });
  await fits(page, "Sinhala catalogue at 200%");
  await large.evaluate((node) => node.parentNode?.removeChild(node));
  await language(page, si.Navigation.language, "English");
  await expect(heading).toBeVisible();
  await page.getByRole("link", { name: en.Products.clear }).click();
  await expect(page).toHaveURL(/\/products$/);
  await expect(page.getByRole("region", { name: en.Products.collection }).getByRole("article").first()).toBeVisible();

  await capture(page, "catalogue-mobile-dark");
  await appearance(page, "light");
  await capture(page, "catalogue-mobile-light");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await appearance(page, "dark");
  await capture(page, "catalogue-desktop-dark");
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1000 });
    await fits(page, "Catalogue " + width);
  }

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("link", { name: heroName, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(hero + "$"));
  await expect(page.getByRole("heading", { name: heroName })).toBeVisible();
  const gallery = page.getByRole("region", { name: en.Products.gallery });
  const photos = gallery.getByRole("button", { name: /^Show photo/ });
  await expect(photos).toHaveCount(2);
  await photos.nth(0).press("ArrowRight");
  await expect(photos.nth(1)).toBeFocused();
  await expect(photos.nth(1)).toHaveAttribute("aria-pressed", "true");
  const privateImage = await gallery.getByRole("img", { name: /view 2/ }).getAttribute("src");
  const imageUrl = new URL(privateImage!, page.url());
  expect(imageUrl.origin).toBe(new URL(page.url()).origin);
  expect(imageUrl.pathname).toMatch(/^\/api\/products\//);
  const response = await page.request.get(imageUrl.href);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(response.headers()["content-type"]).toBe("image/webp");
  await photos.nth(1).press("Home");
  await capture(page, "detail-desktop-dark");
  await appearance(page, "light");
  await capture(page, "detail-desktop-light");
  await page.setViewportSize({ width: 375, height: 915 });
  await capture(page, "detail-mobile-light");
  await appearance(page, "dark");
  await capture(page, "detail-mobile-dark");
  for (const width of widths) {
    await page.setViewportSize({ width, height: 950 });
    await fits(page, "Detail " + width);
  }

  await page.setViewportSize({ width: 1440, height: 990 });
  await appearance(page, "light");
  await page.getByRole("link", { name: en.ProductEditor.edit, exact: true }).click();
  const editorHeading = page.getByRole("heading", { name: en.ProductEditor.edit });
  await expect(editorHeading).toBeVisible();
  await capture(page, "editing-desktop");
  const photography = page.getByRole("heading", { name: en.ProductEditor.images });
  await photography.evaluate((node) => node.scrollIntoView({ block: "start", behavior: "instant" }));
  await expect(photography).toBeInViewport();
  await capture(page, "image-management", false);

  await page.goto("/products/new");
  await expect(page.getByRole("heading", { name: en.ProductEditor.add })).toBeVisible();
  await capture(page, "creation-desktop");
  await page.setViewportSize({ width: 375, height: 915 });
  await capture(page, "creation-mobile");
  await page.getByLabel(en.ProductEditor.name).fill("கைத்தறித் துணி · බතික්");
  await language(page, en.Navigation.language, "தமிழ்");
  await expect(page.getByLabel(ta.ProductEditor.name)).toHaveValue("கைத்தறித் துணி · බතික්");
  await capture(page, "tamil-editor");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const enlarged = await page.addStyleTag({ content: ":root { font-size: 200% !important; }" });
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 950 });
    await fits(page, "Tamil editor at 200% " + width);
  }
  await enlarged.evaluate((node) => node.parentNode?.removeChild(node));
});

test("a single authorized product retains its intended editorial column width", async ({ page }) => {
  await signIn(page, "B");
  await page.goto("/products");
  const list = page.getByRole("region", { name: en.Products.collection });
  await expect(list.getByRole("article")).toHaveCount(1);
  const card = await list.getByRole("article").boundingBox();
  const collection = await list.boundingBox();
  expect(card!.width).toBeLessThan(collection!.width / 2);
  await capture(page, "catalogue-single-desktop");
  await page.getByRole("link", { name: "Cinnamon Border Textile" }).click();
  await expect(page).toHaveURL(new RegExp(solo + "$"));
});
