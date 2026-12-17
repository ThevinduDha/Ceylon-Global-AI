import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";

import en from "../../src/i18n/messages/en.json";
import si from "../../src/i18n/messages/si.json";
import ta from "../../src/i18n/messages/ta.json";
import { captureFinalPolish } from "../final-polish-capture";

const route = "/design-system/brand";
const contrastPairs = [
  ["--foreground", "--background", 4.5], ["--secondary-text", "--background", 4.5],
  ["--muted-foreground", "--card", 4.5], ["--muted-foreground", "--muted", 4.5],
  ["--primary-foreground", "--primary", 4.5], ["--secondary-foreground", "--secondary", 4.5],
  ["--brand-band-foreground", "--brand-band", 4.5], ["--accent", "--brand-band", 4.5], ["--accent-foreground", "--accent", 4.5],
  ["--success", "--success-soft", 4.5], ["--warning", "--warning-soft", 4.5],
  ["--destructive", "--destructive-soft", 4.5], ["--information", "--information-soft", 4.5],
  ["--input", "--field", 3], ["--ring", "--field", 3],
  ["--chart-1", "--card", 3], ["--chart-2", "--card", 3], ["--chart-3", "--card", 3],
  ["--chart-4", "--card", 3], ["--chart-5", "--card", 3],
  ["--feature-ink", "--feature-navy", 4.5], ["--feature-support", "--feature-navy", 4.5],
  ["--feature-ink", "--feature-sapphire", 4.5], ["--feature-support", "--feature-sapphire", 4.5],
  ["--feature-soft-ink", "--feature-soft", 4.5], ["--feature-soft-support", "--feature-soft", 4.5],
  ["--palette-gold", "--palette-navy", 3],
] as const;

