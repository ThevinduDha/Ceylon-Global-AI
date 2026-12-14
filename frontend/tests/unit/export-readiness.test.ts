import { afterEach, describe, expect, it, vi } from "vitest";
import { assessmentRequest, assessmentSchema, availabilitySchema } from "@/features/export-readiness/contract";
import { proxyReadiness } from "@/features/export-readiness/server/proxy";
import { productJourney } from "@/features/workspace/product-journey";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";
import { assessment, availability, input, product, requestId } from "../fixtures/export-readiness";

const { admission } = vi.hoisted(() => ({ admission: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/auth/server/account", () => ({ accountSession: admission }));
vi.mock("@/features/products/server/product-read", () => ({
  localProductUrl: (path: string) => "http://127.0.0.1:8000" + path,
}));

const origin = "http://localhost:3000";
const fixtureToken = "fictional-server-only-token";
function request(body = JSON.stringify(input), headers: Record<string, string> = {}, suffix = "") {
  return new Request(`${origin}/api/products/${product.id}/export-readiness/assessment${suffix}`, {
    method: "POST", headers: { "Content-Type": "application/json", Origin: origin, ...headers }, body,
  });
}

afterEach(() => { vi.unstubAllGlobals(); vi.resetAllMocks(); });

it("retains country identity without passing EU-wide or repeated hints to Market Intelligence", () => {
  const base = `/products/${product.id}`;
  expect(productJourney(product.id, "FRA")).toMatchObject({
    detail: `${base}?destination=FR`, market: `${base}/market-intelligence?destination=FRA`,
    readiness: `${base}/export-readiness?destination=FR`,
  });
  expect(productJourney(product.id, "EU")).toMatchObject({
    market: `${base}/market-intelligence`, readiness: `${base}/export-readiness?destination=EU`,
  });
  expect(productJourney(product.id, ["GB", "FR"]).readiness).toBe(`${base}/export-readiness`);
});

describe("closed assessment contract", () => {
  it("accepts both scored and withheld fixtures and no selected market", () => {
    expect(assessmentSchema.safeParse(assessment()).success).toBe(true);
    expect(assessment().readiness.measure?.score_bp).toBe(9355);
    expect(assessment(input, product.id, true).readiness.measure?.score_bp).toBeNull();
    expect(assessment({ ...input, target_jurisdiction: undefined }).market).toBeNull();
    expect(availabilitySchema.safeParse(availability()).success).toBe(true);
  });

  it.each([
    { target_jurisdiction: "ZZ" }, { expected_product_revision: "5" }, { expected_product_revision: 2.1 },
    { target_jurisdiction: null }, { owner_id: "another-user" }, { result: {} },
  ])("rejects invalid fields %j", (value) => {
    expect(assessmentRequest.safeParse({ ...input, ...value }).success).toBe(false);
  });

  it("rejects inconsistent scores, hidden requirement rows, related sources and prerequisites", () => {
    const fixture = assessment(input, product.id, true);
    const cases = [
      { ...fixture, readiness: { ...fixture.readiness, measure: { ...fixture.readiness.measure, score_bp: 0 } } },
      { ...fixture, readiness: { ...fixture.readiness, criteria: fixture.readiness.criteria.slice(1) } },
      { ...fixture, actions: [...fixture.actions].reverse() },
      { ...fixture, actions: fixture.actions.map((row) => row.related_sources.length ? { ...row, related_sources: [row.source] } : row) },
      { ...fixture, actions: fixture.actions.map((row) => row.related_sources.length ? { ...row, related_sources: Array(18).fill(row.related_sources[0]) } : row) },
      { ...fixture, market: { ...fixture.market, requirements: [{ id: "fictional_hidden" }] } },
      { ...fixture, actions: fixture.actions.map((row) => row.source.kind === "market_scope" ? { ...row, id: "requirement:fictional_hidden:verify" } : row) },
    ];
    for (const value of cases) expect(assessmentSchema.safeParse(value).success).toBe(false);
  });

  it("accepts a generic action for evidence insufficiency without visible requirements", () => {
    const fixture = assessment();
    const value = {
      ...fixture,
      market: { ...fixture.market, status: "insufficient_evidence", reasons: ["EVIDENCE_MISSING"], requirements: [] },
      actions: fixture.actions.map((row) => row.source.kind === "market_scope"
        ? { ...row, message_key: "export_readiness.market_actions.insufficient_evidence" } : row),
    };
    expect(assessmentSchema.safeParse(value).success).toBe(true);
    expect(assessmentSchema.safeParse({
      ...value,
      actions: value.actions.map((row) => row.source.kind === "market_scope"
        ? { ...row, kind: "documented_requirement_gap" } : row),
    }).success).toBe(false);
  });

  it("keeps the same localized keys and interpolation parameters in all three languages", () => {
    function keys(value: object, path = ""): string[] {
      return Object.entries(value).flatMap(([key, entry]) => typeof entry === "string"
        ? [path + key + ":" + [...entry.matchAll(/\{\w+\}/g)].map((match) => match[0]).sort().join(",")]
        : keys(entry, path + key + "."));
    }
    expect(keys(si.ExportReadiness)).toEqual(keys(en.ExportReadiness));
    expect(keys(ta.ExportReadiness)).toEqual(keys(en.ExportReadiness));
  });
});

describe("same-origin readiness proxy", () => {
  it("forwards the exact origin and bearer privately to the fixed assessment endpoint", async () => {
    admission.mockResolvedValue({ status: 200, token: fixtureToken });
    const upstream = vi.fn().mockResolvedValue(Response.json(assessment()));
    vi.stubGlobal("fetch", upstream);
    const response = await proxyReadiness(request(), product.id, "assessment");
    expect(upstream).toHaveBeenCalledWith(`http://127.0.0.1:8000/me/products/${product.id}/export-readiness/assessment`, expect.objectContaining({
      headers: { Authorization: `Bearer ${fixtureToken}`, Origin: origin, "Content-Type": "application/json" },
      method: "POST", body: JSON.stringify(input), redirect: "error", cache: "no-store", signal: expect.any(AbortSignal),
    }));
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.text()).not.toContain(fixtureToken);
  });

  it("accepts matching availability and rejects a foreign success response", async () => {
    admission.mockResolvedValue({ status: 200, token: fixtureToken });
    const upstream = vi.fn().mockResolvedValueOnce(Response.json(availability())).mockResolvedValueOnce(Response.json(availability(requestId)));
    vi.stubGlobal("fetch", upstream);
    const get = () => proxyReadiness(new Request(`${origin}/availability`), product.id, "availability");
    expect((await get()).status).toBe(200);
    expect((await get()).status).toBe(502);
  });

  it.each([
    { header: { Origin: "https://foreign.example" }, expected: 403 },
    { header: { Origin: `${origin}, https://foreign.example` }, expected: 403 },
    { header: { "Content-Type": "application/json; charset=latin1" }, expected: 415 },
    { header: { "Content-Encoding": "gzip" }, expected: 415 },
    { header: { "Content-Length": "4097" }, expected: 413 },
    { suffix: "?override=1", expected: 422 },
    { body: JSON.stringify({ ...input, extra: true }), expected: 422 },
  ])("rejects unwanted request before upstream %j", async ({ header, expected, body, suffix }) => {
    admission.mockResolvedValue({ status: 200, token: fixtureToken });
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);
    const response = await proxyReadiness(request(body, header as Record<string, string> | undefined, suffix), product.id, "assessment");
    expect(response.status).toBe(expected);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(upstream).not.toHaveBeenCalled();
  });

  it("enforces admission, path and operation allowlists and streaming limits", async () => {
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);
    admission.mockResolvedValueOnce({ status: 401 }).mockResolvedValue({ status: 200, token: fixtureToken });
    expect((await proxyReadiness(request(), product.id, "assessment")).status).toBe(401);
    expect((await proxyReadiness(request(), "../../health", "assessment")).status).toBe(422);
    expect((await proxyReadiness(request(), product.id, "__proto__")).status).toBe(404);
    expect((await proxyReadiness(request(), product.id, "availability")).status).toBe(405);
    expect((await proxyReadiness(request(" ".repeat(4097)), product.id, "assessment")).status).toBe(413);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("preserves sanitized conflicts and rejects malformed or mismatched success envelopes", async () => {
    admission.mockResolvedValue({ status: 200, token: fixtureToken });
    const upstream = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: { code: "BUSINESS_VERSION_CONFLICT", message: "private prose", request_id: requestId } }, { status: 409 }))
      .mockResolvedValueOnce(Response.json(assessment({ ...input, expected_business_revision: 4 })))
      .mockResolvedValueOnce(Response.json({ fabricated: "private prose" }));
    vi.stubGlobal("fetch", upstream);
    const conflict = await proxyReadiness(request(), product.id, "assessment");
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toEqual({ error: { code: "BUSINESS_VERSION_CONFLICT" } });
    for (let i = 0; i < 2; i++) {
      const response = await proxyReadiness(request(), product.id, "assessment");
      expect(response.status).toBe(502);
      expect(await response.json()).toEqual({ error: { code: "MALFORMED_RESPONSE" } });
    }
  });

  it("propagates abort and preserves the original validated JSON for backend wire checks", async () => {
    admission.mockResolvedValue({ status: 200, token: fixtureToken });
    const controller = new AbortController();
    const original = '{ "expected_business_revision": 3, "expected_business_revision": 3, "expected_product_revision": 5 }';
    const upstream = vi.fn((_url: string, options: RequestInit) => {
      expect(options.body).toBe(original);
      controller.abort();
      expect(options.signal?.aborted).toBe(true);
      return Promise.reject(new DOMException("cancelled", "AbortError"));
    });
    vi.stubGlobal("fetch", upstream);
    const response = await proxyReadiness(new Request(request(original), { signal: controller.signal }), product.id, "assessment");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(upstream).toHaveBeenCalledOnce();
  });
});
