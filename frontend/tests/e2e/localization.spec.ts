import { expect, test } from "@playwright/test";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

const catalogs = { en, si, ta };
const names = { en: "English", si: "සිංහල", ta: "தமிழ்" };
const origin = "http://127.0.0.1:3100";

test("locale action preserves route, theme and in-memory auth fields", async ({ page, context }) => {
  const issues: string[] = [];
  page.on("pageerror", (error) => issues.push(error.message));
  page.on("console", (message) => {
    if (/hydrat|MISSING_MESSAGE|FORMATTING_ERROR/i.test(message.text())) issues.push(message.text());
  });
  await context.addCookies([{ name: "ceylon-locale", value: "invalid", url: origin }]);
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/verify-email?from=review#draft");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("lang", "en");
  const email = page.locator("input[name=email]");
  const code = page.locator("input[name=code]");
  await email.fill("review@example.test");
  await code.fill("012345");
  const language = page.getByRole("button", { name: en.Navigation.language });
  await language.focus();
  await page.keyboard.press("Enter");
  const option = page.getByRole("menuitemradio", { name: names.en });
  await expect(option).toHaveAttribute("aria-checked", "true");
  await expect(option).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitemradio", { name: names.si })).toBeFocused();
  await expect(page.getByRole("menuitemradio", { name: names.si })).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Escape");
  await expect(language).toBeFocused();
  await language.click();
  await page.getByRole("menuitemradio", { name: names.si }).click();
  await expect(root).toHaveAttribute("lang", "si");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(page).toHaveURL(/\/verify-email\?from=review#draft$/);
  await expect(email).toHaveValue("review@example.test");
  await expect(code).toHaveValue("012345");
  await expect(page.getByLabel(si.Auth.verificationCode)).toBeVisible();
  expect(await page.evaluate(() =>
    [localStorage, sessionStorage].some((store) => Object.values(store).some((value) => /012345|review@example/.test(value))),
  )).toBe(false);
  await page.reload();
  await expect(root).toHaveAttribute("lang", "si");
  await expect(page.getByRole("heading", { name: si.Auth.verify.title, exact: true })).toBeVisible();
  await page.getByRole("link", { name: si.Navigation.backHome }).click();
  await expect(root).toHaveAttribute("lang", "si");
  await expect(page).toHaveTitle(si.Metadata.home.title);
  const html = await (await context.request.get(origin + "/")).text();
  expect(html).toMatch(/<html[^>]*\blang="si"/);
  expect(html).toContain(si.Landing.hero.eyebrow);
  await page.goto("/login");
  const password = page.locator("input[name=password]");
  await password.fill("example-draft-only");
  await page.getByRole("button", { name: si.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: names.ta }).click();
  await expect(root).toHaveAttribute("lang", "ta");
  await expect(password).toHaveValue("example-draft-only");
  expect(await page.evaluate(() =>
    [localStorage, sessionStorage].some((store) => Object.values(store).includes("example-draft-only")),
  )).toBe(false);
  expect(issues).toEqual([]);
});

test("localized routes fit every target width in both themes", async ({ page, context }) => {
  test.skip(test.info().project.name !== "desktop-1440", "One browser context runs the full viewport matrix");
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (/hydrat|MISSING_MESSAGE|FORMATTING_ERROR/i.test(message.text())) errors.push(message.text());
  });
  for (const [locale, messages] of Object.entries(catalogs)) {
    await context.addCookies([{ name: "ceylon-locale", value: locale, url: origin }]);
    for (const theme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: theme });
      for (const route of ["/", "/login", "/register", "/verify-email", "/forgot-password", "/reset-password", "/design-system"]) {
        await page.goto(route);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(page.getByRole("button", { name: messages.Navigation.language })).toBeVisible();
        if (route === "/design-system" && locale !== "en") {
          const nativeScript = locale === "si" ? /\p{Script=Sinhala}/u : /\p{Script=Tamil}/u;
          const editorial = page.locator("#foundations .type-section");
          await expect(editorial).toHaveText(nativeScript);
          await expect(editorial).toHaveCSS("font-family", locale === "si" ? /Noto Sans Sinhala/ : /Noto Sans Tamil/);
          await expect(page.getByRole("button", { name: messages.Design.workspaceAction })).toHaveText(nativeScript);
          await expect(page.locator("#data h2")).toHaveText(nativeScript);
        }
        for (const width of [320, 375, 768, 1024, 1152, 1216, 1280, 1366, 1440, 1920]) {
          await page.setViewportSize({ width, height: 900 });
          if (route === "/" && locale === "ta" && [1216, 1280, 1366].includes(width)) {
            await expect(page.getByRole("button", { name: ta.Navigation.open })).toBeVisible();
          }
          const overflow = await page.evaluate(async () => {
            await document.fonts.ready;
            if (document.documentElement.scrollWidth <= innerWidth
              && [...document.querySelectorAll("header button")].every((button) => {
                const rect = button.getBoundingClientRect();
                return !rect.width || (rect.left >= 0 && rect.right <= innerWidth);
              })) return [];
            const labels = [...document.querySelectorAll("header button,main *")].filter((node) => {
              const rect = node.getBoundingClientRect();
              return rect.width && rect.right > innerWidth + 1 && getComputedStyle(node).position !== "absolute";
            }).slice(0, 10).map((node) => node.tagName + ": " + (node.textContent ?? "").slice(0, 70));
            return [`Document width ${document.documentElement.scrollWidth}`, ...labels];
          });
          expect(overflow, `${locale}, ${theme}, ${route}, ${width}px`).toEqual([]);
        }
      }
    }
  }
  expect(errors).toEqual([]);
});

test("landing and localized auth reflow when text is resized at the desktop breakpoint", async ({ page, context }) => {
  test.skip(test.info().project.name !== "desktop-1440", "One browser context covers the text resize regression");
  await page.setViewportSize({ width: 1024, height: 900 });

  for (const [route, locale] of [["/", "en"], ["/", "si"], ["/", "ta"], ["/register", "si"]] as const) {
    const messages = catalogs[locale];
    await context.addCookies([{ name: "ceylon-locale", value: locale, url: origin }]);
    await page.goto(route);
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const overflow = await page.evaluate(async () => {
      await document.fonts.ready;
      return document.documentElement.scrollWidth - innerWidth;
    });
    expect(overflow, route).toBeLessThanOrEqual(0);
    await expect(page.getByRole("button", { name: messages.Navigation.language })).toBeInViewport();
    if (route === "/") {
      const clippedHeadings = await page.locator("main h2, main h3").evaluateAll((headings) =>
        headings.filter((heading) => heading.scrollWidth > heading.clientWidth + 2).map((heading) => heading.textContent),
      );
      expect(clippedHeadings, locale).toEqual([]);
    }
  }

  await expect(page.getByRole("heading").first()).toHaveAccessibleName(si.Auth.register.title);
  await expect(page.getByLabel(si.Auth.fullName)).toBeVisible();
});
