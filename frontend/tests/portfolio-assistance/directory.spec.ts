import { readFile } from "node:fs/promises";
import { expect, test } from "next/experimental/testmode/playwright";
import en from "../../src/i18n/messages/en.json";
import si from "../../src/i18n/messages/si.json";
import ta from "../../src/i18n/messages/ta.json";

const slug = "artisan-1234567890abcdef";
const image = { asset_id: "10000000-0000-4000-8000-000000000001", width: 640, height: 480, alt_text: "Fixture scarf" };
const card = {
  slug, business_name: "Fixture Atelier", introduction: "We make batik textiles.",
  cover_image: image, products: [{ name: "Fixture scarf", category: "accessory" }],
  categories: ["accessory"], crafts: ["batik"],
};

function json(body: unknown) {
  const serialized = JSON.stringify(body);
  return new Response(serialized, { headers: {
    "Content-Type": "application/json", "Content-Length": String(Buffer.byteLength(serialized)),
  } });
}

test("controlled public directory searches, filters, pages and opens a showcase", async ({ next, page }) => {
  let listed = false;
  let query = "";
  next.onFetch((request) => {
    const url = new URL(request.url);
    if (url.origin !== "http://127.0.0.1:8000") return undefined;
    if (url.pathname === "/public/artisans") {
      query = url.searchParams.toString();
      const match = listed && url.searchParams.get("category") !== "apparel";
      return json({ items: match ? [card] : [], next_page: match && !url.searchParams.has("page") ? 2 : null });
    }
    if (url.pathname === "/public/portfolios/" + slug) {
      return json({
        slug, business_name: card.business_name, introduction: card.introduction, cover_image: image,
        title: "Collection", items: [{ ...card.products[0], description: null, craft_type: "batik", image }],
        contact: { website: "https://example.test/collection" },
      });
    }
  });
  await page.route("**/api/public/portfolios/**/images/**", (route) => route.abort());
  await page.goto("/artisans");
  await expect(page.getByText(en.Directory.empty)).toBeVisible();
  listed = true;
  const coverRequest = page.waitForRequest((request) => new URL(request.url()).pathname ===
    "/api/public/portfolios/" + slug + "/images/" + image.asset_id);
  await page.reload();
  await coverRequest;
  await expect(page.getByText(en.Products.imageUnavailable)).toBeVisible();
  await page.getByRole("searchbox").fill("Fixture");
  await page.getByLabel(en.Directory.category, { exact: true }).selectOption("accessory");
  await page.getByLabel(en.Directory.craft, { exact: true }).selectOption("batik");
  await page.getByRole("button", { name: en.Directory.apply }).click();
  await expect(page.getByText("Fixture scarf", { exact: false })).toBeVisible();
  expect(query).toBe("q=Fixture&category=accessory&craft=batik");
  await page.getByRole("link", { name: en.Directory.next }).click();
  await expect(page.getByRole("link", { name: en.Directory.previous })).toBeVisible();
  expect(query).toContain("page=2");
  await page.getByLabel(en.Directory.category, { exact: true }).selectOption("apparel");
  await page.getByRole("button", { name: en.Directory.apply }).click();
  await expect(page.getByText(en.Directory.empty)).toBeVisible();
  await page.getByRole("link", { name: en.Directory.reset }).click();
  await page.getByRole("link", { name: card.business_name }).click();
  await expect(page.getByRole("link", { name: en.Showcase.contact.website, exact: true }))
    .toHaveAttribute("href", "https://example.test/collection");
  listed = false;
  await page.goto("/artisans");
  await expect(page.getByText(en.Directory.empty)).toBeVisible();
});

