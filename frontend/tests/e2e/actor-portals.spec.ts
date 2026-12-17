import { expect, test, type Page } from "@playwright/test";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";
import { localeCookie } from "@/i18n/locales";

const actorPresentation = process.env.H7_ACTOR_UI === "1";
const screenshotStyle = "nextjs-portal { visibility: hidden !important; }";
const roles = [
  { role: "artisan", destination: "/dashboard" },
  { role: "buyer", destination: "/buyer/dashboard" },
  { role: "operator", destination: "/operator/dashboard" },
] as const;

async function fitsViewport(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(page.viewportSize()!.width);
}

test("landing portals are keyboard reachable and the hero keeps its existing links", async ({ page }, info) => {
  await page.goto("/");
  const hero = page.locator("#home");
  await expect(hero.getByRole("link", { name: en.Landing.hero.explore })).toHaveAttribute("href", "/register");
  await expect(hero.getByRole("link", { name: en.Landing.hero.learn })).toHaveAttribute("href", "/artisans");
  await expect(hero.getByRole("button", { name: /next/i })).toBeVisible();
  await expect(hero.getByRole("group", { name: en.Slideshow.indicators }).getByRole("button")).toHaveCount(6);
  const portals = page.locator("#actor-portals");
  await portals.scrollIntoViewIfNeeded();
  for (const { role } of roles) {
    await expect(portals.getByRole("link", { name: en.Portals[role].name })).toHaveAttribute("href", "/login/" + role);
  }
  await fitsViewport(page);
  if (process.env.H7_CAPTURE_SCREENSHOTS === "1") {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path: info.outputPath("landing.png"), animations: "disabled", style: screenshotStyle });
    await portals.screenshot({ path: info.outputPath("landing-portals.png"), animations: "disabled", style: screenshotStyle });
  }
  const buyer = portals.getByRole("link", { name: en.Portals.buyer.name });
  await buyer.focus();
  await expect(buyer).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/login\/buyer$/);
});

test("portal navigation and public discovery work without JavaScript", async ({ browser, baseURL, viewport }) => {
  const context = await browser.newContext({ baseURL, viewport, javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("heading", { name: en.Portals.title })).toBeVisible();
    await page.locator("#actor-portals").getByRole("link", { name: en.Portals.allPortals }).click();
    await expect(page).toHaveURL(/\/portals$/);
    await expect(page.getByRole("link", { name: en.Portals.browse })).toHaveAttribute("href", "/artisans");
    await expect(page.getByRole("link", { name: en.Portals.operator.name })).toHaveAttribute("href", "/login/operator");
  } finally {
    await context.close();
  }
});

test("reduced motion leaves the landing and portal cards stable", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const portals = page.locator("#actor-portals");
  await portals.scrollIntoViewIfNeeded();
  await expect(portals).toBeVisible();
  await expect(portals).toHaveCSS("animation-name", "none");
  await expect(portals.locator(".actor-portal-card").first()).toHaveCSS("animation-name", "none");
});

test("leaving keyboard focus does not replay the portal entrance", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const portals = page.locator("#actor-portals");
  await portals.scrollIntoViewIfNeeded();
  await expect(portals).toHaveAttribute("data-entered", "");
  await portals.evaluate(async (section) => {
    await Promise.all(section.getAnimations({ subtree: true }).map((animation) => animation.finished));
  });

  const firstPortal = portals.getByRole("link", { name: en.Portals.artisan.name });
  await firstPortal.focus();
  await expect(portals).toHaveCSS("translate", "none");
  await expect(portals.locator(".actor-portal-card").first()).toHaveCSS("translate", "none");
  await firstPortal.blur();
  expect(await portals.evaluate((section) => section.getAnimations({ subtree: true })
    .some((animation) => animation instanceof CSSAnimation &&
      animation.animationName === "heritage-reveal" && animation.playState === "running"))).toBe(false);
});

