import { createSign, generateKeyPairSync } from "node:crypto";
import { expect, test, type NextFixture, type Page } from "next/experimental/testmode/playwright";

import { consultantQuery, publicStatuses, type Article1Response, type ConsultantError, type ConsultantQuery } from "../../src/features/export-consultant/contract";
import type { HistoryDetail } from "../../src/features/export-consultant/history-contract";
import en from "../../src/i18n/messages/en.json";
import si from "../../src/i18n/messages/si.json";
import ta from "../../src/i18n/messages/ta.json";
import { consultation, requestId } from "../fixtures/export-consultant";
import { date, product, productId } from "../fixtures/product-studio";

const workspace = "/export-consultant";
const queryRoute = "/api/export-consultant/query";
const productPath = "/products/" + productId;
const t = en.ExportConsultant;
const origin = "http://localhost:3000";
const owner = "614a1b78-b707-4e2a-b324-e3162c69082d";
const alternate = { ...product, id: "49098f28-474d-4686-8544-61cc49779630", name: "Fictional woven bag", revision: 1, images: [], primary_image: null };

function problem(code: ConsultantError) {
  return Response.json({ error: { code, message: "Controlled upstream text to discard", request_id: requestId } }, { status: publicStatuses[code] });
}

async function controlledServices(page: Page, next: NextFixture) {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const key = { ...publicKey.export({ format: "jwk" }), kid: "fixture", use: "sig", key_ops: ["verify"], alg: "ES256" };
  const now = Math.floor(Date.now() / 1000);
  const issuer = "http://127.0.0.1:54321/auth/v1";
  const encode = (data: object) => Buffer.from(JSON.stringify(data)).toString("base64url");
  const parts = encode({ alg: "ES256", typ: "JWT", kid: key.kid }) + "." + encode({
    iss: issuer, sub: owner, aud: "authenticated", role: "authenticated", session_id: "b553fe9c-4b3a-4340-81cc-1d37ea904025",
    iat: now, exp: now + 1800, is_anonymous: false, aal: "aal1", amr: [{ method: "password", timestamp: now }],
  });
  const token = parts + "." + createSign("SHA256").update(parts).sign({ key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url");
  const user = { id: owner, email_confirmed_at: date };
  const session = { access_token: token, refresh_token: "browser-fixture", expires_at: now + 1800, user };
  const account = { id: owner, profile: { id: owner, full_name: "Fixture artisan" }, onboarding_status: "complete",
    business: { id: "48ece65b-59d4-4baf-8e5e-3e69fbd01c87", name: "Fictional atelier", business_type: "small_business",
      district_code: "galle", province_code: "southern", business_stage: "selling", primary_craft: "batik", sales_channels: [], objectives: [],
      market_experience: null, onboarding_completed_at: date, created_at: date, updated_at: date, revision: 1 } };
  const calls: ConsultantQuery[] = [];
  const saved = new Map<string, HistoryDetail>();
  const state = { revision: product.revision, archived: false, admitted: true,
    historyAvailable: true,
    reply: (input: ConsultantQuery): Response | Promise<Response> => Response.json(consultation(input)) };

  next.onFetch(async (request) => {
    const url = new URL(request.url);
    if (url.hostname !== "127.0.0.1") return undefined;
    if (url.port === "54321") {
      if (url.pathname.endsWith("/jwks.json")) return Response.json({ keys: [key] });
      if (url.pathname === "/auth/v1/user" && request.headers.get("authorization") === "Bearer " + token) {
        return Response.json({ ...user, email_confirmed_at: state.admitted ? date : null });
      }
    }
    if (url.port !== "8000") return undefined;
    if (request.headers.get("authorization") !== "Bearer " + token) return new Response(null, { status: 401 });
    if (url.pathname === "/me") return Response.json(account);
    const current = { ...product, images: [], primary_image: null, revision: state.revision, status: state.archived ? "archived" : product.status };
    if (url.pathname === "/me/products") {
      const term = url.searchParams.get("q")?.toLowerCase();
      const items = [current, alternate].filter((row) => !term || row.name.toLowerCase().includes(term))
        .map(({ id, name, category, craft_type, status, revision, created_at, updated_at, primary_image }) =>
          ({ id, name, category, craft_type, status, revision, created_at, updated_at, primary_image }));
      return Response.json({ items, next_cursor: null });
    }
    if (url.pathname === "/me" + productPath) return Response.json(current);
    if (url.pathname === "/me/products/" + alternate.id) return Response.json(alternate);
    if (url.pathname.startsWith("/me/products/")) return problem("RESOURCE_NOT_FOUND");
    const history = "/me/export-consultant/history";
    if (url.pathname === history) {
      return Response.json({ items: Array.from(saved.values(), ({ item }) => item), next_cursor: null });
    }
    if (url.pathname.startsWith(history + "/")) {
      const id = url.pathname.slice(history.length + 1);
      const result = saved.get(id);
      if (!result) return problem("RESOURCE_NOT_FOUND");
      if (request.method === "DELETE") {
        saved.delete(id);
        return new Response(null, { status: 204 });
      }
      return Response.json(state.historyAvailable ? result : { ...result, response: null });
    }
    if (url.pathname !== "/me/export-consultant/query") return undefined;
    expect(request.method).toBe("POST");
    const input = consultantQuery.parse(await request.json());
    calls.push(input);
    if (input.product_context?.product_id === productId && state.archived) return problem("RESOURCE_NOT_FOUND");
    if (input.product_context?.product_id === productId && input.product_context.expected_revision !== state.revision) return problem("PRODUCT_VERSION_CONFLICT");
    const response = await state.reply(input);
    if (input.history_save_id && response.ok) {
      const answer: Article1Response = await response.clone().json();
      saved.set(answer.request_id, {
        item: { id: answer.request_id, language: answer.language, status: answer.status,
          created_at: "2026-12-15T07:00:00Z", expires_at: "2027-01-14T07:00:00Z" },
        response: answer,
      });
      response.headers.set("X-Consultation-History", "saved");
    }
    return response;
  });
  await page.context().addCookies([{ url: origin, name: "sb-127-auth-token", value: "base64-" + encode(session), httpOnly: true, sameSite: "Lax" }]);
  return { calls, state };
}

async function fits(page: Page, width: number, locale: "en" | "si" | "ta", filename?: string) {
  await page.setViewportSize({ width, height: 1000 });
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await page.evaluate(async () => { await document.fonts.ready; });
  expect(await page.locator("html").evaluate((root) => root.scrollWidth - root.clientWidth)).toBeLessThanOrEqual(1);
  const selectedScreenshot = process.env.CEYLON_CONSULTANT_SCREENSHOT;
  if (filename && (!selectedScreenshot || selectedScreenshot === filename)) await page.screenshot({ path: "tests/products/test-results/export-consultant/" + filename + ".png",
    fullPage: true, animations: "disabled", style: "nextjs-portal { visibility: hidden; }" });
}

function composer(page: Page) { return page.getByRole("textbox", { name: t.composer.label }); }
function submit(page: Page) { return page.getByRole("button", { name: t.composer.submit }); }
function resultHeading(page: Page, name: string) { return page.getByRole("heading", { name }); }

test("controls saving, reopens a localized result after reload and deletes withheld history", async ({ page, next }) => {
  const { calls, state } = await controlledServices(page, next);
  const articleUrl = "https://eur-lex.europa.eu/eli/reg/2011/1007/2018-02-15/eng";
  const answer: Article1Response = {
    request_id: requestId, mode: "local_generation", status: "answered", language: "ta",
    target_jurisdiction: "EU", product_context: null, model: "Qwen3.5-2B-Q4_K_M",
    retrieval: { mode: "lexical", policy_version: "export-retrieval-v2" },
    claims: [{ text: "பிரிவு 1 பற்றிய சோதனைச் சுருக்கம்.", citation_ids: ["E1"] }],
    citations: [{ id: "E1", title: "Regulation (EU) No 1007/2011", edition: "02011R1007-20180215",
      provision: "Article 1", url: articleUrl, attribution: "European Union",
      license_url: "https://creativecommons.org/licenses/by/4.0/" }],
  };
  state.reply = () => Response.json(answer);
  const h = t.history;

  async function prepare() {
    await page.getByRole("combobox", { name: t.context.target }).selectOption("EU");
    await page.getByRole("combobox", { name: t.context.language }).selectOption("ta");
    await composer(page).fill("Fixture question about Article 1?");
  }

  await page.goto(workspace);
  await prepare();
  const save = page.getByRole("checkbox", { name: h.save });
  await expect(save).not.toBeChecked();
  await submit(page).click();
  await expect(resultHeading(page, ta.ExportConsultant.result.generated.title)).toBeVisible();
  expect(calls[0].history_save_id).toBeUndefined();
  await page.getByRole("link", { name: h.title }).click();
  await expect(page.getByText(h.empty, { exact: true })).toBeVisible();

  await page.getByRole("link", { name: h.back }).click();
  await expect(page).toHaveURL(/\/export-consultant$/);
  await prepare();
  await save.check();
  await submit(page).click();
  await expect(page.getByText(h.saved, { exact: true })).toBeVisible();
  expect(calls[1].history_save_id).toMatch(/^[0-9a-f-]{36}$/);
  await expect(save).not.toBeChecked();
  await page.getByRole("link", { name: h.title }).click();
  await expect(page).toHaveURL(/\/export-consultant\/history$/);
  await page.reload();
  const open = page.getByRole("button", { name: new RegExp(h.outcomes.answered) });
  await open.click();
  const localized = page.locator("section [lang=ta]");
  await expect(localized.getByText(answer.claims[0].text, { exact: true })).toBeVisible();
  await expect(localized.getByRole("link", { name: /02011R1007-20180215/ })).toHaveAttribute("href", articleUrl);
  await expect(page.getByText("Fixture question about Article 1?", { exact: true })).toHaveCount(0);

  state.historyAvailable = false;
  await page.reload();
  await open.click();
  await expect(page.getByText(h.evidenceUnavailable, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /02011R1007-20180215/ })).toHaveCount(0);
  await page.getByRole("button", { name: h.delete }).click();
  await page.getByRole("dialog").getByRole("button", { name: h.delete }).click();
  await expect(page.getByText(h.deleted, { exact: true })).toBeVisible();
  await expect(page.getByText(h.empty, { exact: true })).toBeVisible();
});

test("renders controlled Article 1 responses through the protected proxy in all three languages", async ({ page, next }) => {
  const { calls, state } = await controlledServices(page, next);
  const edition = "02011R1007-20180215";
  const articleUrl = "https://eur-lex.europa.eu/eli/reg/2011/1007/2018-02-15/eng";
  const licenseUrl = "https://creativecommons.org/licenses/by/4.0/";
  const examples = [
    ["en", en, "Article 1 covers textile fibre names and fibre composition labelling."],
    ["si", si, "1 වගන්තිය රෙදිපිළි තන්තු නාම සහ තන්තු සංයුතිය ලේබල් කිරීම ආවරණය කරයි."],
    ["ta", ta, "பிரிவு 1 ஜவுளி நார்களின் பெயர்களையும் நார் கலவை லேபிள்களையும் உள்ளடக்குகிறது."],
  ] as const;
  const fixture = (language: Article1Response["language"], text: string): Article1Response => ({
    request_id: requestId, mode: "local_generation", status: "answered", language,
    target_jurisdiction: "EU", product_context: null, model: "Qwen3.5-2B-Q4_K_M",
    retrieval: { mode: "lexical", policy_version: "export-retrieval-v2" },
    claims: [{ text, citation_ids: ["E1"] }],
    citations: [{
      id: "E1", title: "Regulation (EU) No 1007/2011", edition, provision: "Article 1",
      url: articleUrl, attribution: "European Union", license_url: licenseUrl,
    }],
  });
  const send = async () => {
    const reply = page.waitForResponse((response) =>
      new URL(response.url()).pathname === queryRoute && response.request().method() === "POST");
    await submit(page).click();
    return reply;
  };

  await page.goto(workspace);
  await page.getByRole("combobox", { name: t.context.target }).selectOption("EU");
  await composer(page).fill("What does Article 1 cover?");

  for (const [language, dictionary, text] of examples) {
    await test.step(language, async () => {
      const answer = fixture(language, text);
      state.reply = () => Response.json(answer);
      await page.getByRole("combobox", { name: t.context.language }).selectOption(language);

      const response = await send();
      expect(response.status()).toBe(200);
      expect(response.headers()["cache-control"]).toContain("no-store");
      expect(await response.json()).toEqual(answer);
      const messages = dictionary.ExportConsultant.result;
      const panel = page.getByRole("region", { name: messages.generated.title, exact: true });
      const localized = panel.locator("[lang=" + language + "]");
      await expect(localized.getByRole("heading", { name: messages.generated.title, exact: true })).toBeVisible();
      await expect(localized.getByText(text, { exact: true })).toBeVisible();
      await expect(localized.getByText(messages.generated.body, { exact: true })).toBeVisible();
      await expect(localized.getByRole("link", { name: messages.article1Citation + " · " + edition, exact: true }))
        .toHaveAttribute("href", articleUrl);
      await expect(localized.getByText(messages.europeanUnion + " ·", { exact: false })).toBeVisible();
      await expect(localized.getByRole("link", { name: "CC BY 4.0", exact: true })).toHaveAttribute("href", licenseUrl);
    });
  }

  const answer = fixture("ta", examples[2][2]);
  state.reply = () => Response.json({
    ...answer, citations: [{ ...answer.citations[0], url: "https://example.test/unapproved" }],
  });
  const rejected = await send();
  expect(rejected.status()).toBe(502);
  expect(await rejected.json()).toEqual({ error: { code: "MALFORMED_RESPONSE" } });
  await expect(resultHeading(page, t.result.malformed.title)).toBeVisible();
  await expect(page.getByRole("link", { name: /02011R1007-20180215/ })).toHaveCount(0);
  expect(calls.map((input) => input.response_language)).toEqual(["en", "si", "ta", "ta"]);
});

test("shows controlled predefined outcomes and generation unavailability in the protected workspace", async ({ page, next }) => {
  const { calls, state } = await controlledServices(page, next);
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(workspace);
  await expect(page.getByRole("navigation", { name: en.Workspace.navigation }).getByRole("link", { name: t.title }))
    .toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: /Appearance/ }).click();
  await page.getByRole("menuitemradio", { name: en.Appearance.light, exact: true }).click();
  await expect(resultHeading(page, t.result.initial.title)).toBeVisible();
  await fits(page, 1440, "en", "01-desktop-initial");

  const validation = page.getByRole("region", { name: t.composer.title }).getByRole("alert");
  await submit(page).press("Enter");
  await expect(validation).toHaveText(t.composer.emptyQuestion);
  await expect(composer(page)).toBeFocused();
  await composer(page).fill("😀".repeat(2001));
  await expect(validation).toHaveText(t.composer.tooLong);
  await page.getByRole("button", { name: t.suggestions.labelling }).press("Enter");
  await expect(composer(page)).toHaveValue(t.suggestions.labelling);
  await expect(composer(page)).toBeFocused();
  await expect(composer(page)).toHaveCSS("outline-style", "solid");
  await composer(page).dispatchEvent("compositionstart");
  await composer(page).evaluate((element: HTMLTextAreaElement) => element.form?.requestSubmit());
  await composer(page).dispatchEvent("compositionend");
  await composer(page).press("Enter");
  expect(calls).toHaveLength(0);
  await submit(page).press("Enter");
  const clarification = resultHeading(page, t.result.clarification.title);
  await expect(clarification).toBeFocused();
  await expect(page.getByText(t.clarifications.TARGET_JURISDICTION_REQUIRED)).toBeVisible();
  await expect(page.getByText(requestId)).toHaveCount(0);
  await fits(page, 1440, "en", "02-desktop-clarification");
  await page.getByRole("button", { name: t.result.revise }).press("Enter");
  await expect(composer(page)).toBeFocused();

  for (const [outcome, heading] of [["insufficient_evidence", t.result.insufficient.title], ["out_of_scope", t.result.outside.title]] as const) {
    state.reply = (input) => Response.json(consultation(input, outcome));
    await submit(page).click();
    await expect(resultHeading(page, heading)).toBeVisible();
  }
  state.reply = () => problem("GENERATION_UNAVAILABLE");
  await submit(page).click();
  await expect(resultHeading(page, t.result.generation.title)).toBeVisible();
  await expect(page.getByRole("button", { name: t.result.retry })).toHaveCount(0);
  await expect(page.getByText("Controlled upstream text to discard")).toHaveCount(0);
  await fits(page, 1440, "en", "03-desktop-generation-unavailable");
  await page.getByRole("combobox", { name: t.context.language }).selectOption("si");
  await submit(page).click();
  await expect(page.locator("[lang=si]").getByRole("heading", { name: si.ExportConsultant.result.generation.title })).toBeVisible();
  await fits(page, 1440, "en", "07-desktop-requested-sinhala-generation");
  expect(calls).toHaveLength(5);
  expect(errors).toEqual([]);
});

