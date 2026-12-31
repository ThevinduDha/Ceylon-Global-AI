import { beforeEach, describe, expect, it, vi } from "vitest";

import { forwardStudio } from "@/features/products/studio/server/studio-api";
import { analysisSchema, embeddingStatusSchema, reviewRequestSchema } from "@/features/products/studio/studio-contract";
import { confirmationRows, embeddingEligibility, mergeReview, studioErrorMessage } from "@/features/products/studio/studio-workflow";
import { analysis, analysisId, attemptKey, current, missing, product, productId } from "../fixtures/product-studio";

const access = vi.hoisted(() => vi.fn());
const upstream = vi.fn<typeof fetch>();
vi.mock("@/features/products/server/product-read", () => ({
  loadProductAccess: access,
  localProductUrl: (path: string) => "http://127.0.0.1:8000" + path,
}));

beforeEach(() => {
  vi.stubGlobal("fetch", upstream);
  upstream.mockReset();
  access.mockReset().mockResolvedValue({ kind: "ready", token: "test-only", name: "Fixture owner" });
});

describe("studio contract", () => {
  it("accepts live contract shapes and excludes unknown advice and vectors", () => {
    expect(analysisSchema.safeParse(analysis).success).toBe(true);
    const unusable = { ...analysis.suggestions, image_quality: { status: "unusable", flags: ["blur"] } };
    expect(analysisSchema.safeParse({ ...analysis, suggestions: unusable }).success).toBe(false);
    expect(analysisSchema.safeParse({ ...analysis, embeddings: [0] }).success).toBe(false);
    expect(embeddingStatusSchema.safeParse(current).success).toBe(true);
    expect(embeddingStatusSchema.safeParse({ ...current, status: "stale" }).success).toBe(false);
  });

  it.each([
    { category: { action: "correct", value: "unapproved" } },
    { colours: { action: "correct", value: ["blue", "blue"] } },
    { visual_description: { action: "correct", value: "New prose" } },
    { weight: { action: "reject" } },
  ])("rejects invalid corrections %#", (decisions) => {
    expect(reviewRequestSchema.safeParse({ expected_review_revision: 0, decisions }).success).toBe(false);
  });

  it("distinguishes changed, rejected, analysis-only and unconfirmed fields", () => {
    const summary = confirmationRows(product, { ...analysis, review_decisions: {
      category: { action: "reject" }, pattern: { action: "accept" }, colours: { action: "accept" },
    } });
    expect(summary.slice(0, 4).map(({ outcome }) => outcome)).toEqual(["rejected", "changed", "recorded", "unconfirmed"]);
    expect(summary[1]).toMatchObject({ before: ["brown"], after: ["blue", "yellow"] });
  });

  it("preserves local edits across conflicts and retains unrelated concurrent decisions", () => {
    expect(mergeReview({}, { colours: { action: "accept" } }, { category: { action: "reject" } }))
      .toEqual({ colours: { action: "accept" }, category: { action: "reject" } });
  });

  it("requires the confirmed revision, eligible photo and supported text for embeddings", () => {
    const confirmed = { ...analysis, review_state: "confirmed" as const, confirmed_revision: 3, confirmed_values: {} };
    expect(embeddingEligibility(product, confirmed, missing)).toBe("errors.embeddingText");
    expect(embeddingEligibility(product, confirmed, current)).toBe("errors.productChanged");
    expect(embeddingEligibility({ ...product, images: [] }, confirmed, missing)).toBe("embeddingNeedsConfirmation");
    const cpu = { ...confirmed, model: { ...confirmed.model, provider: "local-openclip-cpu-v5" } };
    expect(embeddingEligibility(product, cpu, missing)).toBe("embeddingProfileUnverified");
  });

  it.each([
    ["AUTH_REQUIRED", "auth"], ["FORBIDDEN", "forbidden"], ["RESOURCE_NOT_FOUND", "missing"],
    ["REVIEW_VERSION_CONFLICT", "reviewChanged"], ["PROVIDER_UNAVAILABLE", "unavailable"], ["ANALYSIS_TIMEOUT", "timeout"],
    ["ANALYSIS_OUTSIDE_PILOT", "outsidePilot"],
  ] as const)("maps %s to localized recovery guidance", (code, message) => {
    expect(studioErrorMessage({ error: { code } })).toBe(message);
  });
});

const request = (origin = "http://localhost:3000", key = attemptKey) => new Request(
  "http://localhost:3000/api/products/" + productId + "/ai-analyses",
  { method: "POST", headers: { Origin: origin, "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify({ image_id: product.images[0].id, expected_revision: 3, locale: "en",
      processing_notice_version: "local-hybrid-v1", external_processing_accepted: false }) },
);