function luminance(hex: string) {
  expect(hex).toMatch(/^#[\da-f]{6}$/i);
  return [0.2126, 0.7152, 0.0722].reduce((total, weight, i) => {
    const channel = Number.parseInt(hex.slice(i * 2 + 1, i * 2 + 3), 16) / 255;
    return total + weight * (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  }, 0);
}

async function verifyContrast(page: Page) {
  const entries = await page.evaluate((pairs) => {
    const style = getComputedStyle(document.documentElement);
    return pairs.map(([foreground, background]) => [style.getPropertyValue(foreground).trim(), style.getPropertyValue(background).trim()]);
  }, contrastPairs);
  for (const [i, [foreground, background]] of entries.entries()) {
    const values = [luminance(foreground), luminance(background)];
    const ratio = (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
    expect(ratio, contrastPairs[i].slice(0, 2).join(" / ")).toBeGreaterThanOrEqual(contrastPairs[i][2]);
  }
}

async function capture(page: Page, name: string, section?: string, corrections = false) {
  const enabled = corrections ? process.env.CEYLON_BRAND_CORRECTION_CAPTURE : process.env.CEYLON_BRAND_CAPTURE;
  if (enabled !== "1") return;
  const folder = corrections ? "phase-12-6a-brand-corrections" : "phase-12-6a-brand-revision";
  const directory = resolve(process.cwd(), "../docs/architecture/assets", folder);
  mkdirSync(directory, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  const options = { path: resolve(directory, `${name}.png`), animations: "disabled" as const, style: "nextjs-portal { display: none }" };
  if (section) await page.locator(section).screenshot(options);
  else await page.screenshot({ ...options, fullPage: corrections });
}

async function expectTheme(page: Page, mode: "light" | "dark") {
  const colors = mode === "light"
    ? { canvas: "rgb(246, 241, 231)", foreground: "rgb(16, 36, 59)", card: "rgb(255, 252, 246)", secondary: "rgb(232, 239, 245)", field: "rgb(255, 253, 248)" }
    : { canvas: "rgb(16, 24, 32)", foreground: "rgb(246, 241, 231)", card: "rgb(24, 37, 49)", secondary: "rgb(34, 58, 82)", field: "rgb(19, 31, 43)" };
  await expect(page.locator("html")).toHaveCSS("color-scheme", mode);
  await expect(page.locator("body")).toHaveCSS("background-color", colors.canvas);
  await expect(page.getByTestId("brand-header")).toHaveCSS("background-color", colors.card);
  await expect(page.getByTestId("brand-header").locator("nav a").first()).toHaveCSS("color", colors.foreground);
  await expect(page.locator("#palette")).toHaveCSS("background-color", colors.card);
  await expect(page.locator("#workspace")).toHaveCSS("background-color", colors.secondary);
  await expect(page.locator("#workspace input#specimen-name")).toHaveCSS("background-color", colors.field);
  await expect(page.locator("#workspace input#specimen-name")).toHaveCSS("color", colors.foreground);
  await expect(page.locator("#platform [data-tone=navy]")).toHaveCount(1);
  await verifyContrast(page);
}

function browserErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  return errors;
}

test("desktop brand, keyboard controls, sample chart and persistent appearances", async ({ page }) => {
  const errors = browserErrors(page);
  await page.setViewportSize({ width: 1440, height: 930 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto(route);
  const t = en.BrandFoundation;
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toContainText(t.headlineStart);
  await expect(heading).toHaveCSS("font-family", /Georgia/);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect.poll(() => page.locator("#identity img[data-current=true]").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByText(t.studyCredit)).toBeVisible();
  await expect(page.getByRole("button", { name: en.Slideshow.reduced })).toBeDisabled();
  await expect(page.locator("#identity img[data-current=true]")).toHaveCSS("transition-property", "none");
  await verifyContrast(page);
  await capture(page, "desktop-cinematic-hero-1440", "#identity");
  const cards = page.locator("#platform [data-tone]");
  await expect(cards).toHaveCount(4);
  await expect(cards.nth(0)).toHaveCSS("background-color", "rgb(16, 36, 59)");
  await expect(cards.nth(1)).toHaveCSS("background-color", "rgb(35, 78, 120)");
  await expect(cards.nth(2)).toHaveCSS("background-color", "rgb(232, 239, 245)");
  await capture(page, "desktop-blue-feature-cards-1440", "#platform");
  await capture(page, "desktop-navy-gold-palette-1440", "#palette");
  for (const mark of ["moonstone", "lotus", "weave"]) {
    const specimen = page.locator(`[data-mark=${mark}]`);
    for (const tone of ["light", "dark"]) {
      const surface = specimen.locator(`[data-mark-tone=${tone}]`);
      await expect(surface.getByText("Ceylon", { exact: true })).toBeVisible();
      await expect(surface.getByText("Global AI", { exact: true })).toBeVisible();
      const sizes = await surface.locator("[data-icon-size]").evaluateAll((tiles) =>
        tiles.map((tile) => [tile.getBoundingClientRect().width, tile.querySelector("svg")!.getBoundingClientRect().width]),
      );
      expect(sizes).toEqual([[16, 12], [24, 18], [32, 24], [48, 36]]);
      const tile = surface.locator('[data-icon-size="16 px"]');
      await expect(tile).toHaveCSS("color", tone === "light" ? "rgb(246, 241, 231)" : "rgb(16, 36, 59)");
      await expect(tile).toHaveCSS("background-color", tone === "light" ? "rgb(16, 36, 59)" : "rgb(246, 241, 231)");
    }
  }
  await captureFinalPolish(page, "01-logo-candidates-and-variants", page.locator("#marks"));
  await capture(page, "desktop-heritage-logo-concepts-1440", "#marks");

  const name = page.getByRole("textbox", { name: t.productName });
  await name.fill("Fictional textile record");
  await page.getByRole("combobox", { name: t.material }).press("Enter");
  await page.getByRole("option", { name: t.silk }).click();
  const review = page.getByRole("button", { name: t.review });
  await page.getByRole("checkbox", { name: t.includeDetails }).focus();
  await page.keyboard.press("Tab");
  await expect(review).toBeFocused();
  await expect(review).toHaveCSS("outline-width", "2px");
  await expect(review).toHaveCSS("outline-color", "rgb(35, 78, 120)");
  await review.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Fictional textile record" });
  await expect(dialog.getByText(t.silk)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(review).toBeFocused();
  await expect.poll(() => review.evaluate((element) => parseFloat(getComputedStyle(element).transitionDuration))).toBeLessThan(0.001);

  const costs = page.getByRole("tab", { name: t.costs });
  const evidence = page.getByRole("tab", { name: t.evidence });
  await costs.press("ArrowRight");
  await expect(evidence).toBeFocused();
  await evidence.press("Enter");
  await expect(page.getByRole("heading", { name: t.noEvidenceTitle })).toBeVisible();
  await costs.click();
  await expect(page.getByRole("table", { name: t.costs })).toContainText("2,200");
  await expect(page.getByTestId("brand-chart").locator(".recharts-bar-rectangle")).toHaveCount(3);

  const appearance = page.getByRole("button", { name: new RegExp(en.Appearance.label) });
  await appearance.click();
  await page.getByRole("menuitemradio", { name: en.Appearance.dark }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(cards.nth(2)).toHaveCSS("background-color", "rgb(34, 58, 82)");
  await verifyContrast(page);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.setViewportSize({ width: 1440, height: 870 });
  await page.locator("#workspace").evaluate((section) => section.scrollIntoView({ block: "start" }));
  await expect(page.getByTestId("brand-chart").locator(".recharts-bar-rectangle")).toHaveCount(3);
  await capture(page, "desktop-midnight-workspace-1440", "#workspace");

  await appearance.click();
  await page.getByRole("menuitemradio", { name: en.Appearance.system }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(errors).toEqual([]);
});

test("cinematic controls select all five studies and preserve manual choices", async ({ page }) => {
  const start = Date.UTC(2026, 11, 12);
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(route);
  const t = en.BrandFoundation;
  const carousel = page.getByRole("group", { name: t.studies });
  const pause = carousel.getByRole("button", { name: en.Slideshow.pause });
  const play = carousel.getByRole("button", { name: en.Slideshow.play });
  await expect(pause).toBeEnabled();
  await expect(page.locator('#identity img[data-study="ocean"]')).toHaveCount(1);
  await page.locator('#identity img[data-study="ocean"]').evaluate((image: HTMLImageElement) => image.decode());
  await pause.click();
  await page.clock.runFor(6000);
  await expect(carousel.getByText(t.scenes.ancient.title, { exact: true })).toBeVisible();
  await play.click();
  await expect(pause).toBeEnabled();
  await page.mouse.move(250, 250);
  await expect(carousel.locator("[aria-live]")).toHaveAttribute("aria-live", "off");
  await page.clock.runFor(3100);
  await expect(carousel.getByText(t.scenes.ocean.title, { exact: true })).toBeVisible();
  await expect(page.locator('#identity img[data-current=true]')).toHaveAttribute("data-study", "ocean");
  await capture(page, "desktop-study-pearl-of-the-indian-ocean-1440", "#identity");
  const next = carousel.getByRole("button", { name: en.Slideshow.next });
  await next.press("ArrowRight");
  await expect(carousel.getByText(t.scenes.gallery.title, { exact: true })).toBeVisible();
  await expect(page.locator('#identity img[data-current=true]')).toHaveAttribute("data-study", "gallery");
  await capture(page, "desktop-study-royal-craft-gallery-1440", "#identity");
  await next.press("Enter");
  await expect(carousel.getByText(t.scenes.trade.title, { exact: true })).toBeVisible();
  await expect(page.locator('#identity img[data-current=true]')).toHaveAttribute("data-study", "trade");
  await capture(page, "desktop-study-historic-global-trade-1440", "#identity");
  await next.press("Enter");
  await expect(carousel.getByText(t.scenes.traditions.title, { exact: true })).toBeVisible();
  await expect(page.locator('#identity img[data-current=true]')).toHaveAttribute("data-study", "traditions");
  await capture(page, "desktop-study-timeless-traditions-1440", "#identity");
  await page.clock.fastForward(7000);
  await expect(carousel.getByText(t.scenes.traditions.title, { exact: true })).toBeVisible();
  await next.press("Enter");
  await expect(carousel.getByText(t.scenes.ancient.title, { exact: true })).toBeVisible();
  await carousel.getByRole("button", { name: en.Slideshow.previous }).click();
  await expect(carousel.getByText(t.scenes.traditions.title, { exact: true })).toBeVisible();
  await carousel.getByRole("button", { name: "Photo 2: Pearl of the Indian Ocean" }).click();
  await expect(carousel.getByText(t.scenes.ocean.title, { exact: true })).toBeVisible();
});

test("cinematic autoplay changes on each 3000ms boundary and loops through all five backgrounds", async ({ page }) => {
  const start = Date.UTC(2026, 11, 12);
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(route);
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(250, 250);
  const activePhoto = page.locator("#identity img[data-current=true]");
  const stableElements = page.locator("#identity header, #brand-title, #identity a[href='#platform'], #identity a[href='#workspace']");
  const geometry = () => stableElements.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
  const before = await geometry();
  const sequence = ["ancient", "ocean", "gallery", "trade", "traditions", "ancient", "ocean"];
  for (let index = 1; index < sequence.length; index++) {
    const nextPhoto = page.locator(`#identity img[data-study="${sequence[index]}"]`);
    await expect(nextPhoto).toBeAttached();
    await nextPhoto.evaluate((image: HTMLImageElement) => image.decode());
    await page.clock.runFor(2999);
    await expect(activePhoto).toHaveAttribute("data-study", sequence[index - 1]);
    await page.clock.runFor(1);
    await expect(activePhoto).toHaveAttribute("data-study", sequence[index]);
    expect(await geometry()).toEqual(before);
  }
  await expect(activePhoto).toHaveCSS("transition-duration", "0.65s");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.getByRole("button", { name: en.Slideshow.reduced })).toBeDisabled();
  await expect(activePhoto).toHaveCSS("transition-property", "none");
  await page.clock.runFor(6000);
  await expect(activePhoto).toHaveAttribute("data-study", "ocean");
});

test("cinematic slideshow holds the decoded background if the next image is slow or unavailable", async ({ page }) => {
  let releaseOcean!: () => void;
  const oceanReady = new Promise<void>((resolve) => { releaseOcean = resolve; });
  await page.route("**/_next/image?*", async (request) => {
    const source = new URL(request.request().url()).searchParams.get("url");
    if (source?.includes("pearl-indian-ocean")) await oceanReady;
    if (source?.includes("royal-craft-gallery")) await request.abort();
    else await request.continue();
  });
  const start = Date.UTC(2026, 11, 12);
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
  try {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    const photo = page.locator("#identity img[data-current=true]");
    const ocean = page.locator('#identity img[data-study="ocean"]');
    await expect(ocean).toBeAttached();
    await page.clock.runFor(3000);
    await expect(photo).toHaveAttribute("data-study", "ancient");
    await page.getByRole("button", { name: en.Slideshow.pause }).click();
    releaseOcean();
    await ocean.evaluate((image: HTMLImageElement) => image.decode());
    await expect(photo).toHaveAttribute("data-study", "ancient");
    await page.getByRole("button", { name: en.Slideshow.next }).click();
    await expect(photo).toHaveAttribute("data-study", "ocean");
    await page.getByRole("button", { name: en.Slideshow.next }).click();
    await expect(page.getByText(en.Slideshow.unavailable, { exact: false })).toBeVisible();
    await expect(photo).toHaveAttribute("data-study", "ocean");
  } finally {
    releaseOcean();
  }
});

test("mobile hero controls and module cards fit a 375px screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 852 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto(route);
  await expect.poll(() => page.locator("#identity img[data-current=true]").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await capture(page, "mobile-cinematic-hero-375", "#identity");
  const carousel = page.getByRole("group", { name: en.BrandFoundation.studies });
  const photo = page.locator("#identity img[data-current=true]");
  for (const [study, position] of [
    ["ancient", "74% 42%"], ["ocean", "78% 41%"], ["gallery", "73% 39%"], ["trade", "69% 43%"], ["traditions", "74% 44%"],
  ]) {
    await expect(photo).toHaveAttribute("data-study", study);
    await expect(photo).toHaveCSS("object-position", position);
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await carousel.getByRole("button", { name: en.Slideshow.next }).click();
  }
  await page.getByRole("link", { name: en.BrandFoundation.explorePlatform }).click();
  await expect(page.getByRole("heading", { name: en.BrandFoundation.modules.studio.title })).toBeInViewport();
  await capture(page, "mobile-blue-feature-cards-375", "#platform");
});

for (const { locale, width, height, messages, script, mode, file } of [
  { locale: "si", width: 375, height: 960, messages: si, script: /\p{Script=Sinhala}/u, mode: "light", file: "mobile-sinhala-light-375" },
  { locale: "ta", width: 768, height: 1100, messages: ta, script: /\p{Script=Tamil}/u, mode: "dark", file: "tablet-tamil-dark-768" },
] as const) {
  test(`${locale} native-script layout at ${width}px`, async ({ page, baseURL }) => {
    const errors = browserErrors(page);
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: mode, reducedMotion: "reduce" });
    await page.context().addCookies([{ name: "ceylon-locale", value: locale, url: baseURL ?? "http://127.0.0.1:3101" }]);
    await page.goto(route);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator("html")).toHaveAttribute("data-theme", mode);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toContainText(script);
    await expect(heading).toHaveCSS("font-family", locale === "si" ? /Noto Sans Sinhala/ : /Noto Sans Tamil/);
    await expect(heading).not.toHaveCSS("font-family", /Georgia/);
    await expect(page.getByTestId("brand-header")).toContainText(messages.BrandFoundation.paletteTitle);
    await expect(page.getByRole("heading", { name: messages.BrandFoundation.modules.markets.title })).toContainText(script);
    await expect(page.getByRole("combobox", { name: messages.BrandFoundation.material })).toBeVisible();
    await expect(page.getByRole("table", { name: messages.BrandFoundation.costs })).toBeVisible();
    await expect(page.locator("#brand-content")).not.toContainText(/\?{2,}|\uFFFD/u);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect.poll(() => page.locator("#identity img[data-current=true]").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await capture(page, file);
    await page.getByRole("button", { name: messages.BrandFoundation.review }).click();
    const dialog = page.getByRole("dialog", { name: messages.BrandFoundation.sampleName });
    await expect(dialog.getByRole("button", { name: messages.Accessibility.close })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

for (const { locale, language, messages, nativeFont } of [
  { locale: "en", language: "English", messages: en, nativeFont: null },
  { locale: "si", language: "සිංහල", messages: si, nativeFont: "Noto Sans Sinhala" },
  { locale: "ta", language: "தமிழ்", messages: ta, nativeFont: "Noto Sans Tamil" },
] as const) {
  test(`${locale} correction review renders and persists both appearances`, async ({ page }) => {
    const errors = browserErrors(page);
    await page.setViewportSize({ width: 1440, height: 920 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto(route);
    if (locale !== "en") {
      await page.getByRole("button", { name: en.Navigation.language }).click();
      await page.getByRole("menuitemradio", { name: language }).click();
    }
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    const t = messages.BrandFoundation;
    await expect(page.getByRole("heading", { level: 1 })).toContainText(t.headlineStart);
    const changeTheme = async (mode: "light" | "dark" | "system") => {
      await page.getByRole("button", { name: new RegExp(messages.Appearance.label) }).click();
      await page.getByRole("menuitemradio", { name: messages.Appearance[mode], exact: true }).click();
    };
    await expectTheme(page, "dark");
    await changeTheme("light");
    await expectTheme(page, "light");
    await page.reload();
    await expectTheme(page, "light");
    await page.locator("#identity img[data-current=true]").evaluate((image: HTMLImageElement) => image.decode());
    await capture(page, `desktop-${locale}-light-1440`, undefined, true);

    await changeTheme("dark");
    await expectTheme(page, "dark");
    await capture(page, `desktop-${locale}-dark-1440`, undefined, true);
    await page.getByTestId("brand-header").getByRole("link", { name: t.backToSystem }).click();
    await expect(page).toHaveURL(/\/design-system$/);
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(16, 24, 32)");
    await page.goBack();
    await expectTheme(page, "dark");

    await changeTheme("system");
    await expectTheme(page, "dark");
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await expectTheme(page, "light");
    await changeTheme("light");
    await changeTheme("system");
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await expectTheme(page, "dark");
    await changeTheme("light");
    await expectTheme(page, "light");

    for (const width of [1440, 768, 375]) {
      await page.setViewportSize({ width, height: 960 });
      const overflowing = await page.locator("#brand-content").evaluate((content) =>
        Array.from(content.querySelectorAll("h1, h2, h3, p, a, button, th, [role=combobox]"))
          .filter((element) => element.clientWidth > 0 && element.scrollWidth > element.clientWidth + 1)
          .map((element) => element.textContent?.trim()),
      );
      expect(overflowing, `${locale} at ${width}px`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }

    await page.evaluate(() => document.fonts.ready);
    const productNameFits = await page.locator("#specimen-name").evaluate((input: HTMLInputElement) => {
      const style = getComputedStyle(input);
      const canvas = document.createElement("canvas").getContext("2d")!;
      canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const contentWidth = input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      return canvas.measureText(input.value).width <= contentWidth;
    });
    expect(productNameFits).toBe(true);

    if (nativeFont) {
      const session = await page.context().newCDPSession(page);
      await session.send("DOM.enable");
      await session.send("CSS.enable");
      const { root } = await session.send("DOM.getDocument");
      const { nodeId } = await session.send("DOM.querySelector", { nodeId: root.nodeId, selector: "#brand-title > span" });
      const { fonts } = await session.send("CSS.getPlatformFontsForNode", { nodeId });
      expect(fonts).toEqual(expect.arrayContaining([expect.objectContaining({ familyName: nativeFont, isCustomFont: true })]));
      await session.detach();
      await expect(page.locator("#brand-content")).not.toContainText(/\?{2,}|\uFFFD/u);
      await capture(page, `mobile-${locale}-light-375`, undefined, true);
    }
    expect(errors).toEqual([]);
  });
}
