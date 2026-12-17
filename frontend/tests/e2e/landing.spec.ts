import { expect, test as base } from "@playwright/test";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

const test = base.extend<{ guardRuntime: void }>({
  guardRuntime: [
    async ({ page, baseURL }, use) => {
      if (!baseURL) throw new Error("The local Playwright base URL is required.");
      const origin = new URL(baseURL).origin;
      const pageErrors: Error[] = [];
      const externalHosts = new Set<string>();
      page.on("pageerror", (error) => pageErrors.push(error));
      const renderingErrors: string[] = [];
      page.on("console", (message) => {
        if (/hydrat|MISSING_MESSAGE|FORMATTING_ERROR/i.test(message.text())) renderingErrors.push(message.text());
      });
      await page.route("**/*", (route) => {
        const requestOrigin = new URL(route.request().url()).origin;
        if (requestOrigin === origin) return route.continue();
        externalHosts.add(requestOrigin);
        return route.abort();
      });
      await use();
      expect(pageErrors, "Unexpected uncaught browser errors").toHaveLength(0);
      expect(renderingErrors, "Unexpected hydration or translation errors").toEqual([]);
      expect(externalHosts.size, "Unexpected requests to external services").toBe(0);
    },
    { auto: true },
  ],
});

test("landing page stays within every configured viewport", async ({ page }) => {
  await page.goto("/");
  const viewport = page.viewportSize();
  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    client: document.documentElement.clientWidth,
    html: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  expect(dimensions.viewport).toBe(viewport?.width);
  expect(dimensions.html).toBeLessThanOrEqual(dimensions.client);
  expect(dimensions.body).toBeLessThanOrEqual(dimensions.client);
});

test("landing sections reveal on scroll without moving their layout or replaying", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const heading = page.locator("#features-heading");
  const layout = (element: HTMLElement) => [element.offsetTop, element.offsetHeight, document.documentElement.scrollHeight];
  await page.evaluate(() => document.fonts.ready);
  const before = await heading.evaluate(layout);
  await expect(heading).not.toHaveAttribute("data-entered");
  await expect(heading).toHaveCSS("opacity", "1");
  await heading.scrollIntoViewIfNeeded();
  await expect(heading).toHaveAttribute("data-entered", "");
  await expect(heading).toHaveCSS("animation-name", "heritage-reveal");
  expect(await heading.evaluate(layout)).toEqual(before);

  const cards = page.locator(".heritage-capability");
  await cards.nth(1).scrollIntoViewIfNeeded();
  await expect(cards.nth(1)).toHaveAttribute("data-entered", "");
  await expect(cards.nth(1)).toHaveCSS("animation-delay", "0.065s");

  for (const target of [page.locator("#about figure"), page.locator(".closing-copy"), page.locator(".landing-footer-content")]) {
    await target.scrollIntoViewIfNeeded();
    await expect(target).toHaveCSS("animation-name", "heritage-reveal");
  }
  await heading.scrollIntoViewIfNeeded();
  expect(await heading.evaluate((element) => element.getAnimations().map((animation) => animation.playState))).toEqual(["finished"]);
  await expect(page.locator("#home")).not.toHaveAttribute("data-entered");
});

test("landing reveals leave content visible without IntersectionObserver", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "IntersectionObserver", { value: undefined, configurable: true }));
  await page.goto("/");
  for (const target of [page.locator("#features-heading"), page.locator(".closing-copy"), page.locator(".landing-footer-content")]) {
    await expect(target).toBeVisible();
    await expect(target).toHaveCSS("opacity", "1");
    await expect(target).toHaveCSS("animation-name", "none");
  }
});

