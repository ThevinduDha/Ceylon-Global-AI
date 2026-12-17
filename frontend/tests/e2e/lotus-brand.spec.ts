import { expect, test } from "@playwright/test";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";
import { captureFinalPolish } from "../final-polish-capture";

test("approved Lotus Bloom renders across public and account routes with loadable browser icons", async ({ page, context, baseURL }) => {
  test.setTimeout(60_000);
  const mark = "[data-brand-mark=lotus-bloom]";
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("/");
  const header = page.getByRole("banner");
  const footer = page.getByRole("contentinfo");
  const home = header.getByRole("link", { name: en.Navigation.brandHome });
  await expect(home.locator(mark)).toHaveAttribute("aria-hidden", "true");
  await expect(home.locator(mark).locator("path")).toHaveCount(3);
  const dimensions = await home.boundingBox();
  await expect(home.locator(mark)).toHaveCSS("color", "rgb(212, 175, 104)");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(home).toBeFocused();
  await expect(home).toHaveCSS("outline-style", "solid");
  await expect(header.getByRole("button", { name: en.Navigation.language }).locator("svg")).toBeVisible();
  await captureFinalPolish(page, "lotus-public-header-light", header, "CEYLON_LOTUS_CAPTURE");
  await expect(footer.getByRole("link", { name: en.Navigation.brandHome }).locator(mark)).toBeVisible();
  await captureFinalPolish(page, "lotus-public-footer", footer, "CEYLON_LOTUS_CAPTURE");

  await page.emulateMedia({ colorScheme: "dark" });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(home.locator(mark)).toHaveCSS("color", "rgb(212, 175, 104)");
  expect(await home.boundingBox()).toEqual(dimensions);
  await captureFinalPolish(page, "lotus-public-header-dark", header, "CEYLON_LOTUS_CAPTURE");

  const favicon = await page.locator('link[rel="icon"]').getAttribute("href");
  const appIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  expect(favicon).toMatch(/^\/icon\.svg/);
  expect(appIcon).toMatch(/^\/apple-icon/);
  const faviconResponse = await page.request.get(favicon!);
  expect(faviconResponse.ok()).toBe(true);
  expect(faviconResponse.headers()["content-type"]).toContain("image/svg+xml");
  const iconResponse = await page.request.get(appIcon!);
  expect(iconResponse.ok()).toBe(true);
  expect(iconResponse.headers()["content-type"]).toContain("image/png");

  for (const path of ["/login", "/register", "/verify-email", "/forgot-password", "/reset-password"]) {
    await page.goto(path);
    const back = page.getByRole("link", { name: en.Navigation.backHome });
    await expect(back.locator(mark)).toBeVisible();
    await expect(back).toHaveAttribute("href", "/");
    if (path === "/login") await captureFinalPolish(page, "lotus-authentication-dark", undefined, "CEYLON_LOTUS_CAPTURE");
  }

  for (const [locale, messages] of [["si", si], ["ta", ta]] as const) {
    await context.addCookies([{ name: "ceylon-locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width: 375, height: 850 });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(header.getByRole("link", { name: messages.Navigation.brandHome }).locator(mark)).toBeVisible();
    await header.getByRole("button", { name: messages.Navigation.open }).click();
    await expect(page.getByRole("navigation", { name: messages.Navigation.mobile })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  }

  await page.setContent(`<main lang="en" style="width:max-content;padding:24px;background:#f6f1e7;color:#10243b;font:16px system-ui">
    <h1>Lotus Bloom browser icons</h1>
    <div style="display:flex;align-items:end;gap:24px">
      ${[16, 24, 32, 48].map((size) => `<figure style="margin:0"><img alt="" src="${favicon}" width="${size}" height="${size}"><figcaption>${size}px</figcaption></figure>`).join("")}
    </div>
    <figure style="margin:24px 0 0"><img alt="" src="${appIcon}" width="180" height="180"><figcaption>180px application icon</figcaption></figure>
  </main>`);
  const icons = page.locator("main img");
  for (const [index, size] of [16, 24, 32, 48, 180].entries()) {
    await icons.nth(index).evaluate((image: HTMLImageElement) => image.decode());
    await expect(icons.nth(index)).toHaveCSS("width", `${size}px`);
  }
  expect(await icons.last().evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(180);
  await captureFinalPolish(page, "lotus-browser-icon-specimens", page.locator("main"), "CEYLON_LOTUS_CAPTURE");
});