for (const [locale, messages] of [["en", en], ["si", si], ["ta", ta]] as const) {
  test(`controlled public journey reflows in ${locale} across themes and widths`, async ({ next, page, context, baseURL }) => {
    await context.addCookies([{ name: "ceylon-locale", value: locale, url: baseURL! }]);
    const featured = { ...image, width: 1893, height: 831 };
    const entries = [
      { card: { ...card, cover_image: featured }, photo: "luxury-batik" },
      { card: { ...card, slug: "artisan-1234567890abcde1", business_name: "Fixture Handloom Studio",
        introduction: "We weave textiles by hand.", crafts: ["handloom"],
        cover_image: { ...image, width: 1672, height: 941, alt_text: "Fixture handloom textile" } }, photo: "premium-handloom" },
      { card: { ...card, slug: "artisan-1234567890abcde2", business_name: "Fixture Textile Workshop",
        introduction: "We make handmade textiles.", crafts: ["handloom"],
        cover_image: { ...image, width: 1586, height: 992, alt_text: "Fixture handmade textile" } }, photo: "royal-product-showcase" },
    ];
    next.onFetch((request) => {
      const path = new URL(request.url).pathname;
      if (path === "/public/artisans") return json({ items: entries.map((entry) => entry.card), next_page: null });
      if (path === "/public/portfolios/" + slug) return json({
        slug, title: "Fixture Textile Collection", business_name: card.business_name,
        introduction: card.introduction, cover_image: featured,
        items: [{ ...card.products[0], description: null, craft_type: "batik", image: featured }],
        contact: { website: "https://example.test/collection" },
      });
    });
    for (const entry of entries) {
      const photo = await readFile(`public/images/brand/${entry.photo}.webp`);
      await page.route(`**/api/public/portfolios/${entry.card.slug}/images/${image.asset_id}`, (route) =>
        route.fulfill({ body: photo, contentType: "image/webp" }));
    }

    const capture = async (name: string) => {
      if (process.env.CEYLON_H55_CAPTURE !== "1") return;
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images, (img) => img.decode()));
      });
      await page.screenshot({ path: `playwright-report/h55-${name}.png`, animations: "disabled", fullPage: true,
        style: "nextjs-portal { visibility: hidden; }" });
    };
    const widths = [375, 768, 1440, 1920];
    await page.setViewportSize({ width: 375, height: 900 });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/artisans");
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("heading", { name: messages.Directory.title })).toBeVisible();
    const cards = page.getByRole("heading", { level: 2 });
    await expect(cards).toHaveCount(entries.length);
    await expect(page.getByLabel(messages.Directory.category, { exact: true }))
      .toContainText(messages.Products.categories.accessory);
    await expect(page.getByRole("paragraph").and(page.getByText(messages.Products.crafts.batik, { exact: true }))).toBeVisible();
    const home = page.getByRole("link", { name: messages.Navigation.brandHome });
    await expect(home).toHaveAttribute("href", "/");
    await expect(home.locator("[data-brand-mark=lotus-bloom]")).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: messages.Accessibility.skip })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    await page.getByRole("main").blur();

    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        const columns = await cards.evaluateAll((headings) => new Set(headings.map((heading) => heading.getBoundingClientRect().left)).size);
        expect(columns).toBe(width < 640 ? 1 : width < 1280 ? 2 : 3);
        if (locale === "en" && colorScheme === "light" && width === 1440) await capture("directory-en-1440-light");
      }
    }
    await expect(page.getByRole("img", { name: image.alt_text })).toHaveCSS("object-fit", "contain");
    await page.getByRole("link", { name: card.business_name }).click();
    await expect(page.getByRole("heading", { name: "Fixture Textile Collection" })).toBeVisible();
    const directory = page.getByRole("link", { name: messages.Directory.title });
    await expect(directory).toHaveAttribute("href", "/artisans");
    await expect(page.getByRole("link", { name: messages.Showcase.contact.website, exact: true }))
      .toHaveAttribute("href", "https://example.test/collection");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if (locale === "ta" && colorScheme === "dark" && width === 375) await capture("showcase-ta-375-dark");
        if (locale === "si" && colorScheme === "light" && width === 768) await capture("showcase-si-768-light");
      }
    }
    await directory.click();
    await expect(page.getByRole("heading", { name: messages.Directory.title })).toBeVisible();
  });
}

test("controlled directory rejects private fields and bounds URL parameters", async ({ next, page }) => {
  let upstreamCalls = 0;
  next.onFetch((request) => {
    if (new URL(request.url).pathname !== "/public/artisans") return undefined;
    upstreamCalls++;
    return json({ items: [{ ...card, account_email: "private@example.test" }], next_page: null });
  });
  await page.goto("/artisans?page=51");
  await expect(page.getByText(en.Directory.invalid)).toBeVisible();
  expect(upstreamCalls).toBe(0);
  await page.goto("/artisans");
  await expect(page.getByText(en.Directory.unavailable)).toBeVisible();
  await expect(page.getByText("private@example.test")).toHaveCount(0);
});
