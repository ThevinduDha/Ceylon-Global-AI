import { expect, test as base } from "@playwright/test";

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
