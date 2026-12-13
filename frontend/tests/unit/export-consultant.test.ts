import { beforeEach, describe, expect, it, vi } from "vitest";

import { consultantQuery, matchesQuery, predefinedResponse, questionIssue, questionLength,
  publicStatuses, type ConsultantQuery } from "@/features/export-consultant/contract";
import { consultationDestination, consultantHref } from "@/features/export-consultant/handoff";
import { problemPresentation, predefinedPresentation } from "@/features/export-consultant/presentation";
import { consultationProduct } from "@/features/export-consultant/product-context";
import { proxyConsultation } from "@/features/export-consultant/server/proxy";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

import { consultation, requestId } from "../fixtures/export-consultant";
import { product, productId } from "../fixtures/product-studio";

const { session } = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock("@/features/auth/server/account", () => ({ accountSession: session }));
vi.mock("@/features/products/server/product-read", () => ({ localProductUrl: (path: string) => "http://127.0.0.1:8000" + path }));
const upstream = vi.fn<typeof fetch>();
const origin = "http://localhost:3000";
const input: ConsultantQuery = { question: "How do I label this textile?", response_language: "si", target_jurisdiction: "EU",
  product_context: { product_id: productId, expected_revision: 3 } };

function request({ body = JSON.stringify(input), headers, query = "", signal }: {
  body?: string; headers?: Record<string, string>; query?: string; signal?: AbortSignal;
} = {}) {
  return new Request(origin + "/api/export-consultant/query" + query, { method: "POST", body, signal,
    headers: { Origin: origin, "Content-Type": "application/json", ...headers } });
}

function keys(object: Record<string, unknown>): string[] {
  return Object.entries(object).flatMap(([key, value]) => value !== null && typeof value === "object"
    ? keys(value as Record<string, unknown>).map((child) => `${key}.${child}`) : [key]).sort();
}

describe("consultant wire contract and localized presentation", () => {
  it("preserves multiline and multilingual questions and counts Unicode code points", () => {
    const question = "  සිංහල\u200d\nதமிழ்\t😀  ";
    expect(consultantQuery.parse({ ...input, question }).question).toBe(question);
    expect(questionLength("😀".repeat(2000))).toBe(2000);
    expect(questionIssue("😀".repeat(2000))).toBeUndefined();
    expect(questionIssue("😀".repeat(2001))).toBe("tooLong");
    expect(questionIssue(" \n\u200c\u200d")).toBe("emptyQuestion");
    expect(questionIssue("test\u202e")).toBe("invalidQuestion");
  });

  it.each([{ response_language: null }, { response_language: "de" }, { target_jurisdiction: "ZZ" }, { target_jurisdiction: "eu" },
    { product_context: { product_id: productId, expected_revision: 0 } }, { product_context: { product_id: productId.toUpperCase(), expected_revision: 3 } },
    { product_context: { product_id: productId, revision: 3 } }, { claims: [] }])("rejects unsupported request fields %j", (invalid) => {
    expect(consultantQuery.safeParse({ ...input, ...invalid }).success).toBe(false);
  });

  it.each(["clarification_required", "insufficient_evidence", "out_of_scope"] as const)("validates %s and its presentation", (status) => {
    const result = predefinedResponse.parse(consultation(input, status));
    expect(matchesQuery(result, input)).toBe(true);
    expect(en.ExportConsultant.result[predefinedPresentation(result.message_code)].title).toBeTruthy();
  });

  it.each([{ claims: [{}] }, { citations: [{}] }, { next_steps: ["private"] }, { model: "qwen" }, { status: "answered" },
    { status: "partial" }, { language: "fr" }, { message_code: "OUT_OF_SCOPE" }, { clarification: [] },
    { clarification: ["PRODUCT_USE_REQUIRED", "PRODUCT_USE_REQUIRED"] }, { limitations: ["PRIVATE_DETAIL"] }, { unexpected: "evidence" }])(
    "fails closed on %j", (invalid) => {
      expect(predefinedResponse.safeParse({ ...consultation(input), ...invalid }).success).toBe(false);
    });

  it("validates effective language, jurisdiction, owner product and expected revision independently", () => {
    const result = consultation(input);
    expect(matchesQuery({ ...result, language: "ta" }, input)).toBe(false);
    expect(matchesQuery({ ...result, target_jurisdiction: "US" }, input)).toBe(false);
    expect(matchesQuery({ ...result, product_context: { product_id: productId, revision: 4 } }, input)).toBe(false);
    expect(matchesQuery({ ...result, product_context: null }, input)).toBe(false);
    expect(matchesQuery({ ...consultation({ question: input.question }), language: "ta" }, { question: input.question })).toBe(true);
  });

  it("projects a minimal product summary and excludes archived products", () => {
    expect(consultationProduct(product)).toEqual({ id: productId, name: product.name, category: product.category, revision: product.revision });
    expect(consultationProduct({ ...product, status: "archived" })).toBeNull();
  });

  it("maintains translation parity and gives every error a localized presentation", () => {
    expect(keys(si.ExportConsultant)).toEqual(keys(en.ExportConsultant));
    expect(keys(ta.ExportConsultant)).toEqual(keys(en.ExportConsultant));
    for (const dictionary of [en, si, ta]) {
      expect(dictionary.Workspace.consultant).toBe(dictionary.ExportConsultant.title);
      for (const code of Object.keys(publicStatuses)) expect(dictionary.ExportConsultant.result[problemPresentation(code).key].body).toBeTruthy();
    }
    expect(problemPresentation("constructor")).toEqual({ key: "malformed" });
    expect(problemPresentation("GENERATION_UNAVAILABLE")).toEqual({ key: "generation" });
  });
});

