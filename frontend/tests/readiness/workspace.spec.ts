import { createSign, generateKeyPairSync } from "node:crypto";
import { expect, test, type NextFixture, type Page } from "next/experimental/testmode/playwright";
import { assessmentRequest, type AssessmentInput } from "../../src/features/export-readiness/contract";
import en from "../../src/i18n/messages/en.json";
import si from "../../src/i18n/messages/si.json";
import ta from "../../src/i18n/messages/ta.json";
import { alternate, assessment, availability, date, product, requestId } from "../fixtures/export-readiness";
import { product as catalogueProduct } from "../fixtures/product-studio";
import { downloadReportLanguages } from "../report-download";

const port = Number(process.env.CEYLON_READINESS_BROWSER_PORT ?? 3000);
const browserOrigin = `http://localhost:${port}`;
const origin = "http://localhost:3000";
const owner = "614a1b78-b707-4e2a-b324-e3162c69082d";
const t = en.ExportReadiness;
const workspace = "/export-readiness";
const artifact = "tests/products/test-results/export-readiness/";

test("downloads withheld fictional readiness evidence in Sinhala", async ({ page, next }, info) => {
  await controlled(page, next);
  await page.context().addCookies([{ url: browserOrigin, name: "ceylon-locale", value: "si" }]);
  await page.goto(workspace);
  await assess(page, si.ExportReadiness);
  await downloadReportLanguages(page, info, "readiness", "si");
  await capture(page, 768, "si", "final-readiness");
});

