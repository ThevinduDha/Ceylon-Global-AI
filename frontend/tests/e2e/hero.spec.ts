import { expect, test } from "@playwright/test";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

const order = ["heritage", "ancient", "ocean", "gallery", "trade", "traditions"] as const;
const leadAsset = /heritage-hero-01/;
const start = Date.UTC(2026, 11, 12);

test("desktop campaign and playback controls fit before the fold", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop-1440", "One browser context covers all desktop resolutions");
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [width, height] of [[1366, 768], [1440, 900], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const carousel = page.getByRole("group", { name: en.BrandFoundation.studies });
    await expect(carousel.getByRole("button")).toHaveCount(9);
    const bounds = await page.locator("#home").boundingBox();
    expect(bounds!.y + bounds!.height, `${width}×${height}`).toBeLessThanOrEqual(height + 1);
    for (const control of await carousel.getByRole("button").all()) {
      await expect(control).toBeInViewport({ ratio: 1 });
    }
    await expect(carousel.getByText(en.Landing.hero.studyCredit)).toBeInViewport({ ratio: 1 });
  }
});

test("production hero serves its copy, account links and only the lead study without JavaScript", async ({ browser, baseURL, viewport }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport, baseURL });
  try {
    const page = await context.newPage();
    const requested: string[] = [];
    page.on("request", (request) => {
      if (request.resourceType() === "image" && leadAsset.test(request.url())) requested.push(request.url());
    });
    await page.goto("/");
    const hero = page.locator("#home");
    await expect(hero.getByRole("heading", { level: 1 })).toContainText(en.Landing.hero.headlineStart);
    await expect(hero.getByRole("heading", { level: 1 })).toContainText(en.Landing.hero.headlineEnd);
    await expect(hero.getByRole("link", { name: en.Landing.hero.explore })).toHaveAttribute("href", "/register");
    await expect(hero.getByText(en.Landing.hero.studyCredit)).toBeVisible();
    await expect(hero.locator("img")).toHaveCount(1);
    const lead = hero.locator("img[data-current=true]");
    await expect(lead).toHaveAttribute("fetchpriority", "high");
    expect(await lead.evaluate(async (image: HTMLImageElement) => { await image.decode(); return image.naturalWidth; })).toBeGreaterThan(0);
    expect(requested).toHaveLength(1);
    expect(requested[0]).toContain("heritage-hero-01");
    await expect(hero.getByRole("link", { name: en.Landing.hero.learn })).toHaveAttribute("href", "/artisans");

  } finally {
    await context.close();
  }
});

test("production hero advances at each 3000ms boundary with a stable layout and loops", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop-1440", "One Chromium context confirms the exact playback cadence");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const active = page.locator("#home img[data-current=true]");
  const geometry = () => page.locator("header, #hero-heading, #home a").evaluateAll((nodes) =>
    nodes.map((node) => { const el = node as HTMLElement; return [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight]; }),
  );
  const before = await geometry();
  await expect(active).toHaveAttribute("data-study", order[0]);
  for (let index = 0; index < 6; index++) {
    const next = order[(index + 1) % order.length];
    const target = page.locator(`#home img[data-study="${next}"]`);
    await expect(target).toBeAttached();
    await target.evaluate((image: HTMLImageElement) => image.decode());
    await page.clock.runFor(2999);
    await expect(active).toHaveAttribute("data-study", order[index % order.length]);
    await page.clock.runFor(1);
    await expect(active).toHaveAttribute("data-study", next);
    expect(await geometry()).toEqual(before);
  }
  await expect(active).toHaveCSS("transition-duration", "0.85s");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(active).toHaveCSS("transition-property", "none");
  await expect(page.getByRole("button", { name: en.Slideshow.reduced })).toBeDisabled();
  await page.clock.runFor(6000);
  await expect(active).toHaveAttribute("data-study", "heritage");
});

test("production controls pause, resume and allow direct and keyboard selection", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop-1440", "One desktop pointer context covers playback controls");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
  await page.goto("/");
  const carousel = page.getByRole("group", { name: en.BrandFoundation.studies });
  const pause = carousel.getByRole("button", { name: en.Slideshow.pause });
  const play = carousel.getByRole("button", { name: en.Slideshow.play });
  const active = page.locator("#home img[data-current=true]");
  const ancient = page.locator('#home img[data-study="ancient"]');
  await expect(ancient).toBeAttached();
  await ancient.evaluate((image: HTMLImageElement) => image.decode());
  await pause.click();
  await page.clock.runFor(6000);
  await expect(active).toHaveAttribute("data-study", "heritage");
  await play.click();
  await page.mouse.move(250, 250);
  await expect(carousel.locator("[aria-live]")).toHaveAttribute("aria-live", "off");
  await page.clock.runFor(3100);
  await expect(active).toHaveAttribute("data-study", "ancient");
  const next = carousel.getByRole("button", { name: en.Slideshow.next });
  await next.press("ArrowRight");
  await expect(next).toBeFocused();
  await expect(next).toHaveCSS("outline-color", "rgb(246, 241, 231)");
  await expect(next).toHaveCSS("outline-style", "solid");
  await page.locator('#home img[data-study="ocean"]').evaluate((image: HTMLImageElement) => image.decode());
  await expect(active).toHaveAttribute("data-study", "ocean");
  await expect(play).toBeEnabled();
  await carousel.getByRole("button", { name: en.Slideshow.previous }).click();
  await expect(active).toHaveAttribute("data-study", "ancient");
  await carousel.getByRole("button", { name: /6.*Timeless Traditions/ }).click();
  await expect(active).toHaveAttribute("data-study", "traditions");
  await page.clock.runFor(6000);
  await expect(active).toHaveAttribute("data-study", "traditions");
});

