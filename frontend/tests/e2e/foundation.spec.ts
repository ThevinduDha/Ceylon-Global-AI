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

test("home presents the public platform story", async ({ page }) => {
  expect((await page.goto("/"))?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: /Sri Lankan craftsmanship meets global markets/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Capabilities designed around the artisan journey" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Product Understanding" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Prepare local craftsmanship for a wider world" })).toBeVisible();
});

test("showcase renders shared components within the current viewport", async ({ page }) => {
  expect((await page.goto("/design-system"))?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Semantic palette" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sample form" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No saved samples" })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Sample checklist" })).toBeVisible();
  await expect(page.getByText("Sample craft listings")).toBeVisible();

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

test("dialog opens from the keyboard, traps focus, and restores it on Escape", async ({ page }) => {
  await page.goto("/design-system");
  const trigger = page.getByRole("button", { name: "Open example dialog" });
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Preview a market note" });
  await expect(dialog).toBeVisible();

  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Tab");
    await expect(dialog.locator(":focus")).toHaveCount(1);
  }

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("skip link and checkbox work with the keyboard", async ({ page }) => {
  await page.goto("/design-system");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  const checkbox = page.getByRole("checkbox", { name: "Made by hand" });
  await expect(checkbox).toBeChecked();
  await checkbox.press("Space");
  await expect(checkbox).not.toBeChecked();
});