test("admits ordinary sessions and verifies product links, search, archive and revision recovery", async ({ page, next }) => {
  await page.goto(workspace);
  await expect(page).toHaveURL("/login");
  const anonymous = await page.request.post(queryRoute, { headers: { Origin: origin }, data: { question: "Fictional question" } });
  expect(anonymous.status()).toBe(401);
  const method = await page.request.get(queryRoute);
  expect(method.status()).toBe(405);
  expect(method.headers().allow).toBe("POST");
  const { calls, state } = await controlledServices(page, next);
  await page.goto(productPath);
  await page.getByRole("link", { name: t.productEntry }).click();
  await expect(page).toHaveURL(workspace + "?productId=" + productId);
  await expect(page.getByText(product.name, { exact: true })).toBeVisible();
  await expect(submit(page)).toBeDisabled();
  await page.getByRole("button", { name: t.context.attach }).click();
  await composer(page).fill("Check fictional textile product context");
  state.revision++;
  await submit(page).click();
  await expect(resultHeading(page, t.result.stale.title)).toBeVisible();
  await expect(submit(page)).toBeDisabled();
  await page.getByRole("combobox", { name: t.context.target }).selectOption("EU");
  await expect(submit(page)).toBeDisabled();
  await page.getByRole("button", { name: t.context.refresh }).click();
  await expect(page.getByRole("button", { name: t.context.confirm })).toBeVisible();
  expect(calls).toHaveLength(1);
  await page.getByRole("button", { name: t.context.confirm }).click();
  await expect(composer(page)).toHaveValue("Check fictional textile product context");
  await submit(page).click();
  await expect(resultHeading(page, t.result.clarification.title)).toBeVisible();
  expect(calls.at(-1)).toMatchObject({ product_context: { product_id: productId, expected_revision: state.revision }, target_jurisdiction: "EU" });

  state.archived = true;
  await submit(page).click();
  await expect(resultHeading(page, t.result.productMissing.title)).toBeVisible();
  await page.getByRole("button", { name: t.context.change }).click();
  await page.getByRole("searchbox", { name: t.context.search }).fill("woven bag");
  await page.getByRole("button", { name: t.context.find, exact: true }).click();
  await page.getByRole("button", { name: /Fictional woven bag/ }).click();
  await expect(resultHeading(page, t.result.initial.title)).toBeVisible();
  await submit(page).click();
  await expect(resultHeading(page, t.result.clarification.title)).toBeVisible();
  expect(calls.at(-1)?.product_context).toEqual({ product_id: alternate.id, expected_revision: 1 });

  await page.goto(workspace + "?productId=" + productId);
  await expect(page.getByText(t.context.missing)).toBeVisible();
  await expect(submit(page)).toBeDisabled();
  await page.getByRole("button", { name: t.context.remove }).click();
  await expect(submit(page)).toBeEnabled();
  state.admitted = false;
  await composer(page).fill("Verify session eligibility");
  await submit(page).click();
  await expect(resultHeading(page, t.result.forbidden.title)).toBeVisible();
  await page.context().clearCookies();
  await submit(page).click();
  await expect(resultHeading(page, t.result.auth.title)).toBeVisible();
});

