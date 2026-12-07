import { expect, test } from "@playwright/test";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

const regionName = "Sri Lankan textile-inspired illustrations";

test("slideshow navigation, accessible indicators and image fallback", async ({ page }) => {
  await page.route("**/_next/image?*", (route) => {
    const source = new URL(route.request().url()).searchParams.get("url");
    return source?.includes("artisan-craftsmanship") ? route.abort() : route.continue();
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/design-system#visuals");
  const carousel = page.getByRole("region", { name: regionName });
  const viewport = carousel.getByRole("group", { name: "Slides", exact: true });
  const next = carousel.getByRole("button", { name: "Next photo" });
  const first = carousel.getByRole("button", { name: "Photo 1: Emerald floral batik" });
  const second = carousel.getByRole("button", { name: "Photo 2: Batik craftsmanship detail" });
  const third = carousel.getByRole("button", { name: "Photo 3: Jade handloom texture" });
  await expect(next).toBeEnabled();
  await expect(carousel.getByRole("button", { name: "Automatic playback off" })).toBeDisabled();
  await expect(first).toHaveAttribute("aria-current", "true");

  await next.focus();
  await expect(next).toHaveCSS("outline-style", "solid");
  await next.press("Enter");
  await expect(second).toHaveAttribute("aria-current", "true");
  await expect(viewport.getByText("Photo unavailable").first()).toBeVisible();
  await expect(viewport.getByRole("group", { name: "2 of 3" })).toBeVisible();
  await third.click();
  await expect(third).toHaveAttribute("aria-current", "true");
  await viewport.press("ArrowRight");
  await expect(first).toHaveAttribute("aria-current", "true");
  await carousel.getByRole("button", { name: "Previous photo" }).click();
  await expect(third).toHaveAttribute("aria-current", "true");
  await expect(carousel.locator("[aria-live=polite]")).toContainText("3 of 3: Jade handloom texture");
});

test("rotation is optional and pauses for visibility, hover, keyboard and manual controls", async ({ page }) => {
  test.skip(test.info().project.name !== "desktop-1440", "One pointer context is sufficient");
  await page.clock.install();
  await page.addInitScript(() => {
    let hidden = false;
    Object.defineProperty(document, "hidden", { get: () => hidden });
    document.addEventListener("test-hide-page", () => {
      hidden = true;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    document.addEventListener("test-show-page", () => {
      hidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
    });
  });
  await page.goto("/design-system#visuals");
  const carousel = page.getByRole("region", { name: regionName });
  const viewport = carousel.getByRole("group", { name: "Slides", exact: true });
  const play = carousel.getByRole("button", { name: "Play slideshow" });
  const pause = carousel.getByRole("button", { name: "Pause slideshow" });
  const first = carousel.getByRole("button", { name: "Photo 1: Emerald floral batik" });
  const second = carousel.getByRole("button", { name: "Photo 2: Batik craftsmanship detail" });
  await expect(play).toBeEnabled();
  await page.clock.runFor(7200);
  await expect(first).toHaveAttribute("aria-current", "true");

  await play.click();
  await expect(pause).toBeVisible();
  await viewport.hover();
  await page.clock.runFor(7200);
  await expect(first).toHaveAttribute("aria-current", "true");
  await page.evaluate(() => document.dispatchEvent(new Event("test-hide-page")));
  await page.mouse.move(0, 0);
  await page.clock.runFor(7200);
  await expect(first).toHaveAttribute("aria-current", "true");
  await page.evaluate(() => document.dispatchEvent(new Event("test-show-page")));
  await expect(carousel.locator("[aria-live=off]")).toHaveCount(1);
  await page.clock.runFor(7200);
  await expect(second).toHaveAttribute("aria-current", "true");

  await page.keyboard.press("Tab");
  await expect(play).toBeVisible();
  await page.clock.runFor(7200);
  await expect(second).toHaveAttribute("aria-current", "true");
  await play.click();
  await pause.click();
  await expect(play).toBeVisible();
  await page.mouse.move(0, 0);
  await page.clock.runFor(7200);
  await expect(second).toHaveAttribute("aria-current", "true");
});

test("a horizontal touch swipe changes the selected photo", async ({ page, context }) => {
  test.skip(test.info().project.name !== "mobile-375", "Uses the touch-enabled mobile project");
  await page.goto("/design-system#visuals");
  const carousel = page.getByRole("region", { name: regionName });
  await expect(carousel.getByRole("button", { name: "Next photo" })).toBeEnabled();
  const viewport = carousel.getByRole("group", { name: "Slides", exact: true });
  await viewport.scrollIntoViewIfNeeded();
  const box = (await viewport.boundingBox())!;
  const cdp = await context.newCDPSession(page);
  const y = Math.round(box.y + box.height / 2);
  const point = (fraction: number) => [{ x: Math.round(box.x + box.width * fraction), y }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(0.82) });
  for (const position of [0.72, 0.6, 0.48, 0.34, 0.2]) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(position) });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(carousel.getByRole("button", { name: "Photo 2: Batik craftsmanship detail" })).toHaveAttribute("aria-current", "true");
});

test("localized slides keep a stable frame and accessible controls in both themes", async ({ page, context }) => {
  const project = test.info().project.name;
  test.skip(project === "tablet-768", "Mobile Sinhala and wide desktop Tamil cover the two themed layouts");
  const [locale, messages, scheme, width] = project === "mobile-375"
    ? ["si", si, "dark", 375] as const
    : ["ta", ta, "light", 1440] as const;
  const reservedRequests: string[] = [];
  page.on("request", (request) => {
    if (/export-collection|artisan-entrepreneur/.test(request.url())) reservedRequests.push(request.url());
  });
  await context.addCookies([{ name: "ceylon-locale", value: locale, url: "http://127.0.0.1:3100" }]);
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
  await page.goto("/design-system#visuals");
  const carousel = page.getByRole("region", { name: messages.Visuals.showcase });
  const next = carousel.getByRole("button", { name: messages.Slideshow.next });
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await expect(page.locator("html")).toHaveAttribute("data-theme", scheme);
  await expect(page.getByText(messages.Visuals.credits, { exact: true })).toBeVisible();
  await expect(page.getByText(messages.Visuals.imageCredit, { exact: true })).toBeVisible();
  await expect(next).toBeEnabled();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const before = await carousel.boundingBox();
  const photos = [
    [messages.Visuals.photos.batik.alt, "luxury-batik", "78% 50%"],
    [messages.Visuals.photos.craft.alt, "artisan-craftsmanship", "60% 55%"],
    [messages.Visuals.photos.handloom.alt, "premium-handloom", "52% 55%"],
  ] as const;
  for (const [index, [alt, source, position]] of photos.entries()) {
    if (index > 0) await next.click();
    const photo = carousel.getByRole("img", { name: alt });
    await expect(photo).toBeVisible();
    await expect(photo).toHaveAttribute("loading", "lazy");
    if (index === 0) await expect(photo).toHaveAttribute("fetchpriority", "high");
    await expect.poll(() => photo.evaluate((image: HTMLImageElement, expectedSource) =>
      image.complete && image.naturalWidth > 0 && image.currentSrc.includes(expectedSource),
    source)).toBe(true);
    await expect(photo).toHaveCSS("object-fit", "cover");
    await expect(photo).toHaveCSS("object-position", position);
    const after = await carousel.boundingBox();
    expect(after?.height).toBe(before?.height);
    expect(after?.width).toBe(before?.width);
  }
  const editorial = page.getByRole("figure").filter({ hasText: messages.Visuals.imageCredit })
    .getByRole("img", { name: messages.Visuals.photos.handloom.alt });
  await editorial.scrollIntoViewIfNeeded();
  await expect.poll(() => editorial.evaluate((image: HTMLImageElement) =>
    image.complete && image.naturalWidth > 0 && image.currentSrc.includes("premium-handloom"),
  )).toBe(true);
  await expect(carousel.getByRole("link")).toHaveCount(0);
  expect(reservedRequests).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});
