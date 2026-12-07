import { expect, test as base } from "@playwright/test";
import en from "@/i18n/messages/en.json";

const test = base.extend<{ guardRuntime: void }>({
  guardRuntime: [
    async ({ page, baseURL }, use) => {
      if (!baseURL) throw new Error("The local Playwright base URL is required.");
      const origin = new URL(baseURL).origin;
      const pageErrors: Error[] = [];
      const externalHosts = new Set<string>();
      page.on("pageerror", (error) => pageErrors.push(error));
      await page.route("**/*", (route) => {
        const requestOrigin = new URL(route.request().url()).origin;
        if (requestOrigin === origin) return route.continue();
        externalHosts.add(requestOrigin);
        return route.abort();
      });
      await use();
      expect(pageErrors, "Unexpected uncaught browser errors").toHaveLength(0);
      expect(externalHosts.size, "Unexpected requests to external services").toBe(0);
    },
    { auto: true },
  ],
});

test("authentication preview fits every configured viewport", async ({ page }) => {
  expect((await page.goto("/auth-preview"))?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Welcome back" })).toBeVisible();
  await expect(page.getByText("UI preview only")).toBeVisible();

  const screenOptions = ["login", "register", "verify", "forgot", "reset"];
  for (const screen of screenOptions) {
    await page.getByLabel("Screen").selectOption(screen);
    const dimensions = await page.evaluate(() => ({
      viewport: window.innerWidth,
      client: document.documentElement.clientWidth,
      html: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
    }));
    expect(dimensions.html, `${screen} HTML overflow`).toBeLessThanOrEqual(
      dimensions.client,
    );
    expect(dimensions.body, `${screen} body overflow`).toBeLessThanOrEqual(
      dimensions.client,
    );
    expect(dimensions.viewport).toBe(dimensions.client);
  }
});

test("login remains keyboard operable and exposes accessible validation", async ({ page }) => {
  await page.goto("/auth-preview");
  const email = page.getByRole("textbox", { name: "Email address" });
  const password = page.getByRole("textbox", { name: "Password" });
  await email.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Forgot password?" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(password).toBeFocused();
  await page.keyboard.press("Tab");
  const toggle = page.getByRole("button", { name: "Show password" });
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(password).toHaveAttribute("type", "text");

  await email.fill("invalid-email");
  await password.fill("password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
});

test("mock recovery submits locally and reveals an account-neutral result", async ({ page }) => {
  await page.goto("/auth-preview");
  await page.getByLabel("Screen").selectOption("forgot");
  await expect(page.getByRole("heading", { level: 1, name: "Recover your account" })).toBeVisible();
  await page.getByRole("textbox", { name: "Email address" }).fill("unknown@example.com");
  await page.getByRole("button", { name: "Send recovery code" }).click();
  await expect(
    page.getByText("If an account matches this email, we’ll send a recovery code."),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Enter recovery code" })).toHaveAttribute(
    "href",
    "/reset-password",
  );
});

test("login, registration and verification use the shared responsive auth shell", async ({ page }) => {
  const artwork: string[] = [];
  page.on("request", (request) => { if (request.url().includes("artisan-craftsmanship")) artwork.push(request.url()); });
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.goto("/login");
  const area = page.getByRole("main");
  await expect(area.getByRole("heading", { level: 1 })).toHaveText(en.Auth.login.title);
  const image = area.locator("picture img");
  await expect(image).toHaveAttribute("alt", en.Auth.shell.imageAlt);
  if (page.viewportSize()!.width >= 1024) {
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.currentSrc)).toContain("artisan-craftsmanship");
    await expect(area.getByText(en.Auth.shell.imageDisclosure)).toBeVisible();
  } else {
    await expect(image).toBeHidden();
    expect(artwork).toEqual([]);
  }
  await area.getByRole("link", { name: en.Auth.register.eyebrow }).press("Enter");
  await expect(page).toHaveURL(/\/register$/);
  await expect(area.getByRole("heading", { level: 1 })).toHaveText(en.Auth.register.title);
  await expect(area.getByLabel(en.Auth.fullName)).toHaveAttribute("autocomplete", "name");
  await area.getByRole("link", { name: en.Auth.login.title }).click();
  await area.getByRole("link", { name: en.Auth.verifyButton }).click();
  await expect(page).toHaveURL(/\/verify-email$/);
  await expect(area.getByLabel(en.Auth.verificationCode)).toHaveAttribute("autocomplete", "one-time-code");
  await expect(area.getByRole("link", { name: en.Auth.returnLogin })).toHaveAttribute("href", "/login");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("a short narrow viewport can scroll to the reset action at 200% text", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-1440", "One browser context exercises a keyboard-sized short viewport");
  await page.setViewportSize({ width: 375, height: 430 });
  await page.goto("/reset-password");
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  const password = page.getByLabel(en.Auth.confirmNewPassword, { exact: true });
  await password.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Show confirm new password" })).toBeFocused();
  await page.keyboard.press("Tab");
  const submit = page.getByRole("button", { name: en.Auth.resetButton });
  await expect(submit).toBeFocused();
  await expect(submit).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
