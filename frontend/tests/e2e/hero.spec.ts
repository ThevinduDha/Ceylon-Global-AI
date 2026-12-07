import { expect, test } from "@playwright/test";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

test("hero serves essential content and only the first photo without JavaScript", async ({ browser, baseURL, viewport }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport });
  try {
    const page = await context.newPage();
    const requested: string[] = [];
    page.on("request", (request) => {
      if (/(?:hero-(?:craftsmanship|artisan|ai-business|global-market|export)|luxury-batik|artisan-craftsmanship|premium-handloom|export-collection|artisan-entrepreneur)/.test(request.url())) {
        requested.push(request.url());
      }
    });
    await page.goto(baseURL!);
    const hero = page.locator("#home");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(hero.getByRole("heading", { level: 1 })).toHaveText("Sri Lankan craft. Global ambition.");
    await expect(hero.getByRole("link", { name: en.Landing.hero.explore })).toHaveAttribute("href", "/register");
    await expect(hero.getByRole("link", { name: en.Landing.hero.learn })).toHaveAttribute("href", "#features");
    await expect(hero.getByText(en.Visuals.credits)).toBeVisible();
    const first = hero.getByRole("img", { name: en.Visuals.heroPhotos.craftsmanship.alt });
    await expect(first).toHaveAttribute("loading", "eager");
    await expect(first).toHaveAttribute("fetchpriority", "high");
    await expect.poll(() => first.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    expect(requested).toHaveLength(1);
    expect(requested[0]).toContain("hero-craftsmanship");
    await hero.getByRole("link", { name: en.Landing.hero.learn }).click();
    await expect(page.locator("#features")).toBeFocused();
  } finally {
    await context.close();
  }
});

test("hero slideshow keeps its frame on photo failure and localizes keyboard announcements", async ({ page, context, baseURL }) => {
  const project = test.info().project.name;
  const [locale, catalog] = project === "mobile-375" ? ["si", si] : project === "tablet-768" ? ["ta", ta] : ["en", en];
  await context.addCookies([{ name: "ceylon-locale", value: locale, url: baseURL! }]);
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.clock.install();
  await page.route("**/_next/image?*", (route) => route.request().url().includes("hero-artisan") ? route.abort() : route.continue());
  await page.goto("/");
  const carousel = page.locator("#home").getByRole("region", { name: catalog.Visuals.showcase });
  const viewport = carousel.getByRole("group", { name: catalog.Slideshow.viewport, exact: true });
  await expect(carousel.getByRole("button", { name: catalog.Slideshow.reduced })).toBeDisabled();
  const next = carousel.getByRole("button", { name: catalog.Slideshow.next });
  await expect(next).toBeEnabled();
  await page.clock.fastForward(8000);
  await expect(carousel.getByRole("img", { name: catalog.Visuals.heroPhotos.craftsmanship.alt })).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const frame = await viewport.boundingBox();
  await viewport.focus();
  await expect(viewport).toHaveCSS("outline-style", "solid");
  await viewport.press("ArrowRight");
  await expect(carousel.getByText(catalog.Slideshow.unavailable)).toBeVisible();
  expect(await viewport.boundingBox()).toEqual(frame);
  const announcement = catalog.Slideshow.announcement.replace("{index}", "2").replace("{count}", "5").replace("{title}", catalog.Visuals.heroPhotos.artisan.title);
  await expect(carousel.locator('[aria-live="polite"]')).toHaveText(announcement);
  await next.press("Enter");
  await expect(carousel.getByRole("img", { name: catalog.Visuals.heroPhotos.technology.alt })).toHaveAttribute("loading", "lazy");
  const indicators = carousel.getByRole("group", { name: catalog.Slideshow.indicators }).getByRole("button");
  await expect(indicators).toHaveCount(5);
  for (const [index, photo] of Object.values(catalog.Visuals.heroPhotos).entries()) {
    await indicators.nth(index).click();
    await expect(indicators.nth(index)).toHaveAttribute("aria-current", "true");
    if (index === 1) continue;
    const image = carousel.getByRole("img", { name: photo.alt, exact: true });
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
    expect((await viewport.boundingBox())?.height).toBe(frame?.height);
  }
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("hero autoplay advances every four seconds, loops, and respects playback interruptions", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-1440", "One desktop pointer context covers playback timing");
  const start = new Date("2026-12-07T09:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  await page.addInitScript(() => {
    let hidden = false;
    Object.defineProperty(document, "hidden", { get: () => hidden });
    document.addEventListener("test-visibility", () => {
      hidden = !hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
  });
  await page.goto("/");
  const carousel = page.locator("#home").getByRole("region", { name: en.Visuals.showcase });
  const viewport = carousel.getByRole("group", { name: en.Slideshow.viewport, exact: true });
  const play = carousel.getByRole("button", { name: en.Slideshow.play });
  const pause = carousel.getByRole("button", { name: en.Slideshow.pause });
  const active = carousel.locator('button[aria-current="true"]');
  const photos = Object.values(en.Visuals.heroPhotos);
  const titles = photos.map(({ title }) => title);
  const imageReady = async (index: number) => {
    await expect.poll(() => viewport.evaluate(async (element, alt) => {
      const image = [...element.querySelectorAll("img")].find((photo) => photo.alt === alt);
      return image ? await image.decode().then(() => true, () => false) : false;
    },
    photos[index].alt)).toBe(true);
  };
  const current = (index: number) => expect(active).toHaveAccessibleName(en.Slideshow.show
    .replace("{index}", String(index + 1)).replace("{title}", titles[index]));

  await expect(pause).toBeEnabled();
  await current(0);
  await imageReady(1);
  await expect(viewport.locator("img")).toHaveCount(2);
  await page.clock.runFor(3999);
  await current(0);
  await page.clock.runFor(1);
  await current(1);
  for (const index of [2, 3, 4, 0]) {
    await imageReady(index);
    await page.clock.runFor(4000);
    await current(index);
  }

  const frame = (await viewport.boundingBox())!;
  await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2);
  await expect(carousel.locator('[aria-live="polite"]')).toBeAttached();
  await page.clock.runFor(8000);
  await current(0);
  const toggleVisibility = () => page.evaluate(() => document.dispatchEvent(new Event("test-visibility")));
  await toggleVisibility();
  await page.mouse.move(0, 0);
  await page.clock.runFor(8000);
  await current(0);
  await toggleVisibility();
  await expect(carousel.locator('[aria-live="off"]')).toBeAttached();
  await page.clock.runFor(4000);
  await current(1);

  await viewport.focus();
  await page.keyboard.press("Tab");
  await expect(play).toBeFocused();
  await page.clock.runFor(8000);
  await current(1);
  await play.press("Enter");
  await page.clock.runFor(4000);
  await current(2);
  await pause.press("Enter");
  await expect(play).toBeFocused();
  await page.clock.runFor(8000);
  await current(2);

  await play.press("Enter");
  await carousel.getByRole("button", { name: en.Slideshow.next }).press("Enter");
  await current(3);
  await expect(play).toBeVisible();
  await page.clock.runFor(8000);
  await current(3);
  expect(await viewport.boundingBox()).toEqual(frame);
});

test("a mobile swipe changes the hero slide and stops automatic rotation", async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-375", "Uses the touch-enabled mobile project");
  await page.clock.install();
  await page.goto("/");
  const carousel = page.locator("#home").getByRole("region", { name: en.Visuals.showcase });
  await expect(carousel.getByRole("button", { name: en.Slideshow.pause })).toBeEnabled();
  const viewport = carousel.getByRole("group", { name: en.Slideshow.viewport, exact: true });
  await viewport.scrollIntoViewIfNeeded();
  const frame = (await viewport.boundingBox())!;
  const cdp = await context.newCDPSession(page);
  const point = (position: number) => [{ x: Math.round(frame.x + frame.width * position), y: Math.round(frame.y + frame.height / 2) }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(0.82) });
  for (const position of [0.72, 0.60, 0.48, 0.34, 0.20]) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(position) });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const second = carousel.getByRole("button", { name: en.Slideshow.show.replace("{index}", "2").replace("{title}", en.Visuals.heroPhotos.artisan.title) });
  await expect(second).toHaveAttribute("aria-current", "true");
  await expect(carousel.getByRole("button", { name: en.Slideshow.play })).toBeVisible();
  await page.clock.runFor(8000);
  await expect(second).toHaveAttribute("aria-current", "true");
});