test("responsive navigation reaches internal sections with the keyboard", async ({ page }) => {
  await page.goto("/");
  const toggle = page.locator('button[aria-controls="mobile-navigation"]');
  const compact = await toggle.isVisible();
  const header = page.getByRole("banner");
  const navigation = header.getByRole("navigation", { name: compact ? "Mobile navigation" : "Primary navigation" });

  if (compact) {
    await expect(toggle).toHaveAccessibleName("Open navigation menu");
    await toggle.focus();
    await expect(toggle).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(toggle).toHaveAccessibleName("Close navigation menu");
    await page.keyboard.press("Tab");
    const platform = navigation.getByRole("link", { name: en.Navigation.home, exact: true });
    await expect(platform).toBeFocused();
    await expect(platform).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
  }

  for (const [label, id] of [[en.Navigation.platform, "features"], [en.Navigation.studio, "ai-studio"], [en.Navigation.about, "about"]]) {
    if (compact) await toggle.press("Enter");
    const link = navigation.getByRole("link", { name: label });
    await expect(link).toHaveAttribute("href", `#${id}`);
    await link.press("Enter");
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect(page.locator(`#${id}`)).toBeFocused();
    await expect(page.locator(`#${id} :is(h2,h3)`).first()).toBeInViewport();
    if (compact) {
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await toggle.press("Enter");
    }
    await expect(navigation.locator('[aria-current="location"]')).toHaveText(label);
    if (compact) await toggle.press("Escape");
  }

  await page.goBack();
  if (compact) await toggle.press("Enter");
  await expect(navigation.locator('[aria-current="location"]')).toHaveText(en.Navigation.studio);
  await header.getByRole("link", { name: en.Navigation.brandHome }).press("Enter");
  await expect(page).toHaveURL(/#home$/);
  await expect(page.locator("#home")).toBeFocused();
  if (!compact) await expect(navigation.locator('[aria-current="location"]')).toHaveText(en.Navigation.home);
});

test("public header opens the existing account routes", async ({ page }) => {
  for (const [label, route, heading] of [[en.Navigation.signIn, "login", en.Auth.login.title], ["Get Started", "register", en.Auth.register.title]]) {
    await page.goto("/");
    const header = page.getByRole("banner");
    const toggle = header.getByRole("button", { name: en.Navigation.open });
    if (await toggle.isVisible()) await toggle.click();
    const link = header.getByRole("link", { name: label, exact: true });
    await expect(link).toHaveAttribute("href", `/${route}`);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/${route}$`));
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    await page.goBack();
    if (await toggle.isVisible()) {
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(page.locator("#mobile-navigation")).toBeHidden();
    }
  }
});

test("compact navigation restores focus and closes when moving between layouts", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-1440", "One project exercises both layouts in the same tab");
  await page.setViewportSize({ width: 375, height: 390 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const header = page.getByRole("banner");
  const panel = page.locator("#mobile-navigation");
  const toggle = header.locator('button[aria-controls="mobile-navigation"]');
  const desktopPlatform = header.getByRole("navigation", { name: en.Navigation.primary }).getByRole("link", { name: en.Navigation.platform });
  await toggle.click();
  await expect(panel).toHaveCSS("animation-name", "none");
  await panel.getByRole("link", { name: en.Navigation.platform }).focus();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(header.getByRole("link", { name: en.Navigation.brandHome })).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(panel).toBeHidden();
  await desktopPlatform.focus();
  await page.setViewportSize({ width: 320, height: 390 });
  await expect(toggle).toBeFocused();
  await expect(panel).toBeHidden();
  await toggle.press("Enter");
  const language = header.getByRole("button", { name: en.Navigation.language });
  await language.press("Enter");
  await expect(page.getByRole("menu", { name: en.Navigation.language })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(language).toBeFocused();
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(panel).toBeHidden();
});

test("public navigation stays localized and preserves its URL and appearance", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/?from=review#features");
  const root = page.locator("html");
  const header = page.getByRole("banner");
  await header.getByRole("button", { name: /^Appearance/ }).click();
  await page.getByRole("menuitemradio", { name: en.Appearance.dark }).click();

  let current = en;
  for (const [locale, name, messages] of [["si", "සිංහල", si], ["ta", "தமிழ்", ta], ["en", "English", en]] as const) {
    const language = header.getByRole("button", { name: current.Navigation.language, exact: true });
    await language.click();
    const option = page.getByRole("menuitemradio", { name });
    await expect(option.locator(`[lang="${locale}"]`)).toHaveText(name);
    await option.click();
    await expect(root).toHaveAttribute("lang", locale);
    await expect(root).toHaveAttribute("data-theme", "dark");
    await expect(page).toHaveURL(/\/\?from=review#features$/);
    await expect(page.locator("#features h2")).toHaveText(messages.Landing.features.title);
    await expect(page.locator("#features .heritage-capability .gradient-icon")).toHaveCount(4);
    await expect(page.locator("#features figcaption")).toHaveText([messages.Landing.features.preview, messages.Landing.illustration]);
    await expect(page.locator("#journey-heading")).toHaveText(messages.Landing.journey.title);
    await expect(page.getByRole("contentinfo").getByRole("navigation", { name: messages.Landing.footer.account })).toBeVisible();

    const toggle = header.getByRole("button", { name: messages.Navigation.open });
    const compact = await toggle.isVisible();
    if (compact) await toggle.click();
    const navigation = header.getByRole("navigation", { name: compact ? messages.Navigation.mobile : messages.Navigation.primary });
    await expect(navigation.getByRole("link")).toHaveText([
      messages.Navigation.home, messages.Navigation.directory, messages.Navigation.studio, messages.Navigation.platform, messages.Navigation.about,
    ]);
    await expect(navigation.getByRole("link", { name: messages.Navigation.directory, exact: true })).toHaveAttribute("href", "/artisans");
    await expect(navigation.locator('[aria-current="location"]')).toHaveText(messages.Navigation.platform);
    if (compact) await page.keyboard.press("Escape");
    current = messages;
  }
});

test("call to action opens the responsive registration page", async ({ page }) => {
  await page.goto("/");
  const trigger = page.locator("#home").getByRole("link", { name: en.Landing.hero.explore });
  await trigger.click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole("heading", { name: "Register" })).toBeVisible();
  await expect(page.getByLabel("Full name")).toBeVisible();
});

test("editorial media stays lazy and the closing section and footer connect to account routes", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const images = page.locator(".heritage-below-hero img");
  await expect(images).toHaveCount(9);
  await expect(page.locator("#actor-portals img[alt='']")).toHaveCount(2);
  for (const image of await images.all()) {
    await expect(image).toHaveAttribute("loading", "lazy");
    const decorative = await image.evaluate((element) => Boolean(element.closest("#actor-portals, .heritage-closing")));
    await expect(image).toHaveAttribute("alt", decorative ? "" : /\S/);
    expect(await image.getAttribute("fetchpriority")).toBeNull();
  }
  await expect(page.locator("main .motion-reveal")).toHaveCSS("animation-name", "none");
  const features = page.locator("#features");
  await expect(features.getByText(en.Landing.features.preview)).toBeVisible();
  await expect(page.locator("#discover-artisans").getByRole("link", { name: en.Landing.hero.learn })).toHaveAttribute("href", "/artisans");
  await expect(page.locator("#how-it-works li")).toHaveCount(6);
  const marketLink = features.getByRole("link", { name: en.Landing.features.export.link });
  await marketLink.press("Enter");
  await expect(page.locator("#global-markets")).toBeFocused();
  const marketPhoto = page.locator("#global-markets img");
  await expect.poll(() => marketPhoto.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  const closing = page.getByRole("region", { name: en.Landing.cta.title });
  const footer = page.getByRole("contentinfo");
  await expect(closing.getByRole("link", { name: en.Navigation.login })).toHaveAttribute("href", "/login");
  await expect(footer.getByRole("link", { name: en.Navigation.getStarted })).toHaveAttribute("href", "/register");
  const register = closing.getByRole("link", { name: en.Landing.hero.explore });
  await register.focus();
  await expect(register).toHaveCSS("outline-style", "solid");
  await register.press("Enter");
  await expect(page.getByRole("heading", { name: en.Auth.register.title, exact: true })).toBeVisible();
  await page.goto("/");
  await footer.getByRole("link", { name: en.Navigation.login }).click();
  await expect(page.getByRole("heading", { name: en.Auth.login.title, exact: true })).toBeVisible();
});
