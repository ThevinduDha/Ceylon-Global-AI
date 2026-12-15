import { expect, test } from "@playwright/test";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

const preview = "/design-system/workspace";

test("desktop navigation exposes real preview destinations and passive upcoming features", async ({ page }) => {
  await page.goto("/design-system");
  await page.getByRole("link", { name: en.Workspace.previewLink }).click();
  await expect(page).toHaveURL(preview);
  await expect(page.getByRole("main")).toHaveCount(1);
  const nav = page.getByRole("navigation", { name: en.Workspace.navigation });
  await expect(nav.getByRole("link", { name: en.Workspace.overview })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link")).toHaveCount(2);
  await expect(nav.getByText(en.Workspace.upcoming, { exact: true })).toHaveCount(7);
  await expect(nav.getByRole("button")).toHaveCount(0);
  await page.goto(preview);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: en.Accessibility.skip })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});

test("account menu selects a sample profile and restores keyboard focus on Escape", async ({ page }) => {
  await page.goto(preview);
  await expect(page.getByRole("button", { name: /Appearance/ })).toBeEnabled();
  const button = page.getByRole("button", { name: en.Workspace.accountMenu });
  await button.press("Enter");
  const item = page.getByRole("menuitem", { name: en.Workspace.account, exact: true });
  await expect(item).toBeFocused();
  await expect(item).toHaveCSS("outline-style", "solid");
  await expect(page.getByRole("menuitem", { name: en.Account.logout })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
  await button.press("ArrowDown");
  await item.press("Enter");
  await expect(page).toHaveURL(preview + "?view=account");
  await expect(page.getByRole("link", { name: en.Workspace.account, exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: en.Workspace.sampleProfile })).toBeVisible();
});

for (const input of ["mouse", "touch"] as const) {
  test(`account menu opens and selects the account link with ${input}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      baseURL,
      hasTouch: input === "touch",
      isMobile: input === "touch",
      viewport: input === "touch" ? { width: 375, height: 850 } : { width: 1440, height: 900 },
    });
    try {
      const page = await context.newPage();
      await page.goto(preview);
      await expect(page.getByRole("button", { name: /Appearance/ })).toBeEnabled();
      const trigger = page.getByRole("button", { name: en.Workspace.accountMenu });
      const menu = page.getByRole("menu", { name: en.Workspace.accountMenu });
      if (input === "touch") await trigger.tap();
      else await trigger.click();
      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      const account = menu.getByRole("menuitem", { name: en.Workspace.account, exact: true });
      await expect(account).toBeVisible();
      if (input === "touch") await account.tap();
      else await account.click();
      await expect(page).toHaveURL(preview + "?view=account");
      await expect(page.getByRole("heading", { name: en.Workspace.sampleProfile })).toBeVisible();
      await expect(menu).toBeHidden();
    } finally {
      await context.close();
    }
  });
}

test("drawer traps focus, closes on navigation and releases scroll lock at the desktop breakpoint", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 620 });
  await page.goto(preview);
  const trigger = page.getByRole("button", { name: en.Navigation.open });
  const drawer = page.getByRole("dialog", { name: en.Workspace.navigation });
  await trigger.press("Enter");
  await expect(drawer).toBeVisible();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    await expect(drawer.locator(":focus")).toHaveCount(1);
  }
  await page.mouse.move(365, 590);
  await page.mouse.wheel(0, 460);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await drawer.getByRole("link", { name: en.Workspace.account, exact: true }).click();
  await expect(page).toHaveURL(preview + "?view=account");
  await expect(drawer).toBeHidden();
  await trigger.click();
  await expect(drawer).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 720 });
  await expect(drawer).toBeHidden();
  const current = page.getByRole("link", { name: en.Workspace.account, exact: true });
  await expect(current).toBeFocused();
  await page.setViewportSize({ width: 768, height: 750 });
  await expect(trigger).toBeVisible();
  await expect(drawer).toBeHidden();
});

test("locale and theme controls persist and honor system appearance and reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 850 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto(preview);
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: /Appearance/ }).click();
  await page.getByRole("menuitemradio", { name: en.Appearance.light }).click();
  await expect(root).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: en.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: "தமிழ்" }).click();
  await expect(root).toHaveAttribute("lang", "ta");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ta.Workspace.overview);
  await page.reload();
  await expect(root).toHaveAttribute("lang", "ta");
  await expect(root).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: new RegExp(ta.Appearance.label) }).click();
  await page.getByRole("menuitemradio", { name: ta.Appearance.system }).click();
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await expect(root).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: ta.Navigation.open }).click();
  const duration = await page.getByRole("dialog").evaluate((node) => getComputedStyle(node).transitionDuration);
  expect(parseFloat(duration)).toBeLessThanOrEqual(0.001);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("ceylon-")))).toEqual(["ceylon-theme"]);
});

test("shell and drawer reflow across locales, viewports and 200% text", async ({ page, context, baseURL }) => {
  test.setTimeout(90_000);
  const runtimeErrors: string[] = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  for (const [locale, theme, messages] of [
    ["en", "light", en], ["si", "dark", si], ["ta", "light", ta],
  ] as const) {
    await context.addCookies([{ name: "ceylon-locale", value: locale, url: baseURL! }]);
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await page.goto(preview);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages.Workspace.overview);
    await expect(page.getByRole("button", { name: new RegExp(messages.Appearance.label) })).toBeEnabled();
    const longName = messages.Workspace.sampleBusiness + " " + messages.Workspace.sampleBusiness.replaceAll(" ", "").repeat(3);
    await page.getByText(messages.Workspace.sampleBusiness, { exact: true }).evaluateAll((nodes, name) => {
      for (const node of nodes) node.textContent = name;
    }, longName);
    for (const width of [320, 375, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await assertLayout(width, 100);
      if (width === 320 || width === 1024) {
        const styles = await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
        await assertLayout(width, 200);
        await styles.evaluate((node) => node.parentNode?.removeChild(node));
      }
    }

    async function assertLayout(width: number, textSize: number) {
      expect(await page.evaluate(async () => {
        await document.fonts.ready;
        if (document.documentElement.scrollWidth <= innerWidth) return [];
        const overflowing = [...document.querySelectorAll("header *, main *")].filter((node) =>
          node.getBoundingClientRect().right > innerWidth + 1,
        ).slice(0, 6).map((node) => node.textContent?.slice(0, 70));
        return [`Document width ${document.documentElement.scrollWidth}`, ...overflowing];
      }), `${locale}, ${width}px, ${textSize}% text`).toEqual([]);
      const open = page.getByRole("button", { name: messages.Navigation.open });
      if (width < 1024) await open.click();
      const nav = page.getByRole("navigation", { name: messages.Workspace.navigation });
      await expect(nav.getByRole("link", { name: messages.Workspace.overview })).toHaveAttribute("aria-current", "page");
      if (width < 1024) {
        await page.getByRole("dialog").getByText(messages.Workspace.sampleBusiness, { exact: true }).evaluate((node, name) => {
          node.textContent = name;
        }, longName);
        expect(await page.getByRole("dialog").evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
      }
      const clipped = await nav.locator("li").evaluateAll((items) =>
        items.filter((item) => item.scrollWidth > item.clientWidth + 1).map((item) => item.textContent),
      );
      expect(clipped, `${locale}, ${width}px, ${textSize}% nav labels`).toEqual([]);
      if (width < 1024) {
        await page.keyboard.press("Escape");
        await expect(page.getByRole("dialog")).toBeHidden();
      }
    }
  }
  expect(runtimeErrors).toEqual([]);
});