test("autoplay holds the decoded lead while its successor is still loading", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-1440", "One context is sufficient to delay the successor");
  const start = new Date("2026-12-07T09:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  let release!: () => void;
  const hold = new Promise<void>((resolve) => { release = resolve; });
  let requested = false;
  await page.route("**/_next/image?*hero-artisan*", async (route) => {
    requested = true;
    await hold;
    await route.continue();
  });
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const hero = page.locator("#home");
    const lead = hero.getByRole("img", { name: en.Visuals.heroPhotos.craftsmanship.alt });
    await expect.poll(() => requested).toBe(true);
    await page.clock.runFor(4500);
    await expect(lead).toBeVisible();
    release();
    const incoming = hero.locator("img").filter({ visible: true }).last();
    await incoming.evaluate((image: HTMLImageElement) => image.decode());
    await page.clock.runFor(200);
    await expect(hero.getByRole("img", { name: en.Visuals.heroPhotos.artisan.alt })).toBeVisible();
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
  }
});

test("late font responses preserve first-paint hero and desktop navigation geometry", async ({ page, context, baseURL }) => {
  test.skip(test.info().project.name !== "desktop-1440", "Run the font timing cases once in Chromium");
  for (const [locale, width] of [["en", 768], ["si", 1024], ["ta", 1024]] as const) {
    await context.addCookies([{ name: "ceylon-locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width, height: 900 });
    let release!: () => void;
    const holdFonts = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/*.woff2", async (route) => { await holdFonts; await route.continue(); });
    const geometry = () => page.evaluate(() => Array.from(document.querySelectorAll("header a, #home h1, #home figure"), (element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    }));
    try {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      const heading = page.getByRole("heading", { level: 1 });
      await expect(heading).toBeVisible();
      // Pass the optional font block period before releasing the responses.
      await expect.poll(() => heading.evaluate(() => performance.now())).toBeGreaterThan(250);
      const before = await geometry();
      release();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      expect(await geometry(), locale).toEqual(before);
    } finally {
      release();
      await page.unrouteAll({ behavior: "wait" });
    }
  }
});
