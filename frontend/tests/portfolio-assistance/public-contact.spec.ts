import { expect, test } from "next/experimental/testmode/playwright";

import en from "../../src/i18n/messages/en.json";

test("controlled showcase displays only approved contact links and hides a withdrawn edition", async ({ next, page }) => {
  const slug = "artisan-1234567890abcdef";
  const url = "/showcase/" + slug;
  const image = { asset_id: "10000000-0000-4000-8000-000000000001", width: 640, height: 480, alt_text: "Fixture scarf" };
  const legacy = {
    slug, title: "Fixture Collection", introduction: "We make batik textiles.", business_name: "Fixture Atelier",
    cover_image: image,
    items: [{ name: "Fixture scarf", description: null, category: "accessory", craft_type: "batik", image }],
  };
  const approved = {
    ...legacy,
    contact: { email: "studio@example.test", website: "https://example.test/collection",
      facebook: "https://www.facebook.com/studio", instagram: "https://www.instagram.com/studio" },
  };
  let edition: object | null = null;
  next.onFetch((request) => {
    if (request.url !== "http://127.0.0.1:8000/public/portfolios/" + slug) return undefined;
    if (!edition) return new Response(null, { status: 404 });
    const serialized = JSON.stringify(edition);
    return new Response(serialized, {
      headers: { "Content-Type": "application/json", "Content-Length": String(Buffer.byteLength(serialized)) },
    });
  });
  await page.route("**/api/public/portfolios/**/images/**", (route) => route.abort());

  expect((await page.goto(url))?.status()).toBe(404);
  edition = legacy;
  await page.reload();
  await expect(page.getByRole("heading", { name: legacy.title })).toBeVisible();
  await expect(page.getByRole("heading", { name: en.Showcase.contact.title })).toHaveCount(0);

  edition = approved;
  await page.reload();
  await expect(page.getByText(legacy.introduction, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: approved.contact.email })).toHaveAttribute("href", "mailto:" + approved.contact.email);
  for (const key of ["website", "facebook", "instagram"] as const) {
    await expect(page.getByRole("link", { name: en.Showcase.contact[key], exact: true }))
      .toHaveAttribute("href", approved.contact[key]);
  }

  edition = { ...approved, contact: { instagram: "https://instagram.com.example.test/spoof" } };
  await page.reload();
  await expect(page.getByRole("link", { name: en.Showcase.contact.instagram, exact: true })).toHaveCount(0);

  edition = null;
  expect((await page.reload())?.status()).toBe(404);
  await expect(page.getByRole("link", { name: approved.contact.email })).toHaveCount(0);
});