async function controlled(page: Page, next: NextFixture) {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const key = { ...publicKey.export({ format: "jwk" }), kid: "readiness-fixture", use: "sig", key_ops: ["verify"], alg: "ES256" };
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const parts = encode({ alg: "ES256", typ: "JWT", kid: key.kid }) + "." + encode({
    iss: "http://127.0.0.1:54321/auth/v1", sub: owner, aud: "authenticated", role: "authenticated",
    session_id: "b553fe9c-4b3a-4340-81cc-1d37ea904025", iat: now, exp: now + 1800,
    is_anonymous: false, aal: "aal1", amr: [{ method: "password", timestamp: now }],
  });
  const token = parts + "." + createSign("SHA256").update(parts).sign({ key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url");
  const user = { id: owner, email_confirmed_at: date };
  const session = { access_token: token, refresh_token: "browser-fixture", expires_at: now + 1800, user };
  const account = { id: owner, profile: { id: owner, full_name: "Fixture artisan" }, onboarding_status: "complete",
    business: { id: "48ece65b-59d4-4baf-8e5e-3e69fbd01c87", name: "Fictional atelier", business_type: "small_business",
      district_code: "galle", province_code: "southern", business_stage: "selling", primary_craft: "batik", sales_channels: [], objectives: [],
      market_experience: null, onboarding_completed_at: date, created_at: date, updated_at: date, revision: 3 } };
  const calls: { input: AssessmentInput; productId: string }[] = [];
  const state = {
    revision: 5,
    reply: (input: AssessmentInput, id: string): Response | Promise<Response> => Response.json(assessment(input, id, true)),
  };
  const problem = (code: string, status: number) => Response.json({ error: { code, message: "Controlled message", request_id: requestId } }, { status });
  function answer(id: string, data: AssessmentInput) {
    calls.push({ input: data, productId: id });
    const revision = id === product.id ? state.revision : alternate.revision;
    return data.expected_product_revision !== revision ? problem("PRODUCT_VERSION_CONFLICT", 409) : state.reply(data, id);
  }
  // The spare port belongs to the controlled browser runner. Stub this one
  // browser POST there so the application can keep its exact origin allowlist.
  if (browserOrigin !== origin) await page.route("**/api/products/*/export-readiness/assessment", async (route) => {
    expect(route.request().method()).toBe("POST");
    const id = new URL(route.request().url()).pathname.split("/")[3];
    const data = assessmentRequest.parse(route.request().postDataJSON());
    const response = await answer(id, data);
    const body = await response.json();
    try {
      await route.fulfill({
        status: response.status, json: response.ok ? body : { error: { code: body.error.code } },
        headers: { "Cache-Control": "private, no-store" },
      });
    } catch {
      // The cancellation exercise can abort the browser request before completion.
    }
  });
  next.onFetch(async (request) => {
    const url = new URL(request.url);
    if (url.hostname !== "127.0.0.1") return undefined;
    if (url.port === "54321") {
      if (url.pathname.endsWith("/jwks.json")) return Response.json({ keys: [key] });
      if (url.pathname === "/auth/v1/user" && request.headers.get("authorization") === "Bearer " + token) return Response.json(user);
    }
    if (url.port !== "8000") return undefined;
    expect(request.headers.get("authorization")).toBe("Bearer " + token);
    if (url.pathname === "/me") return Response.json(account);
    const current = { ...catalogueProduct, ...product, revision: state.revision, primary_image: null, images: [] };
    const second = { ...current, ...alternate };
    if (url.pathname === "/me/products") {
      const term = url.searchParams.get("q")?.toLowerCase();
      return Response.json({ items: [current, second].filter((row) => !term || row.name.toLowerCase().includes(term))
        .map(({ id, name, category, craft_type, status, revision, created_at, updated_at, primary_image }) =>
          ({ id, name, category, craft_type, status, revision, created_at, updated_at, primary_image })), next_cursor: null });
    }
    if (url.pathname === `/me/products/${product.id}`) return Response.json(current);
    const [prefix, id, operation] = url.pathname.match(/^\/me\/products\/([^/]+)\/export-readiness\/(availability|assessment)$/) ?? [];
    if (!prefix) return undefined;
    if (id !== product.id && id !== alternate.id) return problem("RESOURCE_NOT_FOUND", 404);
    const revision = id === product.id ? state.revision : alternate.revision;
    if (operation === "availability") return Response.json(availability(id, revision));
    expect(request.headers.get("origin")).toBe(origin);
    return answer(id, assessmentRequest.parse(await request.json()));
  });
  await page.context().addCookies([{ url: browserOrigin, name: "sb-127-auth-token", value: "base64-" + encode(session), httpOnly: true, sameSite: "Lax" }]);
  return { calls, state };
}

async function assess(page: Page, dictionary: typeof t, destination = "EU", id: string = product.id) {
  await page.getByLabel(dictionary.product).selectOption(id);
  await page.getByLabel(dictionary.destination).selectOption(destination);
  await page.getByRole("button", { name: dictionary.assess }).click();
}

async function capture(page: Page, width: number, locale: string, name: string) {
  await page.setViewportSize({ width, height: 940 });
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await page.evaluate(async () => { await document.fonts.ready; });
  const measurements = await page.evaluate(() => {
    const root = document.documentElement;
    const selects = [...document.querySelectorAll("main select")].map((element) => element.getBoundingClientRect().height);
    const headingsFit = [...document.querySelectorAll("main h1, main h2, main h3")]
      .every((element) => element.scrollWidth <= element.clientWidth + 1);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const pixel = canvas.getContext("2d", { willReadFrequently: true })!;
    function color(value: string) {
      pixel.clearRect(0, 0, 1, 1);
      pixel.fillStyle = value;
      pixel.fillRect(0, 0, 1, 1);
      return pixel.getImageData(0, 0, 1, 1).data;
    }
    function luminosity(rgb: Uint8ClampedArray) {
      return [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
        const value = rgb[index] / 255;
        return sum + weight * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
      }, 0);
    }
    const contrast = [...document.querySelectorAll("main h1, main select:not(:disabled), main #readiness-summary + dl dt")].map((element) => {
      const foreground = luminosity(color(getComputedStyle(element).color));
      for (let parent: Element | null = element; parent; parent = parent.parentElement) {
        const background = color(getComputedStyle(parent).backgroundColor);
        if (background[3] !== 255) continue;
        const surface = luminosity(background);
        return (Math.max(foreground, surface) + 0.05) / (Math.min(foreground, surface) + 0.05);
      }
      return 0;
    });
    return { overflow: root.scrollWidth - root.clientWidth, selects, headingsFit, contrast };
  });
  expect(measurements.overflow).toBeLessThanOrEqual(1);
  expect(measurements.headingsFit).toBe(true);
  expect(measurements.selects.every((height) => height >= 44)).toBe(true);
  expect(measurements.contrast.every((ratio) => ratio >= 4.5)).toBe(true);
  await page.screenshot({ path: artifact + name + ".png", fullPage: true, animations: "disabled", style: "nextjs-portal { visibility: hidden; }" });
}

test("protected navigation, score and coverage, scope, source and dependency presentation", async ({ page, next }) => {
  const { calls, state } = await controlled(page, next);
  state.reply = (input, id) => Response.json(assessment(input, id, input.target_jurisdiction === "GB"));
  await page.setViewportSize({ width: 1440, height: 940 });
  await page.goto(`/products/${product.id}`);
  const entry = page.getByRole("main").getByRole("link", { name: t.title });
  const productReadiness = `/products/${product.id}/export-readiness`;
  await expect(entry).toHaveAttribute("href", productReadiness);
  await expect(page.getByRole("button", { name: /Appearance/ })).toBeEnabled();
  await entry.click();
  await expect(page).toHaveURL(new RegExp(`${productReadiness}$`), { timeout: 15_000 });
  await expect(page.getByRole("navigation", { name: en.Workspace.navigation }).getByRole("link", { name: t.title }))
    .toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: /Appearance/ }).click();
  await page.getByRole("menuitemradio", { name: en.Appearance.light, exact: true }).click();
  await assess(page, t);
  await expect(page.getByText(t.readinessStatus.provisional, { exact: true })).toBeVisible();
  await expect(page.getByText(t.coverage, { exact: true })).toBeVisible();
  await expect(page.getByText(/European Union · Regulatory assessment withheld/)).toBeVisible();
  const breakdown = page.getByRole("region", { name: t.breakdown });
  const section = breakdown.locator("summary").filter({ hasText: t.dimensions.fulfilment });
  await section.press("Enter");
  await expect(section).toBeFocused();
  await expect(section).toHaveCSS("outline-style", "solid");
  await expect(breakdown.getByText(t.criteria.FUL_MAKE_TIME)).toBeVisible();
  await capture(page, 1440, "en", "01-desktop-en-light");
  await page.getByLabel(t.product).selectOption(alternate.id);
  await expect(page.getByText(t.score, { exact: true })).toHaveCount(0);
  await assess(page, t, "GB", alternate.id);
  await expect(page.getByText(/United Kingdom · Outside supported scope/)).toBeVisible();
  await expect(page.getByText(t.readinessStatus.withheld, { exact: true }).first()).toBeVisible();
  const grouped = page.locator("ol > li").filter({ has: page.getByRole("heading", { name: t.combinedFinance }) });
  await grouped.getByText(t.actionSources).click();
  await expect(grouped.getByText(t.relatedSources)).toBeVisible();
  await expect(grouped.getByText(t.criteria.FIN_PRICE, { exact: true })).toBeVisible();
  await expect(page.getByText(t.prerequisites)).toBeVisible();
  await expect(page.locator('a[href="#readiness:FUL_OFFER:collect"]')).toBeVisible();
  expect(calls[0].input.expected_product_revision).toBe(5);
  expect(calls[1]).toMatchObject({ productId: alternate.id, input: { expected_product_revision: 6, target_jurisdiction: "GB" } });
});