test("public previews omit direct demo entry and operator registration", async ({ page }) => {
  await page.goto("/portals");
  await expect(page.getByRole("heading", { name: en.Portals.title })).toBeVisible();
  await expect(page.getByRole("button", { name: /demo/i })).toHaveCount(0);
  expect((await page.goto("/register/operator"))?.status()).toBe(404);
  const response = await page.request.post("/auth/callback", {
    headers: { Origin: "http://localhost:3000" }, data: { intent: "login_demo_actor", portal: "operator" },
  });
  expect(response.status()).toBe(actorPresentation ? 404 : 503);
});

test("verification and recovery omit Mailpit outside the local demo", async ({ page }) => {
  for (const [route, title] of [
    ["/verify-email", en.Auth.verify.title],
    ["/reset-password", en.Auth.reset.title],
  ]) {
    await page.goto(route);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(page.locator('a[href="http://127.0.0.1:54324"]')).toHaveCount(0);
  }
});

test("portal and login headings remain readable in Sinhala and Tamil", async ({ page, context, baseURL }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  for (const [locale, messages] of [["si", si], ["ta", ta]] as const) {
    await context.addCookies([{ name: localeCookie, value: locale, url: baseURL! }]);
    await page.goto("/portals");
    await expect(page.getByRole("heading", { name: messages.Portals.title })).toBeVisible();
    await fitsViewport(page);
    await page.getByRole("link", { name: messages.Portals.buyer.name }).click();
    await expect(page.getByRole("heading", { name: messages.Portals.buyer.name })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await fitsViewport(page);
  }
});

for (const { role, destination } of roles) {
  test(`${role} login keeps its role identity, access boundary and redirects`, async ({ page }, info) => {
    if (role === "operator") await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/login/" + role);
    await expect(page.getByRole("heading", { name: en.Portals[role].name })).toBeVisible();
    await fitsViewport(page);
    if (process.env.H7_CAPTURE_SCREENSHOTS === "1") {
      const photo = page.locator(".auth-editorial img");
      if (await photo.isVisible()) {
        await expect.poll(() => photo.evaluate((image: HTMLImageElement) =>
          image.complete && image.naturalWidth > 1 && !image.currentSrc.startsWith("data:"))).toBe(true);
      }
      await page.screenshot({ path: info.outputPath(`login-${role}.png`), animations: "disabled", style: screenshotStyle });
    }
    const email = page.getByLabel(en.Auth.email);
    if (!actorPresentation) {
      await expect(email).toHaveCount(0);
      await expect(page.getByText(en.Portals.unavailable)).toBeVisible();
      return;
    }
    await expect(page.getByRole("link", { name: en.Auth.forgotLink })).toHaveAttribute("href", "/forgot-password");
    await expect(page.locator(`form a[href="/register/${role}"]`)).toHaveCount(role === "operator" ? 0 : 1);
    const signIn = page.getByRole("button", { name: en.Auth.login.title, exact: true });
    const password = page.getByLabel(en.Auth.password, { exact: true });
    await signIn.click();
    await expect(email).toBeFocused();
    await email.fill("persona@example.test");
    await password.fill("synthetic-browser-fixture");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide password" }).click();
    await page.route("**/auth/callback", async (route) => {
      const { intent, portal } = route.request().postDataJSON();
      expect({ intent, portal }).toEqual({ intent: "login", portal: role });
      await route.fulfill({ json: { status: "error", formError: { code: "invalid_credentials" } } });
    }, { times: 1 });
    await signIn.click();
    await expect(page.locator("form").getByRole("alert")).toContainText(en.Auth.errors.invalid_credentials);
    await password.fill("synthetic-browser-fixture");
    await page.route("**" + destination, (route) => route.fulfill({ body: "Controlled role destination" }));
    await page.route("**/auth/callback", (route) => route.fulfill({
      json: { status: "success", result: { kind: "authenticated", destination } },
    }));
    await signIn.click();
    await expect(page).toHaveURL(new RegExp(destination + "$"));
  });
}
