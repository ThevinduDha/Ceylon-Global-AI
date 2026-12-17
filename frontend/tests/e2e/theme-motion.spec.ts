import { expect, test } from "@playwright/test";

test("keeps the brand review specimen out of the production app", async ({ request }) => {
  expect((await request.get("/design-system/brand")).status()).toBe(404);
});

test("header appearance menu works across public and authentication pages", async ({ page }) => {
  const errors: string[] = [];
  await page.setViewportSize({ width: test.info().project.name === "mobile-375" ? 320 : page.viewportSize()!.width, height: 900 });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (/hydrat|script tag while rendering/i.test(message.text())) errors.push(message.text());
  });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: /^Appearance/ });
  const menu = page.getByRole("menu", { name: "Appearance" });
  const item = (name: string) => menu.getByRole("menuitemradio", { name });
  const html = page.locator("html");

  await expect(trigger).toHaveAccessibleName("Appearance: System");
  const headerBefore = await page.locator("header").boundingBox();
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(item("Light")).toBeFocused();
  await expect(item("System")).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("ArrowDown");
  await expect(item("Dark")).toBeFocused();
  await expect(item("Dark")).toHaveCSS("outline-style", "solid");
  expect(await menu.evaluate((node) => Number.parseFloat(getComputedStyle(node).transitionDuration))).toBeLessThan(0.001);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await item("Dark").click();
  await expect(menu).toBeHidden();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(trigger).toHaveAccessibleName("Appearance: Dark");
  expect(await page.locator("header").boundingBox()).toEqual(headerBefore);

  const mobile = page.getByRole("button", { name: "Open navigation menu" });
  if (await mobile.isVisible()) await mobile.click();
  await page.getByRole("link", { name: "Login", exact: true }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(trigger).toHaveAccessibleName("Appearance: Dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await trigger.click();
  await item("Light").click();
  await expect(menu).toBeHidden();
  await expect(html).toHaveAttribute("data-theme", "light");
  await trigger.click();
  await item("System").click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(trigger).toHaveAccessibleName("Appearance: System");
  await expect(html).toHaveAttribute("data-theme", "dark");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(errors).toEqual([]);
});

test("appearance supports keyboard selection, persistence and live system changes", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (/hydrat|script tag while rendering/i.test(message.text())) errors.push(message.text());
  });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/design-system");

  const html = page.locator("html");
  const system = page.getByRole("radio", { name: "System" });
  const dark = page.getByRole("radio", { name: "Dark" });
  const light = page.getByRole("radio", { name: "Light" });
  await expect(system).toBeChecked();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await system.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(dark).toBeFocused();
  await expect(dark).toBeChecked();
  await expect(dark.locator("+ span")).toHaveCSS("outline-style", "solid");

  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await expect(dark).toBeChecked();
  await expect(html).toHaveAttribute("data-theme", "dark");

  // Block hydration bundles and verify the inline script still applies the saved mode.
  await page.route("**/_next/static/**/*.js", (route) => route.abort());
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.unroute("**/_next/static/**/*.js");
  await page.reload();

  // The inline script applies the theme before hydration enables the radios.
  await expect(dark).toBeEnabled();
  await expect(dark).toBeChecked();
  await dark.focus();
  await expect(dark).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(light).toBeFocused();
  await expect(light).toBeChecked();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.keyboard.press("ArrowLeft");
  await expect(system).toBeChecked();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(html).toHaveAttribute("data-theme", "light");
  expect(errors).toEqual([]);
});

test("semantic pairs meet contrast targets in both resolved themes", async ({ page }, testInfo) => {
  await page.goto("/design-system");
  const textPairs = [
    ["foreground", "background"], ["card-foreground", "card"],
    ["popover-foreground", "popover"], ["muted-foreground", "background"],
    ["muted-foreground", "card"], ["primary", "card"],
    ["primary-foreground", "primary"], ["primary-foreground", "primary-strong"],
    ["foreground", "workspace-canvas"], ["muted-foreground", "workspace-canvas"],
    ["primary-foreground", "workspace-action"], ["primary-foreground", "workspace-action-hover"],
    ["brand-band-foreground", "brand-band"], ["accent", "brand-band"],
    ["accent-foreground", "accent"], ["secondary-foreground", "secondary"],
    ["success", "success-soft"], ["warning", "warning-soft"],
    ["destructive", "destructive-soft"], ["information", "information-soft"],
  ];
  const controlPairs = [
    ["input", "background"], ["input", "card"], ["input", "workspace-canvas"],
    ["ring", "background"], ["ring", "card"], ["ring", "workspace-canvas"],
  ];
  for (const theme of ["Light", "Dark"]) {
    const radio = page.getByRole("radio", { name: theme });
    await radio.focus();
    await page.keyboard.press("Space");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme.toLowerCase());
    const ratios = await page.evaluate((pairs) => {
      const styles = getComputedStyle(document.documentElement);
      function luminance(token: string) {
        let hex = styles.getPropertyValue("--" + token).trim();
        if (/^#[a-f0-9]{3}$/i.test(hex)) {
          hex = "#" + Array.from(hex.slice(1), (digit) => digit.repeat(2)).join("");
        }
        if (!/^#[a-f0-9]{6}$/i.test(hex)) throw new Error("Unexpected color token " + token);
        const weights = [0.2126, 0.7152, 0.0722];
        return [1, 3, 5].reduce((total, index, channel) => {
          const value = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
          return total + weights[channel] * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
        }, 0);
      }
      return pairs.map(([a, b]) => {
        const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
        return (high + 0.05) / (low + 0.05);
      });
    }, [...textPairs, ...controlPairs]);
    const textMinimum = Math.min(...ratios.slice(0, textPairs.length));
    const controlMinimum = Math.min(...ratios.slice(textPairs.length));
    await testInfo.attach(theme + " contrast", { body: JSON.stringify({ textMinimum, controlMinimum }), contentType: "application/json" });
    expect(textMinimum).toBeGreaterThanOrEqual(4.5);
    expect(controlMinimum).toBeGreaterThanOrEqual(3);
  }
});

test("showcase fits six widths with stable motion and a reduced-motion fallback", async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean };
        if (!shift.hadRecentInput) performance.measure("layout-shift", { start: 0, end: shift.value });
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/design-system");
  const example = page.locator(".motion-reveal");
  await example.scrollIntoViewIfNeeded();
  await expect(example).toHaveCSS("animation-name", "craft-reveal");
  await expect(example).toBeVisible();
  await expect(page.locator("[lang=si]")).toHaveCSS("font-family", /Noto Sans Sinhala/);
  await expect(page.locator("[lang=ta]")).toHaveCSS("font-family", /Noto Sans Tamil/);
  const initialShift = await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    return performance.getEntriesByName("layout-shift").reduce((sum, entry) => sum + entry.duration, 0);
  });
  await testInfo.attach("Observed layout shift sum", { body: String(initialShift), contentType: "text/plain" });
  expect(initialShift).toBeLessThan(0.1);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(example).toHaveCSS("animation-name", "none");
  await expect(example).toBeVisible();
  const duration = await page.getByRole("button", { name: "Primary", exact: true })
    .evaluate((button) => Number.parseFloat(getComputedStyle(button).transitionDuration));
  expect(duration).toBeLessThan(0.001);
  await expect(page.getByRole("heading", { name: "Scroll reveal" })).toBeVisible();

  for (const width of [320, 375, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
