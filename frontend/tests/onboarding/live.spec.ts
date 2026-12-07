import { expect, test, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import { accountSnapshotSchema } from "@/features/business/onboarding-contract";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

const t = en.Onboarding;
const origin = "http://localhost:3000";
const gateway = "http://127.0.0.1:54321";
const firstName = "Ceylon Thread Studio";
const password = process.env.CEYLON_BROWSER_PASSWORD!;
const emails = [process.env.CEYLON_BROWSER_EMAIL_A!, process.env.CEYLON_BROWSER_EMAIL_B!];
const key = process.env.NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY!;
const catalogs = { en, si, ta };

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
  await page.getByLabel(en.Auth.fullName).fill("Synthetic artisan");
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
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/account$/);
  await page.getByLabel(en.Auth.fullName).fill("Synthetic artisan");
  await page.getByRole("button", { name: en.Account.save }).click();
  await page.getByRole("link", { name: t.start }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
}

async function getAccount(request: APIRequestContext, email: string) {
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
  await page.getByRole("button", { name: en.Workspace.accountMenu }).press("Enter");
  await page.getByRole("menuitem", { name: en.Account.logout }).press("Enter");
  await expect(page).toHaveURL(/\/login$/);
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

test("real onboarding, ambiguous-response recovery, protected reload and separate ownership", async ({ browser }) => {
  if (!emails.every((email) => /^business-verify-[a-f0-9]{32}@example\.test$/.test(email)) || !key || !password) {
    throw new Error("Missing disposable local browser verification configuration.");
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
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
    await page.goto("/onboarding");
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
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByRole("heading", { name: t.completeTitle })).toBeVisible();
    await expect(page.getByText(firstName, { exact: true })).toBeVisible();
    const first = await getAccount(page.request, emails[0]);
    expect(first.onboarding_status).toBe("complete");
    expect(first.business).toMatchObject({
      name: firstName, district_code: "galle", province_code: "southern",
      market_experience: "both", sales_channels: ["direct_in_person"], objectives: ["find_export_markets"],
      revision: 1,
    });
    await page.reload();
    await expect(page.getByText(firstName, { exact: true })).toBeVisible();
    await page.goto("/onboarding");
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByLabel(t.fields.name)).toHaveCount(0);
    await keyboardLogout(page);
    await page.goto("/onboarding");
    await expect(page).toHaveURL(/\/login$/);
    expect(runtimeErrors).toHaveLength(0);

    await register(page, emails[1]);
    const other = await getAccount(page.request, emails[1]);
    expect(other.id).not.toBe(first.id);
    expect(other.business).toBeNull();
    await page.setViewportSize({ width: 375, height: 900 });
    await essentials(page, "Second Synthetic Business");
    await page.getByRole("button", { name: t.continue }).click();
    await page.getByRole("button", { name: t.submit }).click();
    await expect(page.getByRole("heading", { name: t.completeTitle })).toBeVisible();
    const second = await getAccount(page.request, emails[1]);
    expect(second.business).toMatchObject({
      name: "Second Synthetic Business", objectives: [], market_experience: null, sales_channels: [],
    });
    expect(second.business?.id).not.toBe(first.business?.id);
    await keyboardLogout(page);
  } finally {
    await context.close();
  }
});
