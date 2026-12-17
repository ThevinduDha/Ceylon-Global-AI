import { expect, test, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import { accountSnapshotSchema } from "@/features/business/onboarding-contract";
import { businessSettings } from "@/features/business/business-settings-contract";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

const t = en.Onboarding;
const settings = en.Settings;
const editorPath = "/settings/business";
const updateUrl = "http://localhost:3000/settings/business/update";
const origin = "http://localhost:3000";
const gateway = "http://127.0.0.1:54321";
const firstName = "Ceylon Thread Studio";
const displayName = "Synthetic artisan";
const password = process.env.CEYLON_BROWSER_PASSWORD!;
const emails = [process.env.CEYLON_BROWSER_EMAIL_A!, process.env.CEYLON_BROWSER_EMAIL_B!];
const key = process.env.NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY!;
const catalogs = { en, si, ta };

function dashboardBusiness(page: Page, name: string) {
  return page.getByRole("definition").and(page.getByText(name, { exact: true }));
}

async function fillPrivate(page: Page, label: string, value: string) {
  try {
    await page.getByLabel(label, { exact: true }).fill(value);
  } catch {
    throw new Error("A private fixture field was unavailable.");
  }
}

async function verificationCode(request: APIRequestContext, email: string) {
  const deadline = Date.now() + 12_000;
  while (Date.now() < deadline) {
    const search = await request.get("http://127.0.0.1:54324/api/v1/search", { params: { query: "to:" + email } });
    if (!search.ok()) throw new Error("Local Mailpit search was unavailable.");
    const listing = await search.json() as { messages?: { ID: string; To: { Address: string }[] }[] };
    const messages = listing.messages?.filter((item) => item.To.some((recipient) => recipient.Address === email)) ?? [];
    if (messages.length > 1) throw new Error("Unexpected number of synthetic messages.");
    if (messages.length === 1 && /^[A-Za-z0-9_-]+$/.test(messages[0].ID)) {
      const result = await request.get(`http://127.0.0.1:54324/api/v1/message/${messages[0].ID}`);
      const body = result.ok() ? await result.json() : {};
      const match = typeof body.HTML === "string" && body.HTML.match(/<strong>([0-9]{6})<\/strong>/);
      if (match) return match[1];
      throw new Error("Expected a synthetic verification code.");
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Synthetic confirmation email did not arrive.");
}

async function register(page: Page, email: string) {
  await page.goto("/register");
  await page.getByLabel(en.Auth.fullName).fill(displayName);
  await fillPrivate(page, en.Auth.email, email);
  await fillPrivate(page, en.Auth.password, password);
  await fillPrivate(page, en.Auth.confirmPassword, password);
  await page.getByRole("button", { name: en.Auth.createAccount }).click();
  await expect(page.getByLabel(en.Auth.verificationCode)).toBeVisible();
  await fillPrivate(page, en.Auth.verificationCode, await verificationCode(page.request, email));
  await page.getByRole("button", { name: en.Auth.verifyButton, exact: true }).click();
  await expect(page.getByText(en.Auth.emailVerified, { exact: true })).toBeVisible();
  await page.goto("/login");
  await fillPrivate(page, en.Auth.email, email);
  await fillPrivate(page, en.Auth.password, password);
  await page.getByRole("button", { name: en.Auth.login.title, exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/account$/);
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/account$/);
  await page.getByLabel(en.Auth.fullName).fill(displayName);
  await page.getByRole("button", { name: en.Account.save }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/onboarding$/);
}

async function verifyDirectReadDenial(request: APIRequestContext, bearer?: string) {
  for (const table of ["profiles", "business_profiles"]) {
    const response = await request.get(gateway + "/rest/v1/" + table + "?select=id", {
      headers: { apikey: key, ...(bearer ? { Authorization: "Bearer " + bearer } : {}) },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(bearer ? 403 : 401);
    expect((await response.json()).code).toBe("42501");
  }
}

async function getAccount(request: APIRequestContext, email: string, checkDirectRead = false) {
  const login = await request.post(gateway + "/auth/v1/token?grant_type=password", {
    headers: { apikey: key }, data: { email, password }, maxRedirects: 0,
  });
  if (!login.ok()) throw new Error("Fresh synthetic API login failed.");
  const { access_token: token } = await login.json();
  if (typeof token !== "string") throw new Error("Expected a verified synthetic access token.");
  const headers = { Authorization: "Bearer " + token };
  try {
    const response = await request.get("http://127.0.0.1:8000/me", { headers, maxRedirects: 0 });
    if (!response.ok()) throw new Error("The local account snapshot did not load.");
    if (checkDirectRead) await verifyDirectReadDenial(request, token);
    return accountSnapshotSchema.parse(await response.json());
  } finally {
    const signOut = await request.post(gateway + "/auth/v1/logout?scope=local", {
      headers: { ...headers, apikey: key }, maxRedirects: 0,
    });
    if (signOut.status() !== 204) throw new Error("Synthetic API session could not be signed out.");
  }
}

async function essentials(page: Page, name: string) {
  await page.getByLabel(t.fields.name).fill(name);
  await page.getByLabel(t.fields.business_type).selectOption("small_business");
  await page.getByLabel(t.fields.district_code).selectOption("galle");
  await page.getByLabel(t.fields.business_stage).selectOption("selling");
  await page.getByRole("radio", { name: t.options.batik }).check();
}

async function changeLanguage(page: Page, from: keyof typeof catalogs, to: keyof typeof catalogs) {
  await page.getByRole("button", { name: catalogs[from].Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: { en: "English", si: "සිංහල", ta: "தமிழ்" }[to] }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", to);
}

async function keyboardLogout(page: Page) {
  await expect(page.getByRole("button", { name: new RegExp(en.Appearance.label) })).toBeEnabled();
  const trigger = page.getByRole("button", { name: en.Workspace.accountMenu });
  await trigger.press("Enter", { timeout: 5_000 });
  const logout = page.getByRole("menuitem", { name: en.Account.logout });
  await expect(logout).toBeVisible();
  await logout.press("Enter", { timeout: 5_000 });
  await expect(page).toHaveURL(/\/login$/);
}

async function pointerLogoutWithFailureFeedback(page: Page) {
  const trigger = page.getByRole("button", { name: en.Workspace.accountMenu });
  await expect(page.getByRole("button", { name: new RegExp(en.Appearance.label) })).toBeEnabled();
  const menu = page.getByRole("menu", { name: en.Workspace.accountMenu });
  const signOut = menu.getByRole("menuitem", { name: en.Account.logout });
  const callback = origin + "/auth/callback";
  let failureRequests = 0;
  await page.route(callback, async (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({ intent: "logout" });
    failureRequests++;
    await route.fulfill({ status: 503, json: {
      status: "error", formError: { code: "service_unavailable", detail: "logout" },
    } });
  }, { times: 1 });
  await trigger.click();
  await signOut.click();
  await expect(menu.getByRole("alert").getByText(en.Auth.errors.logout, { exact: true })).toBeVisible();
  await expect(signOut).toBeVisible();
  expect(failureRequests).toBe(1);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await expect(menu.getByRole("menuitem", { name: en.Workspace.account, exact: true })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(signOut).toBeFocused();
  await signOut.click();
  await expect(page).toHaveURL("/login");
}

async function snapshotViews(page: Page) {
  for (const [device, width] of [["desktop", 1440], ["mobile", 375]] as const) {
    for (const theme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await page.screenshot({
        path: `test-results/onboarding-review/${device}-${theme}.png`,
        fullPage: true, animations: "disabled", style: "nextjs-portal { visibility: hidden !important; }",
      });
    }
  }
}

async function verifyReflow(page: Page, context: BrowserContext) {
  for (const [from, to] of [["en", "si"], ["si", "ta"], ["ta", "en"]] as const) {
    await changeLanguage(page, from, to);
    const translations = catalogs[to].Onboarding;
    await expect(page.getByLabel(translations.fields.name)).toHaveValue(firstName);
    await expect(page.getByText(translations.province.replace("{province}", translations.provinces.southern))).toBeVisible();
    for (const width of [320, 375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(async () => {
        await document.fonts.ready;
        return document.documentElement.scrollWidth - innerWidth;
      })).toBeLessThanOrEqual(0);
    }
    await page.setViewportSize({ width: 320, height: 900 });
    const zoom = await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    expect(await page.evaluate(() => {
      if (document.documentElement.scrollWidth <= innerWidth) return [];
      const overflowing = [...document.querySelectorAll("header *, main *")]
        .filter((element) => element.getBoundingClientRect().right > innerWidth + 1)
        .slice(0, 5).map((element) => element.textContent?.slice(0, 60));
      return [document.documentElement.scrollWidth, ...overflowing];
    }), to + " at 320px and 200% text").toEqual([]);
    await expect(page.getByRole("button", { name: translations.continue })).toBeVisible();
    await zoom.evaluate((node) => node.parentNode?.removeChild(node));
  }
  expect((await context.cookies()).find((cookie) => cookie.name === "ceylon-locale")?.value).toBe("en");
  expect(await page.evaluate(() =>
    [localStorage, sessionStorage].some((store) => Object.values(store).some((value) => value.includes("Ceylon Thread Studio"))),
  )).toBe(false);
}

async function verifyDashboard(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.Dashboard.welcome.replace("{name}", displayName));
  const overview = page.getByRole("region", { name: en.Dashboard.business });
  for (const value of [firstName, t.districts.galle, t.provinces.southern, t.options.batik, t.options.both, t.options.direct_in_person]) {
    await expect(overview.getByText(value, { exact: true })).toBeVisible();
  }
  const objectives = page.getByRole("region", { name: t.fields.objectives });
  await expect(objectives.getByRole("listitem")).toHaveCount(1);
  await expect(objectives.getByText(t.options.find_export_markets)).toBeVisible();
  const desktop = page.getByRole("navigation", { name: en.Workspace.navigation });
  await expect(desktop.getByRole("link", { name: en.Workspace.overview })).toHaveAttribute("aria-current", "page");
  await desktop.getByRole("link", { name: en.Workspace.account, exact: true }).press("Enter");
  await expect(page).toHaveURL(/\/account$/);
  await desktop.getByRole("link", { name: en.Workspace.overview }).press("Enter");
  await expect(page).toHaveURL(/\/dashboard$/);

  for (const [from, to] of [["en", "si"], ["si", "ta"], ["ta", "en"]] as const) {
    await changeLanguage(page, from, to);
    const messages = catalogs[to];
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(messages.Dashboard.welcome.replace("{name}", displayName));
    await expect(page.getByRole("region", { name: messages.Onboarding.fields.objectives })
      .getByText(messages.Onboarding.options.find_export_markets)).toBeVisible();
    for (const width of [320, 375, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await assertDashboardReflow(page, to, width);
      if (width === 320 || width === 1024) {
        const zoom = await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
        await assertDashboardReflow(page, to, width);
        await zoom.evaluate((node) => node.parentNode?.removeChild(node));
      }
    }
    if (to !== "en") {
      await page.setViewportSize({ width: 375, height: 900 });
      await captureDashboard(page, `${to}-mobile`);
    }
  }

  await page.setViewportSize({ width: 375, height: 900 });
  const open = page.getByRole("button", { name: en.Navigation.open });
  const drawer = page.getByRole("dialog", { name: en.Workspace.navigation });
  await open.press("Enter");
  const overviewLink = drawer.getByRole("link", { name: en.Workspace.overview });
  await expect(overviewLink).toHaveAttribute("aria-current", "page");
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    await expect(drawer.locator(":focus")).toHaveCount(1);
  }
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await page.getByRole("button", { name: new RegExp(en.Appearance.label) }).click();
  await page.getByRole("menuitemradio", { name: en.Appearance.dark }).click();
  await changeLanguage(page, "en", "ta");
  const tamil = catalogs.ta;
  const tamilOpen = page.getByRole("button", { name: tamil.Navigation.open });
  await tamilOpen.click();
  await page.getByRole("dialog").getByRole("link", { name: tamil.Workspace.account, exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("dialog")).toBeHidden();
  await tamilOpen.click();
  await page.getByRole("dialog").getByRole("link", { name: tamil.Workspace.overview }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ta");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: new RegExp(tamil.Appearance.label) }).click();
  await page.getByRole("menuitemradio", { name: tamil.Appearance.system }).click();
  await changeLanguage(page, "ta", "en");

  for (const [device, width] of [["desktop", 1440], ["mobile", 375]] as const) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await captureDashboard(page, `${device}-${theme}`);
    }
  }
}

async function assertDashboardReflow(page: Page, locale: string, width: number) {
  expect(await page.evaluate(async () => {
    await document.fonts.ready;
    return Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth;
  }), `dashboard reflow at ${width}px in ${locale}`).toBeLessThanOrEqual(0);
}

async function captureDashboard(page: Page, filename: string) {
  await page.screenshot({
    path: `test-results/dashboard-review/${filename}.png`,
    fullPage: true, animations: "disabled", style: "nextjs-portal { visibility: hidden !important; }",
  });
}

async function captureSettings(page: Page, label: string, themes: ("light" | "dark")[] = ["light", "dark"]) {
  for (const theme of themes) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await page.screenshot({
      path: `test-results/settings-review/${label}-${theme}.png`, fullPage: true, animations: "disabled",
      style: "nextjs-portal { visibility: hidden !important; }",
    });
  }
}

async function verifyBusinessEditing(page: Page, context: BrowserContext, original: Awaited<ReturnType<typeof getAccount>>) {
  if (!original.business) throw new Error("Missing initial synthetic business");
  const newName = "தமிழ் සිංහල Textile Studio";
  const name = page.getByLabel(t.fields.name, { exact: true });
  const save = page.getByRole("button", { name: settings.save });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("navigation", { name: en.Workspace.navigation })
    .getByRole("link", { name: en.Workspace.settings, exact: true }).press("Enter");
  await expect(page).toHaveURL("/settings");
  await captureSettings(page, "settings-desktop");
  await page.getByRole("link", { name: settings.editor }).click();
  await expect(page).toHaveURL(editorPath);
  await expect(name).toHaveValue(firstName);
  const unloadAllowed = () => page.evaluate(() => window.dispatchEvent(new Event("beforeunload", { cancelable: true })));
  expect(await unloadAllowed()).toBe(true);
  await expect(save).toBeDisabled();
  await expect(page.getByRole("checkbox", { name: t.options.direct_in_person })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: t.options.find_export_markets })).toBeChecked();
  await expect(page.getByLabel(t.fields.market_experience)).toHaveValue("both");
  await captureSettings(page, "editor-desktop");
  await page.setViewportSize({ width: 375, height: 850 });
  await captureSettings(page, "editor-mobile");
  await page.getByRole("button", { name: en.Navigation.open }).press("Enter");
  await expect(page.getByRole("dialog").getByRole("link", { name: en.Workspace.settings, exact: true })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: en.Navigation.open })).toBeFocused();
  await name.fill(newName);
  expect(await unloadAllowed()).toBe(false);
  await page.getByRole("button", { name: settings.cancel }).click();
  await page.getByRole("button", { name: settings.keepEditing }).click();
  await expect(name).toHaveValue(newName);
  await page.getByRole("button", { name: new RegExp(en.Appearance.label) }).click();
  await page.getByRole("menuitemradio", { name: en.Appearance.light }).click();
  await expect(name).toHaveValue(newName);
  await page.getByRole("button", { name: new RegExp(en.Appearance.label) }).click();
  await page.getByRole("menuitemradio", { name: en.Appearance.system }).click();
  for (const [from, to] of [["en", "si"], ["si", "ta"], ["ta", "en"]] as const) {
    await changeLanguage(page, from, to);
    await expect(page.getByLabel(catalogs[to].Onboarding.fields.name, { exact: true })).toHaveValue(newName);
    for (const width of [320, 375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await assertDashboardReflow(page, to, width);
    }
    await page.setViewportSize({ width: 320, height: 850 });
    const zoom = await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await assertDashboardReflow(page, to, 320);
    await zoom.evaluate((node) => node.parentNode?.removeChild(node));
    if (to !== "en") await captureSettings(page, `editor-${to}`, ["light"]);
  }
  const stale = await context.newPage();
  await stale.goto(editorPath);
  const staleName = stale.getByLabel(t.fields.name, { exact: true });
  await expect(staleName).toHaveValue(firstName);
  await page.getByLabel(t.fields.district_code).selectOption("kandy");
  await expect(page.getByText(t.province.replace("{province}", t.provinces.central))).toBeVisible();
  await save.click();
  await expect(page.getByText(settings.saved, { exact: true })).toBeVisible();
  expect(await unloadAllowed()).toBe(true);
  const firstEdit = await getAccount(page.request, emails[0]);
  expect(firstEdit.business).toMatchObject({ name: newName, province_code: "central", revision: original.business.revision + 1 });
  await staleName.fill("Stale draft");
  await stale.getByRole("button", { name: settings.save }).click();
  await expect(stale.getByRole("main").getByRole("alert")).toContainText(settings.errors.BUSINESS_VERSION_CONFLICT);
  await expect(staleName).toHaveValue("Stale draft");
  expect((await getAccount(stale.request, emails[0])).business).toEqual(firstEdit.business);
  await stale.getByRole("button", { name: settings.loadLatest }).click();
  await expect(staleName).toHaveValue("Stale draft");
  await stale.getByRole("button", { name: settings.replaceDraft }).click();
  await expect(staleName).toHaveValue(newName);
  await stale.close();

  await page.getByRole("checkbox", { name: t.options.direct_in_person }).uncheck();
  await page.getByRole("checkbox", { name: t.options.find_export_markets }).uncheck();
  await page.getByLabel(t.fields.market_experience).selectOption("");
  let committed: number | undefined;
  await page.route(updateUrl, async (route) => {
    committed = (await route.fetch({ maxRedirects: 0 })).status();
    await route.abort("failed");
  }, { times: 1 });
  await save.click();
  await expect.poll(() => committed).toBe(200);
  await expect(page.getByText(settings.saved, { exact: true })).toBeVisible();
  const edited = (await getAccount(page.request, emails[0])).business;
  expect(edited).toMatchObject({
    name: newName, sales_channels: [], market_experience: null, objectives: [],
    revision: original.business.revision + 2, created_at: original.business.created_at,
    onboarding_completed_at: original.business.onboarding_completed_at,
  });
  if (!edited) throw new Error("Missing edited synthetic business");
  const latest = businessSettings(edited);
  const equivalent = await page.request.put(updateUrl, {
    headers: { Origin: origin }, data: { business: latest.business, expected_revision: latest.revision },
  });
  expect(equivalent.status()).toBe(200);
  expect((await getAccount(page.request, emails[0])).business).toEqual(edited);
  await page.reload();
  await expect(name).toHaveValue(newName);
  await expect(page.getByRole("checkbox", { name: t.options.direct_in_person })).not.toBeChecked();
  await page.goto("/dashboard");
  await expect(dashboardBusiness(page, newName)).toBeVisible();
  await expect(page.getByText(en.Dashboard.noObjectives)).toBeVisible();
  return edited;
}

test("live onboarding, dashboard, revision-safe settings and separate ownership", async ({ browser }) => {
  if (!emails.every((email) => /^business-verify-[a-f0-9]{32}@example\.test$/.test(email)) || !key || !password) {
    throw new Error("Missing disposable local browser verification configuration.");
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  context.setDefaultTimeout(10_000);
  context.setDefaultNavigationTimeout(15_000);
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      const metrics = window as Window & { onboardingLayoutShift?: number };
      metrics.onboardingLayoutShift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & { hadRecentInput: boolean; value: number })[]) {
          if (!entry.hadRecentInput) metrics.onboardingLayoutShift! += entry.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    const runtimeErrors: Error[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error));
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    const blocked = await page.request.post(origin + "/onboarding/complete", { data: {} });
    expect(blocked.status()).toBe(403);
    await register(page, emails[0]);
    await page.reload();
    const metrics = await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const scripts = (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
        .filter((entry) => entry.initiatorType === "script");
      return {
        layoutShift: (window as Window & { onboardingLayoutShift?: number }).onboardingLayoutShift,
        scriptTransferBytes: scripts.reduce((bytes, entry) => bytes + entry.transferSize, 0),
      };
    });
    console.log("Local development onboarding at 1440px", metrics);
    await page.getByRole("button", { name: t.continue }).press("Enter");
    await expect(page.getByText(t.validation.name)).toBeVisible();
    await expect(page.getByLabel(t.fields.name)).toBeFocused();
    await essentials(page, firstName);
    await snapshotViews(page);
    await verifyReflow(page, context);
    await page.getByRole("button", { name: t.continue }).press("Enter");
    await expect(page.getByRole("heading", { name: t.experience })).toBeFocused();
    await page.getByRole("button", { name: t.back, exact: true }).click();
    await expect(page.getByLabel(t.fields.name)).toHaveValue(firstName);
    await page.getByRole("button", { name: t.continue }).click();
    await page.getByRole("checkbox", { name: t.options.direct_in_person }).check();
    await page.getByLabel(t.fields.market_experience).selectOption("both");
    await page.getByRole("checkbox", { name: t.options.find_export_markets }).check();

    let committedStatus: number | undefined;
    await page.route("**/onboarding/complete", async (route) => {
      const committed = await route.fetch({ maxRedirects: 0 });
      committedStatus = committed.status();
      await route.abort("failed");
    }, { times: 1 });
    await page.getByRole("button", { name: t.submit }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText(t.retryHint);
    expect(committedStatus).toBe(201);
    await expect(page.getByRole("checkbox", { name: t.options.find_export_markets })).toBeChecked();
    const replay = page.waitForResponse((response) => response.url().endsWith("/onboarding/complete"));
    await page.getByRole("button", { name: t.retry }).click();
    expect((await replay).status()).toBe(200);
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(t.completeTitle, { exact: true })).toBeVisible();
    await expect(dashboardBusiness(page, firstName)).toBeVisible();
    await verifyDirectReadDenial(page.request);
    const first = await getAccount(page.request, emails[0], true);
    expect(first.onboarding_status).toBe("complete");
    expect(first.business).toMatchObject({
      name: firstName, district_code: "galle", province_code: "southern",
      market_experience: "both", sales_channels: ["direct_in_person"], objectives: ["find_export_markets"],
      revision: 1,
    });
    await page.reload();
    await expect(dashboardBusiness(page, firstName)).toBeVisible();
    expect(await page.evaluate(() => Object.values(localStorage).some((value) => value.includes("Ceylon Thread Studio")))).toBe(false);
    await page.goto("/onboarding");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByLabel(t.fields.name)).toHaveCount(0);
    await verifyDashboard(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await page.reload();
    await expect(dashboardBusiness(page, firstName)).toBeVisible();
    console.log("Local development dashboard at 1440px (browser cache disabled)", await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const scripts = (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
        .filter((entry) => new URL(entry.name).pathname.endsWith(".js"));
      return {
        layoutShift: (window as Window & { onboardingLayoutShift?: number }).onboardingLayoutShift,
        scriptTransferBytes: scripts.reduce((bytes, entry) => bytes + entry.transferSize, 0),
      };
    }));
    await cdp.detach();
    await keyboardLogout(page);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    await fillPrivate(page, en.Auth.email, emails[0]);
    await fillPrivate(page, en.Auth.password, password);
    await page.getByRole("button", { name: en.Auth.login.title, exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(dashboardBusiness(page, firstName)).toBeVisible();
    const edited = await verifyBusinessEditing(page, context, first);
    await pointerLogoutWithFailureFeedback(page);
    expect(runtimeErrors).toHaveLength(0);
    await page.goto(editorPath);
    await expect(page).toHaveURL("/login");

    await register(page, emails[1]);
    const other = await getAccount(page.request, emails[1]);
    expect(other.id).not.toBe(first.id);
    expect(other.business).toBeNull();
    await page.goto("/settings");
    await expect(page.getByRole("link", { name: t.start })).toBeVisible();
    await page.goto(editorPath);
    await expect(page).toHaveURL("/onboarding");
    await page.setViewportSize({ width: 375, height: 900 });
    await essentials(page, "Second Synthetic Business");
    await page.getByRole("button", { name: t.continue }).click();
    await page.getByRole("button", { name: t.submit }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(t.completeTitle, { exact: true })).toBeVisible();
    await expect(page.getByText(en.Dashboard.noObjectives)).toBeVisible();
    await expect(page.getByText(t.fields.sales_channels, { exact: true })).toHaveCount(0);
    await expect(page.getByText(t.fields.market_experience, { exact: true })).toHaveCount(0);
    await expect(page.getByText(firstName, { exact: true })).toHaveCount(0);
    await expect(dashboardBusiness(page, "Second Synthetic Business")).toBeVisible();
    const second = await getAccount(page.request, emails[1]);
    expect(second.business).toMatchObject({
      name: "Second Synthetic Business", objectives: [], market_experience: null, sales_channels: [],
    });
    expect(second.business?.id).not.toBe(first.business?.id);
    await page.goto(editorPath);
    await expect(page.getByLabel(t.fields.name, { exact: true })).toHaveValue("Second Synthetic Business");
    const refused = await page.request.put(updateUrl, {
      headers: { Origin: origin },
      data: { business: { ...businessSettings(edited).business, id: edited.id }, expected_revision: edited.revision },
    });
    expect(refused.status()).toBe(422);
    expect((await getAccount(page.request, emails[0])).business).toEqual(edited);
    await keyboardLogout(page);
  } finally {
    await context.close();
  }
});