test("keyboard selection uses an image decoded just before React renders its ready state", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop-1440", "One Chromium context covers the decode and keyboard ordering");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
  await page.addInitScript(() => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      if (this.dataset.study !== "ocean") return decode.call(this);
      return new Promise<void>((resolve, reject) => {
        decode.call(this).then(() => {
          document.addEventListener("test-release-ocean-decode", () => resolve(), { once: true });
          this.dataset.testDecoded = "true";
        }, reject);
      });
    };
  });
  await page.goto("/");
  const active = page.locator("#home img[data-current=true]");
  const ancient = page.locator('#home img[data-study="ancient"]');
  await expect(ancient).toBeAttached();
  await ancient.evaluate((image: HTMLImageElement) => image.decode());
  await page.clock.runFor(3000);
  await expect(active).toHaveAttribute("data-study", "ancient");
  const ocean = page.locator('#home img[data-study="ocean"]');
  await expect(ocean).toHaveAttribute("data-test-decoded", "true");

  const carousel = page.getByRole("group", { name: en.BrandFoundation.studies });
  await carousel.getByRole("button", { name: en.Slideshow.next }).evaluate(async (button) => {
    document.dispatchEvent(new Event("test-release-ocean-decode"));
    // Let Next Image deliver the load callback while keeping the key event in the same turn.
    await Promise.resolve();
    await Promise.resolve();
    button.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
  });
  await expect(carousel.getByRole("button", { name: en.Slideshow.play })).toBeEnabled();
  await expect(active).toHaveAttribute("data-study", "ocean");
});

test("localized reduced-motion hero keeps the last decoded image when a study fails", async ({ page, context, baseURL }, info) => {
  const locale = info.project.name === "mobile-375" ? "si" : "ta";
  const t = locale === "si" ? si : ta;
  await context.addCookies([{ name: "ceylon-locale", value: locale, url: baseURL! }]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/_next/image?*ancient-royal-ceylon*", (route) => route.abort());
  await page.goto("/");
  const carousel = page.getByRole("group", { name: t.BrandFoundation.studies });
  const active = page.locator("#home img[data-current=true]");
  await expect(active).toHaveCSS("object-position", info.project.name === "mobile-375" ? "27% 32%" : "50% 35%");
  const next = carousel.getByRole("button", { name: t.Slideshow.next });
  await next.press("ArrowRight");
  await expect(carousel.getByText(t.Slideshow.unavailable, { exact: false })).toBeVisible();
  await expect(carousel.getByText(t.Landing.hero.studyDisclosure, { exact: false })).toBeVisible();
  await expect(active).toHaveAttribute("data-study", "heritage");
  await next.press("ArrowRight");
  await expect(active).toHaveAttribute("data-study", "ocean");
  await expect(carousel.locator("[aria-live]")).toHaveAttribute("aria-live", "polite");
  await expect(carousel.getByText(t.BrandFoundation.scenes.ocean.title, { exact: true })).toBeVisible();
});

test("one mobile swipe advances the study and pauses playback", async ({ page, context }, info) => {
  test.skip(info.project.name !== "mobile-375", "Run the touch gesture on the phone");
  await page.goto("/");
  const hero = page.locator("#home");
  const frame = (await hero.boundingBox())!;
  const cdp = await context.newCDPSession(page);
  const point = (x: number) => [{ x: Math.round(frame.x + frame.width * x), y: frame.y + 140 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(0.75) });
  for (const x of [0.64, 0.53, 0.41, 0.29, 0.2]) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(x) });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(hero.locator("img[data-current=true]")).toHaveAttribute("data-study", "ancient");
  await expect(hero.getByRole("button", { name: en.Slideshow.play })).toBeVisible();
});

test("production autoplay keeps the lead while the successor is loading", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop-1440", "One context is sufficient for the slow-image case");
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/_next/image?*ancient-royal-ceylon*", async (route) => {
    await held;
    await route.continue();
  });
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start + 1000);
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const lead = page.locator("#home img[data-current=true]");
    const successor = page.locator('#home img[data-study="ancient"]');
    await expect(successor).toBeAttached();
    await expect(page.locator("#home img")).toHaveCount(2);
    await page.clock.runFor(3000);
    await expect(lead).toHaveAttribute("data-study", "heritage");
    release();
    await expect(lead).toHaveAttribute("data-study", "ancient");
  } finally {
    release();
  }
});

test("late font responses preserve first-paint hero and desktop navigation geometry", async ({ page, context, baseURL }) => {
  test.skip(test.info().project.name !== "desktop-1440", "Run the font timing cases once in Chromium");
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [locale, width] of [["en", 768], ["si", 1024], ["ta", 1024]] as const) {
    await context.addCookies([{ name: "ceylon-locale", value: locale, url: baseURL! }]);
    await page.setViewportSize({ width, height: 900 });
    let release!: () => void;
    const holdFonts = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/*.woff2", async (route) => { await holdFonts; await route.continue(); });
    const geometry = () => page.evaluate(() => Array.from(document.querySelectorAll("header a, #home h1, #home"), (element) => {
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
