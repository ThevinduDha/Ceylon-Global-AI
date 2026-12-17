import { expect, test, type Page } from "@playwright/test";
import en from "../../src/i18n/messages/en.json";
import si from "../../src/i18n/messages/si.json";
import ta from "../../src/i18n/messages/ta.json";

const artifacts = "tests/products/test-results/visual";
const details = "/products/" + process.env.CEYLON_PRODUCTS_HERO_ID;
const media = "/api" + details + "/images/" + process.env.CEYLON_PRODUCTS_IMAGE_ID;
const archived = "/products/" + process.env.CEYLON_PRODUCTS_ARCHIVED_ID;
const title = process.env.CEYLON_PRODUCTS_HERO_NAME!;
const longName = process.env.CEYLON_PRODUCTS_LONG_NAME!;
const secretPattern = /sb_secret_[A-Za-z0-9_-]{16,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}|\/storage\/v1|object_key/i;

async function signIn(page: Page, owner: "A" | "B") {
  const email = process.env["CEYLON_PRODUCTS_EMAIL_" + owner];
  const password = process.env.CEYLON_PRODUCTS_PASSWORD;
  if (!email || !/^product-verify-[a-f0-9]{32}@example\.test$/.test(email) || !password) {
    throw new Error("The exact local disposable fixture is unavailable.");
  }
  await page.goto("/login");
  try {
    await page.getByLabel(en.Auth.email, { exact: true }).fill(email);
    await page.getByLabel(en.Auth.password, { exact: true }).fill(password);
  } catch {
    throw new Error("The private login fields were unavailable.");
  }
  await page.getByRole("button", { name: en.Auth.login.title, exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function theme(page: Page, mode: "light" | "dark" | "system") {
  await page.getByRole("button", { name: /Appearance/ }).click();
  await page.getByRole("menuitemradio", { name: en.Appearance[mode], exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", mode === "system" ? "light" : mode);
}

async function language(page: Page, current: typeof en.Navigation.language, appearance: string, option: string) {
  await expect(page.getByRole("button", { name: new RegExp(appearance) })).toBeEnabled();
  const trigger = page.getByRole("button", { name: current });
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("menuitemradio", { name: option }).click();
}

async function fits(page: Page) {
  const overflow = await page.locator("html").evaluate((root) => root.scrollWidth - root.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function capture(page: Page, name: string) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator("main img").evaluateAll(async (images) => {
    await Promise.all(images.filter((image) => image.getBoundingClientRect().top < window.innerHeight)
      .map((image) => (image as HTMLImageElement).decode().catch(() => undefined)));
  });
  await page.screenshot({ path: artifacts + "/" + name + ".png", animations: "disabled",
    style: "nextjs-portal { visibility: hidden; }" });
}

test("protected catalogue, filters, detail and private gallery with Owner A", async ({ page }) => {
  await page.goto("/products");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto(details);
  await expect(page).toHaveURL(/\/login$/);
  const anonymous = await page.request.get(media);
  expect(anonymous.status()).toBe(401);
  expect(anonymous.headers()["cache-control"]).toContain("no-store");

  await signIn(page, "A");
  const listing = await page.goto("/products");
  expect(listing?.headers()["cache-control"]).toContain("no-store");
  expect(await listing?.text()).not.toMatch(secretPattern);
  const name = page.getByRole("heading", { name: en.Products.title });
  await expect(name).toBeVisible();
  await expect(page.getByRole("link", { name: longName })).toBeVisible();
  const sidebar = page.locator("#workspace-sidebar");
  await expect(sidebar.getByRole("link", { name: en.Workspace.overview })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: en.Workspace.products, exact: true })).toHaveAttribute("aria-current", "page");
  await expect(sidebar.getByRole("link", { name: en.Workspace.portfolio, exact: true })).toHaveAttribute("href", "/portfolio");

  await page.getByRole("link", { name: en.Products.nextPage }).click();
  await expect(page).toHaveURL(/cursor=/);
  await expect(page.getByText("1 product on this page")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/products$/);
  await expect(page.getByText("20 products on this page")).toBeVisible();

  await page.getByRole("searchbox").fill("ÉCHARPE");
  await page.getByText(en.Products.filterOptions, { exact: true }).click();
  await page.getByLabel(en.Products.category, { exact: true }).selectOption("accessory");
  await page.getByLabel(en.Products.lifecycle).selectOption("active");
  await page.getByLabel(en.Products.sortLabel).selectOption("oldest");
  await page.getByRole("button", { name: en.Products.apply }).click();
  await expect(page).toHaveURL((url) => Object.entries({
    category: "accessory", status: "active", sort: "oldest",
  }).every(([key, value]) => url.searchParams.get(key) === value));
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await expect(page.getByText("1 product on this page")).toBeVisible();
  await expect(page.getByRole("link", { name: en.Products.nextPage })).toHaveCount(0);

  const filtered = new URL(page.url()).search;
  await language(page, en.Navigation.language, en.Appearance.label, "සිංහල");
  await expect(page.getByRole("heading", { name: si.Products.title })).toBeVisible();
  expect(new URL(page.url()).search).toBe(filtered);
  await language(page, si.Navigation.language, si.Appearance.label, "தமிழ்");
  await expect(page.getByRole("heading", { name: ta.Products.title })).toBeVisible();
  expect(new URL(page.url()).search).toBe(filtered);
  await language(page, ta.Navigation.language, ta.Appearance.label, "English");
  await expect(name).toBeVisible();
  await theme(page, "dark");
  expect(new URL(page.url()).search).toBe(filtered);
  await theme(page, "system");

  await page.getByRole("link", { name: title }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByRole("link", { name: en.Products.back })).toHaveAttribute("href", /q=.*category=accessory.*status=active/);
  const gallery = page.getByRole("region", { name: en.Products.gallery });
  const first = gallery.getByRole("button", { name: "Show photo 1" });
  const second = gallery.getByRole("button", { name: "Show photo 2" });
  const mediaResponse = await page.request.get(media);
  expect(mediaResponse.status()).toBe(200);
  expect(mediaResponse.headers()["content-type"]).toBe("image/webp");
  expect(mediaResponse.headers()["cache-control"]).toBe("private, no-store");
  expect(mediaResponse.headers()["x-content-type-options"]).toBe("nosniff");
  expect(mediaResponse.headers()["authorization"]).toBeUndefined();
  expect((await mediaResponse.body()).subarray(8, 12).toString("ascii")).toBe("WEBP");
  await expect(gallery.getByRole("img")).toBeVisible();
  await expect.poll(() => gallery.getByRole("img").evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await first.focus();
  await page.keyboard.press("ArrowRight");
  await expect(second).toBeFocused();
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await expect(gallery.getByText("Photo 2 of 2")).toBeVisible();
  await page.keyboard.press("Home");
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/LKR\s*0\.00/)).toBeVisible();
  await expect(page.getByText("Not recorded").first()).toBeVisible();

  await page.goto("/products?q=%E0%B6%B6%E0%B6%AD%E0%B7%92%E0%B6%9A%E0%B7%8A");
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await page.goto("/products?q=" + encodeURIComponent("கைத்தறி"));
  await expect(page.getByRole("link", { name: longName })).toBeVisible();
  await page.goto("/products?q=unmatched-synthetic");
  await expect(page.getByText(en.Products.noMatches)).toBeVisible();
  await page.goto("/products?status=archived");
  await page.getByRole("link", { name: "Archived trial weave" }).click();
  await expect(page).toHaveURL(new RegExp(archived));
  await expect(page.getByRole("heading", { name: "Archived trial weave" })).toBeVisible();

  await page.getByRole("button", { name: en.Workspace.accountMenu }).click();
  await page.getByRole("menuitem", { name: en.Account.logout }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/products");
  await expect(page).toHaveURL(/\/login$/);
});

test("visual catalogue and detail at representative widths, locales and text sizes", async ({ page }) => {
  await signIn(page, "A");
  const name = page.getByRole("heading", { name: en.Products.title });

  for (const [width, mode, label] of [[1440, "light", "desktop-light"], [1440, "dark", "desktop-dark"], [375, "light", "mobile-light"], [375, "dark", "mobile-dark"]] as const) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/products");
    await expect(name).toBeVisible();
    await theme(page, mode);
    await fits(page);
    await capture(page, "listing-" + label);
    await page.goto(details);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await fits(page);
    await capture(page, "detail-" + label);
  }
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/products");
    await expect(page.getByRole("link", { name: longName })).toBeVisible();
    await fits(page);
    await page.locator("html").evaluate((element) => { element.style.fontSize = "200%"; });
    await fits(page);
    await expect(page.getByRole("button", { name: en.Products.apply })).toBeVisible();
    await page.goto(details);
    await page.locator("html").evaluate((element) => { element.style.fontSize = "200%"; });
    await fits(page);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }

  await page.setViewportSize({ width: 768, height: 1000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/products");
  await theme(page, "light");
  await language(page, en.Navigation.language, en.Appearance.label, "සිංහල");
  await expect(page.getByRole("heading", { name: si.Products.title })).toBeVisible();
  await fits(page);
  await capture(page, "listing-sinhala");
  await language(page, si.Navigation.language, si.Appearance.label, "தமிழ்");
  await expect(page.getByRole("heading", { name: ta.Products.title })).toBeVisible();
  await fits(page);
  await capture(page, "listing-tamil");
  await language(page, ta.Navigation.language, ta.Appearance.label, "English");
  await expect(name).toBeVisible();

  await page.getByRole("button", { name: en.Workspace.accountMenu }).click();
  await page.getByRole("menuitem", { name: en.Account.logout }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/products");
  await expect(page).toHaveURL(/\/login$/);
});

test("Owner B sees an empty catalogue and the same denial for foreign and absent products", async ({ page }) => {
  await signIn(page, "B");
  await page.goto("/products");
  await expect(page.getByText(en.Products.empty)).toBeVisible();
  await capture(page, "empty-catalogue");
  const foreign = await page.goto(details);
  expect(foreign?.status()).toBe(404);
  await expect(page.getByText(en.Products.missing)).toBeVisible();
  await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
  const absent = await page.goto("/products/00000000-0000-0000-0000-000000000001");
  expect(absent?.status()).toBe(foreign?.status());
  await expect(page.getByText(en.Products.missing)).toBeVisible();
  const image = await page.request.get(media);
  expect(image.status()).toBe(404);
  expect(image.headers()["cache-control"]).toContain("no-store");
  expect(await image.text()).toBe("");
});