test("refresh, reconfirm and cancel without delivering an obsolete result", async ({ page, next }) => {
  const { calls, state } = await controlled(page, next);
  await page.goto(workspace);
  await page.getByLabel(t.product).selectOption(product.id);
  await page.getByLabel(t.destination).selectOption("EU");
  state.revision = 7;
  await page.getByRole("button", { name: t.assess }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(t.errors.PRODUCT_VERSION_CONFLICT);
  await page.getByRole("button", { name: t.refresh }).click();
  await expect(page.getByText(t.reviewRevision)).toBeVisible();
  await expect(page.getByRole("button", { name: t.assess })).toBeDisabled();
  await page.getByRole("button", { name: t.confirm }).click();
  let release!: () => void;
  state.reply = (input, id) => new Promise((resolve) => { release = () => resolve(Response.json(assessment(input, id))); });
  await page.getByRole("button", { name: t.assess }).click();
  await expect.poll(() => calls.length).toBe(2);
  await page.getByRole("button", { name: t.cancel }).click();
  release();
  await expect(page.getByText(t.cancelled)).toBeVisible();
  await expect(page.getByText(t.score, { exact: true })).toHaveCount(0);
  expect(calls[1].input.expected_product_revision).toBe(7);
});

test("shows only cleared citation fields and replaces an obsolete finding with a generic action", async ({ page, next }) => {
  const { state } = await controlled(page, next);
  state.reply = (input, id) => {
    const value = assessment(input, id);
    return Response.json({
      ...value,
      market: {
        ...value.market, status: "limited_assessment", reasons: ["LIMITED_EU_SCOPE"],
        requirements: [{
          id: "fictional_label_control", jurisdiction: "EU", state: "documented_satisfied",
          needed_evidence: [], missing_evidence: [], reasons: [], rule_version: "fixture-v1",
          applicable_from: "2026-12-14", message_key: "export_readiness.requirements.fictional_label_control.documented_satisfied",
          provenance: { source_key: "fictional", edition: "fixture-edition", locator: "Article 1", reference_url: null },
          supporting_sources: [{ source_key: "fictional", edition: "fixture-edition", locator: "Article 2", reference_url: null }],
        }],
      },
      actions: value.actions.filter(({ source }) => source.kind !== "market_scope"),
    });
  };
  await page.goto(workspace);
  await assess(page, t);
  const sources = page.getByRole("list", { name: t.approvedSources });
  await expect(sources.getByText(/fixture-edition · Article 1/)).toBeVisible();
  await expect(sources.getByText(/fixture-edition · Article 2/)).toBeVisible();
  await expect(sources.getByRole("link")).toHaveCount(0);
  state.reply = (input, id) => {
    const value = assessment(input, id);
    return Response.json({
      ...value,
      market: { ...value.market, status: "insufficient_evidence", reasons: ["EVIDENCE_MISSING"], requirements: [] },
      actions: value.actions.map((row) => row.source.kind === "market_scope"
        ? { ...row, message_key: "export_readiness.market_actions.insufficient_evidence" } : row),
    });
  };
  await assess(page, t, "EU", alternate.id);
  await expect(page.getByText(t.insufficientAction)).toBeVisible();
  await expect(sources).toHaveCount(0);
  await expect(page.getByText(/fictional_label_control/)).toHaveCount(0);
});

test("Sinhala and Tamil fit the tablet and mobile layouts under dark and system themes", async ({ page, next }) => {
  await controlled(page, next);
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto(workspace);
  await page.getByRole("button", { name: en.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: "සිංහල" }).click();
  await expect(page.getByRole("heading", { name: si.ExportReadiness.title })).toBeVisible();
  await page.getByRole("button", { name: new RegExp(si.Appearance.label) }).click();
  await page.getByRole("menuitemradio", { name: si.Appearance.dark, exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await assess(page, si.ExportReadiness, "GB");
  await expect(page.getByText(si.ExportReadiness.marketReason.SCOPE_UNSUPPORTED)).toBeVisible();
  await expect(page.getByRole("option", { name: si.ExportReadiness.countries.GB })).toHaveAttribute("value", "GB");
  await capture(page, 768, "si", "02-tablet-si-dark");

  await page.getByRole("button", { name: si.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: "தமிழ்" }).click();
  await expect(page.getByRole("heading", { name: ta.ExportReadiness.title })).toBeVisible();
  await page.getByRole("button", { name: new RegExp(ta.Appearance.label) }).click();
  await page.getByRole("menuitemradio", { name: ta.Appearance.system, exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await assess(page, ta.ExportReadiness);
  await expect(page.getByText(ta.ExportReadiness.marketReason.NO_APPROVED_RULES)).toBeVisible();
  await expect(page.getByRole("option", { name: ta.ExportReadiness.countries.EU })).toHaveAttribute("value", "EU");
  await capture(page, 375, "ta", "03-mobile-ta-system");
});