test("handles transport, verification and malformed failures, cancellation and late responses", async ({ page, next }) => {
  const { calls, state } = await controlledServices(page, next);
  await page.goto(workspace);
  const question = "Fictional transport check";
  await composer(page).fill(question);
  await page.route(queryRoute, (route) => route.abort("failed"), { times: 1 });
  await submit(page).click();
  await expect(resultHeading(page, t.result.network.title)).toBeVisible();
  await expect(composer(page)).toHaveValue(question);
  expect(calls).toHaveLength(0);
  state.reply = () => problem("RETRIEVAL_UNAVAILABLE");
  await page.getByRole("button", { name: t.result.retry }).click();
  await expect(resultHeading(page, t.result.retrieval.title)).toBeVisible();
  state.reply = () => problem("SERVICE_UNAVAILABLE");
  await page.getByRole("button", { name: t.result.retry }).click();
  await expect(resultHeading(page, t.result.service.title)).toBeVisible();
  state.reply = (input) => Response.json({ ...consultation(input), citations: ["forbidden citation"] });
  await page.getByRole("button", { name: t.result.retry }).click();
  await expect(resultHeading(page, t.result.malformed.title)).toBeVisible();
  await expect(page.getByText("forbidden citation")).toHaveCount(0);

  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  state.reply = async (input) => { await held; return Response.json(consultation(input)); };
  try {
    await submit(page).click();
    await expect.poll(() => calls.length).toBe(4);
    await expect(resultHeading(page, t.result.pending.title)).toBeVisible();
    await page.getByRole("button", { name: t.composer.cancel }).click();
    await expect(resultHeading(page, t.result.cancelled.title)).toBeVisible();
    await expect(composer(page)).toHaveValue(question);
    await submit(page).click();
    await expect.poll(() => calls.length).toBe(5);
    await page.getByRole("combobox", { name: t.context.target }).selectOption("EU");
    await expect(resultHeading(page, t.result.initial.title)).toBeVisible();
    state.reply = (input) => Response.json(consultation(input, "insufficient_evidence"));
    await submit(page).click();
    await expect(resultHeading(page, t.result.insufficient.title)).toBeVisible();
    release();
    await expect(resultHeading(page, t.result.insufficient.title)).toBeVisible();
    expect(calls.at(-1)?.target_jurisdiction).toBe("EU");
  } finally { release(); }
  expect(await page.evaluate((value) => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)].some((item) => item.includes(value)), question)).toBe(false);
});

