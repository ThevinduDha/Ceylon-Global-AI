import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";

import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";
import { captureFinalPolish } from "../final-polish-capture";

const screenshotDirectory = resolve(process.cwd(), "../docs/architecture/assets/phase-12-6b-public-auth-redesign");

async function capture(page: Page, filename: string, { fullPage = false, section }: { fullPage?: boolean; section?: string } = {}) {
  if (process.env.CEYLON_PUBLIC_AUTH_CAPTURE !== "1") return;
  mkdirSync(screenshotDirectory, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  if (fullPage && page.url().endsWith("/")) {
    for (const photo of await page.locator("main img:not(#home img)").all()) {
      await photo.scrollIntoViewIfNeeded();
      await photo.evaluate((image: HTMLImageElement) => image.decode());
    }
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  const options = { path: resolve(screenshotDirectory, filename + ".png"), animations: "disabled" as const };
  if (section) await page.locator(section).screenshot(options);
  else await page.screenshot({ ...options, fullPage });
}

test("desktop public redesign and authentication renders in both appearances", async ({ page, context, baseURL, request }, info) => {
  test.skip(info.project.name !== "desktop-1440", "Desktop review captures");
  test.setTimeout(90_000);
  expect((await request.get("/design-system/brand")).status()).toBe(404);
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("/");
  await page.locator("#home img").evaluate((image: HTMLImageElement) => image.decode());
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(246, 241, 231)");
  await expect(page.getByRole("banner")).toHaveCSS("background-color", "rgb(255, 252, 246)");
  await expect(page.locator("#how-it-works")).toHaveCSS("background-color", "rgb(232, 239, 245)");
  await expect(page.locator("#features [data-tone=sapphire]")).toHaveCSS("background-color", "rgb(35, 78, 120)");
  const feature = page.locator("#features [data-tone=sapphire]");
  await feature.hover();
  await expect(feature).toHaveCSS("translate", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(feature).toHaveCSS("translate", "0px -2px");
  await expect(feature).toHaveCSS("transition-duration", "0.18s, 0.18s");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => window.scrollTo(0, 0));
  await captureFinalPolish(page, "02-public-landing-desktop");
  await captureFinalPolish(page, "03-how-it-works-desktop", page.locator("#how-it-works"));
  await capture(page, "desktop-cinematic-hero-1440", { section: "#home" });
  await capture(page, "desktop-light-landing-1440");
  await capture(page, "desktop-blue-features-1440", { section: "#features ul" });
  await capture(page, "desktop-how-it-works-1440", { section: "#how-it-works" });
  await capture(page, "desktop-complete-landing-1440", { fullPage: true });

  const selectTheme = async (name: string) => {
    await page.getByRole("button", { name: /^Appearance/ }).click();
    await page.getByRole("menuitemradio", { name, exact: true }).click();
  };
  await selectTheme(en.Appearance.dark);
  await expect(page.getByRole("banner")).toHaveCSS("background-color", "rgb(24, 37, 49)");
  await expect(page.locator("#how-it-works")).toHaveCSS("background-color", "rgb(34, 58, 82)");
  await capture(page, "desktop-dark-landing-1440", { fullPage: true });
  await page.goto("/login");
  await expect(page.getByRole("textbox", { name: en.Auth.email })).toHaveCSS("background-color", "rgb(19, 31, 43)");
  await selectTheme(en.Appearance.system);
  await expect(page.getByRole("textbox", { name: en.Auth.email })).toHaveCSS("background-color", "rgb(255, 253, 248)");

  for (const [route, title, filename] of [
    ["/login", en.Auth.login.title, "desktop-login-1440"],
    ["/register", en.Auth.register.title, "desktop-registration-1440"],
    ["/forgot-password", en.Auth.forgot.title, "desktop-password-recovery-1440"],
  ]) {
    await page.goto(route);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    const photo = page.locator("aside img");
    await expect(photo).toBeVisible();
    await photo.evaluate((image: HTMLImageElement) => image.decode());
    await expect(page.locator("aside figcaption")).toContainText(en.Auth.shell.imageDisclosure);
    await capture(page, filename, { fullPage: true });
  }

  for (const [locale, messages] of [["si", si], ["ta", ta]] as const) {
    await context.addCookies([{ name: "ceylon-locale", value: locale, url: baseURL! }]);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(messages.BrandFoundation.headlineStart);
    await page.evaluate(async ({ family, text }) => {
      await document.fonts.load(`600 36px "${family}"`, text);
    }, { family: locale === "si" ? "Landing Sinhala" : "Landing Tamil", text: messages.BrandFoundation.headlineStart });
    await page.reload();
    await page.evaluate(() => document.fonts.ready);
    const session = await context.newCDPSession(page);
    await session.send("DOM.enable");
    await session.send("CSS.enable");
    const { root } = await session.send("DOM.getDocument");
    const { nodeId } = await session.send("DOM.querySelector", { nodeId: root.nodeId, selector: "#hero-heading span" });
    const { fonts } = await session.send("CSS.getPlatformFontsForNode", { nodeId });
    expect(fonts).toEqual(expect.arrayContaining([expect.objectContaining({
      familyName: locale === "si" ? "Noto Sans Sinhala" : "Noto Sans Tamil", isCustomFont: true,
    })]));
    await session.detach();
    await page.locator("#home img").evaluate((image: HTMLImageElement) => image.decode());
    if (locale === "si") await captureFinalPolish(page, "04-public-landing-sinhala");
    await capture(page, `desktop-${locale}-landing-1440`, { fullPage: true });
  }
});

test("mobile landing, navigation and account review", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile-375", "Mobile review captures");
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("/");
  await page.setViewportSize({ width: 320, height: 850 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const menu = page.getByRole("button", { name: en.Navigation.open });
  await expect(menu).toHaveCSS("width", "44px");
  await expect(menu).toHaveCSS("height", "44px");
  await expect(page.getByRole("button", { name: en.Slideshow.next })).toHaveCSS("height", "44px");
  await menu.click();
  await expect(page.getByRole("navigation", { name: en.Navigation.mobile })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: en.Navigation.open })).toBeFocused();
  await page.setViewportSize({ width: 375, height: 900 });
  await page.locator("#home img").evaluate((image: HTMLImageElement) => image.decode());
  await capture(page, "mobile-landing-375", { fullPage: true });
  await page.getByRole("button", { name: en.Navigation.open }).click();
  await expect(page.getByRole("navigation", { name: en.Navigation.mobile })).toBeVisible();
  await capture(page, "mobile-navigation-375");
  await page.getByRole("banner").getByRole("link", { name: en.Navigation.getStarted }).click();
  await expect(page.getByRole("heading", { name: en.Auth.register.title, exact: true })).toBeVisible();
  await expect(page.locator("aside img")).toBeHidden();
  expect(await page.locator("aside img").evaluate((image: HTMLImageElement) => image.currentSrc)).not.toContain("/_next/image");
  await capture(page, "mobile-authentication-375", { fullPage: true });
});

test("production account routes preserve validation and controlled callbacks", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop-1440", "One controlled browser covers every account intent");
  const intents: string[] = [];
  let finishLogin!: () => void;
  const loginResponse = new Promise<void>((resolve) => { finishLogin = resolve; });
  await page.route("**/auth/callback", async (request) => {
    expect(request.request().method()).toBe("POST");
    const { intent } = request.request().postDataJSON();
    intents.push(intent);
    if (intent === "login") {
      await loginResponse;
      await request.fulfill({ json: { status: "error", formError: { code: "invalid_credentials" } } });
    } else {
      const outcomes = {
        register: { kind: "verification_pending" },
        verify_email: { kind: "email_verified", destination: "/login" },
        forgot_password: { kind: "recovery_requested", destination: "/reset-password" },
        reset_password: { kind: "password_reset", destination: "/login" },
      };
      await request.fulfill({ json: { status: "success", result: outcomes[intent as keyof typeof outcomes] } });
    }
  });
  const email = "artisan-review@example.test";
  const password = "Example-only-2026!";
  const auth = en.Auth;
  await page.goto("/login");
  await page.getByRole("button", { name: auth.login.title, exact: true }).click();
  const emailField = page.locator('[name="email"]');
  await expect(emailField).toHaveAttribute("aria-invalid", "true");
  await emailField.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(emailField).toBeFocused();
  await expect(emailField).toHaveCSS("outline-style", "solid");
  await expect(emailField).toHaveCSS("outline-width", "2px");
  await captureFinalPolish(page, "05-login-validation-focus");
  expect(intents).toEqual([]);
  await page.getByLabel(auth.email).fill(email);
  await page.getByLabel(auth.password, { exact: true }).fill(password);
  await page.getByRole("button", { name: auth.showPassword.replace("{label}", auth.password.toLowerCase()), exact: true }).click();
  await expect(page.locator('[name="password"]')).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: auth.login.title, exact: true }).click();
  try {
    const submitting = page.getByRole("button", { name: auth.signingIn, exact: true });
    await expect(submitting).toBeDisabled();
    await expect(submitting).toHaveAttribute("aria-busy", "true");
    await expect(submitting).toHaveCSS("opacity", "1");
    await captureFinalPolish(page, "06-login-submitting");
  } finally {
    finishLogin();
  }
  await expect(page.getByRole("main").getByRole("alert")).toContainText(auth.errors.invalid_credentials);

  await page.goto("/register");
  await page.getByLabel(auth.fullName).fill("Sample Artisan");
  await page.getByLabel(auth.email).fill(email);
  await page.getByLabel(auth.password, { exact: true }).fill(password);
  await page.getByLabel(auth.confirmPassword, { exact: true }).fill(password);
  await page.getByRole("button", { name: auth.createAccount, exact: true }).click();
  await expect(page.getByLabel(auth.verificationCode)).toBeVisible();

  await page.goto("/verify-email");
  await page.getByLabel(auth.email).fill(email);
  await page.getByLabel(auth.verificationCode).fill("012345");
  await page.getByRole("button", { name: auth.verifyButton, exact: true }).click();
  await expect(page.getByRole("link", { name: auth.freshLogin })).toBeVisible();

  await page.goto("/forgot-password");
  await page.getByLabel(auth.email).fill(email);
  await page.getByRole("button", { name: auth.sendRecovery, exact: true }).click();
  await page.getByRole("link", { name: auth.enterRecovery }).click();
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByLabel(auth.email).fill(email);
  await page.getByLabel(auth.recoveryCode).fill("023456");
  await page.getByLabel(auth.newPassword, { exact: true }).fill(password);
  await page.getByLabel(auth.confirmNewPassword, { exact: true }).fill(password);
  await page.getByRole("button", { name: auth.resetButton, exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: auth.passwordUpdated })).toBeVisible();
  await captureFinalPolish(page, "07-password-reset-feedback");
  expect(intents).toEqual(["login", "register", "verify_email", "forgot_password", "reset_password"]);
});
