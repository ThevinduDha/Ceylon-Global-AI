import type { z } from "zod";

import {
  analysisRecoverySchema, analysisSchema, confirmationSchema, embeddingSetSchema, embeddingStatusSchema, studioErrorSchema,
  type AnalysisRequest, type ConfirmationRequest, type Decisions, type StudioError,
} from "./studio-contract";

export type StudioResult<T> = { ok: true; data: T } | ({ ok: false } & StudioError);
export const unavailable = { error: { code: "SERVICE_UNAVAILABLE" } } as const;

export function studioClient(productId: string, lifetime?: AbortSignal) {
  const base = "/api/products/" + productId;
  const analyses = base + "/ai-analyses";
  const embeddings = base + "/ai-embeddings";
  async function request<T>(path: string, schema: z.ZodType<T>, method = "GET", body?: object, key?: string): Promise<StudioResult<T>> {
    const headers = new Headers();
    if (body) headers.set("Content-Type", "application/json");
    if (key) headers.set("Idempotency-Key", key);
    const deadline = AbortSignal.timeout(56_000);
    try {
      const response = await fetch(path, {
        method, headers, body: body && JSON.stringify(body), cache: "no-store", redirect: "error",
        signal: lifetime ? AbortSignal.any([lifetime, deadline]) : deadline,
      });
      const data: unknown = await response.json();
      if (response.ok) {
        const parsed = schema.safeParse(data);
        if (parsed.success) return { ok: true, data: parsed.data };
      } else {
        const parsed = studioErrorSchema.safeParse(data);
        if (parsed.success) return { ok: false, ...parsed.data };
      }
    } catch {
      // Writes use the same identity on an explicit recovery, when the contract permits it.
    }
    return { ok: false, ...unavailable, ...(method !== "GET" ? { uncertain: true } : {}) };
  }

  return {
    analyze: (body: AnalysisRequest, key: string) => request(analyses, analysisSchema, "POST", body, key),
    recover: () => request(analyses, analysisRecoverySchema),
    analysis: (id: string) => request(analyses + "/" + id, analysisSchema),
    review: (id: string, expected_review_revision: number, decisions: Decisions) =>
      request(analyses + "/" + id + "/review", analysisSchema, "PUT", { expected_review_revision, decisions }),
    confirm: (id: string, body: ConfirmationRequest, key: string) =>
      request(analyses + "/" + id + "/confirm", confirmationSchema, "POST", body, key),
    embeddingStatus: () => request(embeddings, embeddingStatusSchema),
    embed: (analysis_id: string, expected_revision: number) =>
      request(embeddings, embeddingSetSchema, "POST", { analysis_id, expected_revision }),
  };
}
