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
  await page.reload();
  await expect(page.getByRole("img", { name: image.alt_text })).toHaveAttribute("src",
    "/api/public/portfolios/" + slug + "/images/" + image.asset_id);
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

for (const [locale, messages] of [["si", si], ["ta", ta]] as const) {
  test(`controlled directory renders ${locale} navigation and taxonomy on mobile`, async ({ next, page, context, baseURL }) => {
    await context.addCookies([{ name: "ceylon-locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width: 375, height: 812 });
    next.onFetch((request) => new URL(request.url).pathname === "/public/artisans"
      ? json({ items: [card], next_page: null }) : undefined);
    await page.route("**/api/public/portfolios/**/images/**", (route) => route.abort());
    await page.goto("/artisans");
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("heading", { name: messages.Directory.title })).toBeVisible();
    await expect(page.getByLabel(messages.Directory.category, { exact: true }))
      .toContainText(messages.Products.categories.accessory);
    await expect(page.getByRole("paragraph").filter({ hasText: messages.Products.crafts.batik })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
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