test("fits mobile and tablet, honors reduced motion and uses the effective response locale", async ({ page, next }) => {
  const { calls, state } = await controlledServices(page, next);
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.setViewportSize({ width: 375, height: 1000 });
  await page.goto(workspace);
  await expect(page.getByRole("heading", { name: t.title })).toBeVisible();
  await fits(page, 375, "en", "04-mobile-en");
  const navigation = page.getByRole("button", { name: en.Navigation.open });
  await navigation.press("Enter");
  await expect(page.getByRole("dialog").getByRole("link", { name: t.title })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Appearance/ }).click();
  await page.getByRole("menuitemradio", { name: en.Appearance.dark, exact: true }).click();
  await page.getByRole("button", { name: en.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: "සිංහල" }).click();
  await expect(page.getByRole("heading", { name: si.ExportConsultant.title })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await fits(page, 768, "si", "05-tablet-sinhala-dark");

  await page.getByRole("button", { name: si.Appearance.current.replace("{mode}", si.Appearance.dark) }).click();
  await page.getByRole("menuitemradio", { name: si.Appearance.system, exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: si.Navigation.language }).click();
  await page.getByRole("menuitemradio", { name: "தமிழ்" }).click();
  const local = ta.ExportConsultant;
  await expect(page.getByRole("heading", { name: local.title })).toBeVisible();
  await page.getByRole("combobox", { name: local.context.language }).selectOption("");
  await page.getByRole("button", { name: local.suggestions.safety }).click();
  state.reply = (input) => Response.json({ ...consultation(input), language: "si" });
  await page.getByRole("button", { name: local.composer.submit }).click();
  await expect(page.locator("[lang=si]").getByRole("heading", { name: si.ExportConsultant.result.clarification.title })).toBeVisible();
  expect(calls.at(-1)?.response_language).toBeUndefined();
  state.reply = (input) => Response.json(consultation(input));
  await page.getByRole("combobox", { name: local.context.language }).selectOption("ta");
  await page.getByRole("button", { name: local.composer.submit }).click();
  await expect(resultHeading(page, local.result.clarification.title)).toBeVisible();
  await expect(page.locator("#consultation-result")).toHaveCSS("animation-name", "none");
  await fits(page, 375, "ta", "06-mobile-tamil-system");
});