describe("protected consultant proxy", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", upstream);
    upstream.mockReset();
    session.mockReset().mockResolvedValue({ status: 200, token: "server-fixture" });
  });

  it("forwards validated JSON to the fixed operation, using only the admitted bearer", async () => {
    upstream.mockResolvedValueOnce(Response.json(consultation(input)));
    const response = await proxyConsultation(request({ headers: { Authorization: "Bearer caller-fixture" } }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(upstream).toHaveBeenCalledExactlyOnceWith("http://127.0.0.1:8000/me/export-consultant/query", expect.objectContaining({
      method: "POST", cache: "no-store", redirect: "error", body: JSON.stringify(input),
      headers: { Authorization: "Bearer server-fixture", "Content-Type": "application/json" },
    }));
  });

  it("rejects cross-origin, invalid session, oversized, compressed, non-UTF-8 and query-string requests", async () => {
    expect((await proxyConsultation(request({ headers: { Origin: "http://127.0.0.1:3000" } }))).status).toBe(403);
    expect(session).not.toHaveBeenCalled();
    session.mockResolvedValueOnce({ status: 401 }).mockResolvedValueOnce({ status: 403 });
    expect((await proxyConsultation(request())).status).toBe(401);
    expect((await proxyConsultation(request())).status).toBe(403);
    expect((await proxyConsultation(request({ body: " ".repeat(16 * 1024 + 1) }))).status).toBe(413);
    expect((await proxyConsultation(request({ headers: { "Content-Encoding": "gzip" } }))).status).toBe(415);
    expect((await proxyConsultation(request({ headers: { "Content-Type": "application/json; charset=utf-16" } }))).status).toBe(415);
    expect((await proxyConsultation(request({ query: "?target=EU" }))).status).toBe(422);
    expect(upstream).not.toHaveBeenCalled();
  });

  it.each(["GENERATION_UNAVAILABLE", "RETRIEVAL_UNAVAILABLE", "PRODUCT_VERSION_CONFLICT", "RESOURCE_NOT_FOUND"] as const)(
    "preserves the status and strips prose for %s", async (code) => {
      upstream.mockResolvedValueOnce(Response.json({ error: { code, message: "Internal fixture detail", request_id: requestId } },
        { status: publicStatuses[code] }));
      const response = await proxyConsultation(request());
      expect(response.status).toBe(publicStatuses[code]);
      expect(await response.json()).toEqual({ error: { code } });
    });

  it("keeps duplicate input visible to FastAPI and rejects unsupported upstream payloads", async () => {
    const raw = '{"question":"first","question":"second"}';
    upstream.mockResolvedValueOnce(Response.json({ error: { code: "VALIDATION_ERROR", message: "Invalid", request_id: requestId } }, { status: 422 }));
    expect((await proxyConsultation(request({ body: raw }))).status).toBe(422);
    expect(upstream.mock.calls[0][1]?.body).toBe(raw);
    upstream.mockResolvedValueOnce(Response.json({ ...consultation(input), citations: ["private"] }));
    upstream.mockResolvedValueOnce(Response.json({ error: { code: "GENERATION_UNAVAILABLE", message: "Invalid", request_id: requestId } }, { status: 409 }));
    upstream.mockResolvedValueOnce(new Response(" ".repeat(16 * 1024 + 1), { headers: { "Content-Type": "application/json" } }));
    for (let i = 0; i < 3; i++) expect(await (await proxyConsultation(request())).json()).toEqual({ error: { code: "MALFORMED_RESPONSE" } });
  });

  it("propagates cancellation to the upstream fetch and sends one request", async () => {
    const controller = new AbortController();
    upstream.mockImplementationOnce((_url, init) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true });
    }));
    const response = proxyConsultation(request({ signal: controller.signal }));
    await vi.waitFor(() => expect(upstream).toHaveBeenCalledOnce());
    controller.abort();
    expect((await response).status).toBe(503);
    expect(upstream.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });
});
it("preserves destination identity and discards unsupported or repeated hints", () => {
  expect(consultationDestination("DEU")).toBe("DE");
  expect(consultationDestination("FRA")).toBe("FR");
  expect(consultationDestination("EU")).toBe("EU");
  expect(consultationDestination(["EU", "US"])).toBe("");
  expect(consultantHref(productId, "USA")).toBe(`/export-consultant?productId=${productId}&destination=US`);
  expect(consultantHref(productId, "CA")).toBe(`/export-consultant?productId=${productId}`);
});
