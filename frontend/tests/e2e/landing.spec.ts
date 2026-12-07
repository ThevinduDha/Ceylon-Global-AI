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

test("responsive navigation reaches internal sections with the keyboard", async ({ page }) => {
  await page.goto("/");
  const viewport = page.viewportSize();

  if ((viewport?.width ?? 0) < 1024) {
    const toggle = page.locator('button[aria-controls="mobile-navigation"]');
    await expect(toggle).toHaveAccessibleName("Open navigation menu");
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(toggle).toHaveAccessibleName("Close navigation menu");
    const features = page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "Features" });
    await features.focus();
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
    await toggle.press("Enter");
    await features.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  } else {
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Features" }).press("Enter");
  }

  await expect(page).toHaveURL(/#features$/);
  await expect(page.getByRole("heading", { name: "Capabilities designed around the artisan journey" })).toBeVisible();
});

test("call to action opens the responsive registration page", async ({ page }) => {
  await page.goto("/");
  const trigger = page.getByRole("link", { name: "Explore the platform" });
  await trigger.click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole("heading", { name: "Register" })).toBeVisible();
  await expect(page.getByLabel("Full name")).toBeVisible();
});