describe("same-origin studio API", () => {
  it("forwards a UUID key server-side and rewrites a running result to its safe status path", async () => {
    upstream.mockResolvedValue(Response.json({ ...analysis, state: "running", review_state: "unavailable",
      suggestions: undefined, completed_at: null, allowed_actions: [] }, { status: 202, headers: { "Retry-After": "2" } }));
    const response = await forwardStudio(request(), "analyze", productId);
    expect(response.status).toBe(202);
    expect(response.headers.get("location")).toBe("/api/products/" + productId + "/ai-analyses/" + analysisId);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("retry-after")).toBe("2");
    expect(upstream.mock.calls[0][0]).toBe("http://127.0.0.1:8000/me/products/" + productId + "/ai-analyses");
    const headers = new Headers(upstream.mock.calls[0][1]?.headers);
    expect(headers.get("authorization")).toBe("Bearer test-only");
    expect(headers.get("idempotency-key")).toBe(attemptKey);
  });

  it("rejects origin, admission and invalid keys before dispatch", async () => {
    expect((await forwardStudio(request("http://example.test"), "analyze", productId)).status).toBe(403);
    expect((await forwardStudio(request(undefined, "bad"), "analyze", productId)).status).toBe(422);
    access.mockResolvedValue({ kind: "redirect", to: "/login" });
    expect((await forwardStudio(request(), "analyze", productId)).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("returns only a safe persisted attempt identity on failure", async () => {
    upstream.mockResolvedValue(Response.json({ error: { code: "ANALYSIS_TIMEOUT", analysis_id: analysisId, message: "internal detail" } }, { status: 504 }));
    const response = await forwardStudio(request(), "analyze", productId);
    expect(response.status).toBe(504);
    expect(await response.json()).toEqual({ error: { code: "ANALYSIS_TIMEOUT", analysis_id: analysisId } });
  });

  it("marks an identity mismatch as an uncertain write", async () => {
    upstream.mockResolvedValue(Response.json({ ...analysis, image_id: product.images[1].id }, { status: 201 }));
    const response = await forwardStudio(request(), "analyze", productId);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: { code: "SERVICE_UNAVAILABLE" }, uncertain: true });
  });

  it("withholds a recovery for another product and keeps read failures definite", async () => {
    upstream.mockResolvedValue(Response.json({ latest_analysis: { ...analysis, product_id: product.images[1].id } }));
    const response = await forwardStudio(new Request("http://localhost:3000/api/products/" + productId + "/ai-analyses"),
      "recover", productId);
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ error: { code: "SERVICE_UNAVAILABLE" } });
  });

  it("rejects a vector response for the wrong revision", async () => {
    upstream.mockResolvedValue(Response.json(current.embeddings, { status: 201 }));
    const response = await forwardStudio(new Request("http://localhost:3000/api/products/" + productId + "/ai-embeddings", {
      method: "POST", headers: { Origin: "http://localhost:3000", "Content-Type": "application/json" },
      body: JSON.stringify({ analysis_id: analysisId, expected_revision: 3 }),
    }), "embed", productId);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: { code: "SERVICE_UNAVAILABLE" }, uncertain: true });
  });

  it.each([
    { operation: "recover", method: "GET", suffix: "/ai-analyses", reply: { latest_analysis: analysis } },
    { operation: "analysis", method: "GET", suffix: "/ai-analyses/" + analysisId, reply: analysis },
    { operation: "review", method: "PUT", suffix: "/ai-analyses/" + analysisId + "/review",
      payload: { expected_review_revision: 0, decisions: { colours: { action: "accept" } } }, reply: analysis },
    { operation: "confirm", method: "POST", suffix: "/ai-analyses/" + analysisId + "/confirm",
      payload: { expected_revision: 3, expected_review_revision: 0 }, reply: { analysis, product } },
    { operation: "embeddingStatus", method: "GET", suffix: "/ai-embeddings", reply: current },
    { operation: "embed", method: "POST", suffix: "/ai-embeddings",
      payload: { analysis_id: analysisId, expected_revision: 4 }, reply: current.embeddings },
  ] as const)("forwards the exact $operation contract", async ({ operation, method, suffix, reply, ...input }) => {
    const payload = "payload" in input ? JSON.stringify(input.payload) : undefined;
    const status = operation === "embed" ? 201 : 200;
    upstream.mockResolvedValue(Response.json(reply, { status }));
    const init = { method, body: payload, headers: {
      Origin: "http://localhost:3000", "Content-Type": "application/json", "Idempotency-Key": attemptKey,
    } };
    const response = await forwardStudio(new Request("http://localhost:3000/api/products/" + productId + suffix, init),
      operation, productId, suffix.includes(analysisId) ? analysisId : undefined);
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual(reply);
    const [destination, options] = upstream.mock.calls[0];
    expect(destination).toBe("http://127.0.0.1:8000/me/products/" + productId + suffix);
    expect(options?.method).toBe(method);
    expect(options?.body ? JSON.parse(String(options.body)) : undefined).toEqual(payload ? JSON.parse(payload) : undefined);
    expect(new Headers(options?.headers).get("idempotency-key")).toBe(operation === "confirm" ? attemptKey : null);
  });
});
