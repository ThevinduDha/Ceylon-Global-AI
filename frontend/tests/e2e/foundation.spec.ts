import { expect, test as base } from "@playwright/test";
import en from "../../src/i18n/messages/en.json";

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

test("production responses set browser safety headers and protect account pages from framing", async ({ request }) => {
  for (const path of ["/", "/login", "/dashboard"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    const headers = response.headers();
    expect(headers["x-powered-by"]).toBeUndefined();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    if (path !== "/") expect(headers["content-security-policy"]).toBe("frame-ancestors 'none'");
    if (path === "/dashboard") expect(headers["cache-control"]).toContain("no-store");
  }
});

test("home presents the public platform story", async ({ page }) => {
  expect((await page.goto("/"))?.status()).toBe(200);
  const { Landing: landing } = en;
  await expect(page.getByRole("heading", { level: 1, name: `${landing.hero.headlineStart} ${landing.hero.headlineEnd}` })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    `${landing.hero.campaignStart} ${landing.hero.campaignEnd}`,
    landing.problem.title,
    landing.features.title,
    landing.journey.title,
    landing.craftsmanship.title,
    landing.markets.title,
    landing.cta.title,
  ]);
  await expect(page.locator("#features").getByRole("heading", { level: 3 })).toHaveCount(6);
  await expect(page.locator("#how-it-works").getByRole("listitem")).toHaveCount(6);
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

test("production does not serve the synthetic workspace or unimplemented application routes", async ({ page }) => {
  await page.goto("/design-system");
  await expect(page.getByRole("link", { name: "Workspace preview" })).toHaveCount(0);
  for (const path of ["/design-system/workspace"]) {
    const result = await page.request.get(path);
    expect(result.status(), path).toBe(404);
    expect(await result.text()).not.toContain("Kandyan Thread Studio");
  }
});

test("production settings fails closed and offers retry without private data", async ({ page }) => {
  for (const path of ["/settings", "/settings/business"]) {
    const response = await page.goto(path);
    expect(response?.headers()["cache-control"]).toContain("no-store");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("The settings service is temporarily unavailable");
    await expect(page.getByRole("link", { name: "Retry" })).toHaveAttribute("href", path);
    await expect(page.getByLabel("Business name")).toHaveCount(0);
  }
});

test("production dashboard fails closed and offers a private retry", async ({ page }) => {
  const response = await page.goto("/dashboard");
  expect(response?.headers()["cache-control"]).toBe("private, no-store");
  const retry = page.getByRole("region", { name: "Dashboard temporarily unavailable" });
  await expect(retry.getByRole("alert")).toContainText("Dashboard temporarily unavailable");
  await expect(page.getByRole("link", { name: "Retry" })).toHaveAttribute("href", "/dashboard");
  await expect(page.getByRole("heading", { name: "Business overview" })).toHaveCount(0);
});

test("production onboarding fails closed without the approved local Auth mode", async ({ page }) => {
  await page.goto("/onboarding");
  await expect(page.getByText("Business setup is unavailable")).toBeVisible();
  await expect(page.getByLabel("Business name")).toHaveCount(0);
  const denied = await page.request.post("/onboarding/complete", {
    headers: { Origin: "http://localhost:3000" },
    data: {},
  });
  expect(denied.status()).toBe(503);
  expect(denied.headers()["cache-control"]).toBe("private, no-store");
});

test("production product editors fail closed and leave no mutation controls available", async ({ page }) => {
  const product = "d700f0c5-13bb-456c-8b75-3827e802e389";
  for (const path of ["/products/new", "/products/" + product + "/edit"]) {
    const response = await page.goto(path);
    expect(response?.headers()["cache-control"]).toContain("no-store");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Products are temporarily unavailable");
    await expect(page.getByRole("link", { name: "Retry" })).toHaveAttribute("href", path);
    await expect(page.getByLabel("Product name")).toHaveCount(0);
  }
  const response = await page.request.post("/api/products", { headers: { Origin: "http://localhost:3000" }, data: {} });
  expect(response.status()).toBe(503);
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  expect(await response.json()).toEqual({ error: { code: "SERVICE_UNAVAILABLE" } });
});

test("production private portfolio and preview fail closed", async ({ page }) => {
  for (const path of ["/portfolio", "/portfolio/preview"]) {
    const response = await page.goto(path);
    expect(response?.headers()["cache-control"]).toContain("no-store");
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    await expect(page.getByRole("link", { name: "Retry" })).toHaveAttribute("href", path);
    await expect(page.getByRole("button", { name: "Save portfolio" })).toHaveCount(0);
  }
  const mutation = await page.request.post("/api/portfolio", { headers: { Origin: "http://localhost:3000" } });
  expect(mutation.status()).toBe(503);
  expect(mutation.headers()["cache-control"]).toBe("private, no-store");
  expect(await mutation.json()).toEqual({ error: { code: "SERVICE_UNAVAILABLE" } });
});

test("dialog opens from the keyboard, traps focus, and restores it on Escape", async ({ page }) => {
  await page.goto("/design-system");
  const trigger = page.getByRole("button", { name: "Open example dialog" });
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Preview a market note" });
  await expect(dialog).toBeVisible();
  const close = dialog.locator(":scope > button");
  await expect(close).toHaveAccessibleName("Close");
  await expect(close).toHaveCSS("width", "44px");
  await expect(close).toHaveCSS("height", "44px");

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
