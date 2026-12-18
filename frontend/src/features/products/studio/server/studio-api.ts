import "server-only";
import { stagingFetch } from "@/lib/staging/runtime";

import { productIdSchema } from "../../product-contract";
import { mutationKeySchema } from "../../product-edit-contract";
import { InvalidRequest, privateProductHeaders, productMutationOrigin, readProductJson } from "../../server/product-mutate";
import { loadProductAccess, localProductUrl } from "../../server/product-read";
import {
  analysisRecoverySchema, analysisRequestSchema, analysisSchema, confirmationSchema, confirmRequestSchema, embeddingRequestSchema,
  embeddingSetSchema, embeddingStatusSchema, reviewRequestSchema, studioErrorSchema, type StudioError,
} from "../studio-contract";

const operations = {
  analyze: { method: "POST", request: analysisRequestSchema, response: analysisSchema, statuses: [200, 201, 202], key: true },
  recover: { method: "GET", request: null, response: analysisRecoverySchema, statuses: [200], key: false },
  analysis: { method: "GET", request: null, response: analysisSchema, statuses: [200], key: false },
  review: { method: "PUT", request: reviewRequestSchema, response: analysisSchema, statuses: [200], key: false },
  confirm: { method: "POST", request: confirmRequestSchema, response: confirmationSchema, statuses: [200], key: true },
  embeddingStatus: { method: "GET", request: null, response: embeddingStatusSchema, statuses: [200], key: false },
  embed: { method: "POST", request: embeddingRequestSchema, response: embeddingSetSchema, statuses: [200, 201], key: false },
} as const;

type Operation = keyof typeof operations;
type ErrorCode = StudioError["error"]["code"];
const errors: Record<number, readonly ErrorCode[]> = {
  401: ["AUTH_REQUIRED"], 403: ["FORBIDDEN"], 404: ["RESOURCE_NOT_FOUND"],
  409: ["PRODUCT_VERSION_CONFLICT", "REVIEW_VERSION_CONFLICT", "PRODUCT_NOT_EDITABLE", "ANALYSIS_NOT_REVIEWABLE",
    "IMAGE_NOT_READY", "PROCESSING_NOTICE_CHANGED", "IDEMPOTENCY_CONFLICT", "REQUEST_IN_PROGRESS", "ANALYSIS_STALE",
    "EMBEDDING_TEXT_UNAVAILABLE", "PROFILE_REQUIRED", "ONBOARDING_REQUIRED"],
  413: ["PAYLOAD_TOO_LARGE"], 415: ["UNSUPPORTED_MEDIA_TYPE"],
  422: ["VALIDATION_ERROR", "IMAGE_INVALID", "PROVIDER_REFUSED", "EXTERNAL_PROCESSING_CONSENT_REQUIRED"],
  429: ["RATE_LIMITED", "PROVIDER_RATE_LIMITED"], 502: ["MODEL_OUTPUT_INVALID"],
  503: ["SERVICE_UNAVAILABLE", "EMBEDDING_UNAVAILABLE", "IMAGE_UNAVAILABLE", "PROVIDER_UNAVAILABLE", "ANALYSIS_INTERRUPTED"],
  504: ["ANALYSIS_TIMEOUT"],
};

function failure(status: number, code = errors[status][0]) {
  return Response.json({ error: { code } }, { status, headers: privateProductHeaders });
}

export async function forwardStudio(request: Request, operation: Operation, productId: string, analysisId?: string) {
  const config = operations[operation];
  if (request.method !== config.method || new URL(request.url).searchParams.size) return failure(422);
  if (config.request && request.headers.get("origin") !== productMutationOrigin()) return failure(403);
  const access = await loadProductAccess();
  if (access.kind === "unavailable") return failure(503);
  if (access.kind === "redirect") {
    if (access.to === "/login") return failure(401);
    return failure(409, access.to === "/account" ? "PROFILE_REQUIRED" : "ONBOARDING_REQUIRED");
  }

  const needsAnalysis = operation === "analysis" || operation === "review" || operation === "confirm";
  if (!productIdSchema.safeParse(productId).success ||
    (needsAnalysis && !productIdSchema.safeParse(analysisId).success)) return failure(404);
  const embedding = operation === "embed" || operation === "embeddingStatus";
  const path = "/me/products/" + productId + (embedding ? "/ai-embeddings" : "/ai-analyses") +
    (needsAnalysis ? "/" + analysisId : "") + (operation === "review" || operation === "confirm" ? "/" + operation : "");

  const headers = new Headers({ Authorization: "Bearer " + access.token });
  let body: string | undefined;
  let requestedImage: string | undefined;
  let requestedAnalysis: string | undefined;
  let requestedRevision: number | undefined;
  try {
    if (config.key) {
      const key = mutationKeySchema.safeParse(request.headers.get("idempotency-key"));
      if (!key.success) return failure(422);
      headers.set("Idempotency-Key", key.data);
    }
    if (config.request) {
      const parsed = config.request.safeParse(await readProductJson(request, 8 * 1024));
      if (!parsed.success) return failure(422);
      body = JSON.stringify(parsed.data);
      if ("image_id" in parsed.data) requestedImage = parsed.data.image_id;
      if ("analysis_id" in parsed.data) {
        requestedAnalysis = parsed.data.analysis_id;
        requestedRevision = parsed.data.expected_revision;
      }
      headers.set("Content-Type", "application/json");
    }
  } catch (error) {
    return failure(error instanceof InvalidRequest ? error.status : 422);
  }

  try {
    const upstream = await stagingFetch(localProductUrl(path), {
      method: config.method, body, headers, cache: "no-store", redirect: "error",
      signal: AbortSignal.timeout(operation === "analyze" || operation === "embed" ? 48_000 : 12_000),
    });
    const allowed = errors[upstream.status];
    const data: unknown = await upstream.json();
    if (allowed) {
      const parsed = studioErrorSchema.safeParse(data);
      const error = parsed.success && allowed.includes(parsed.data.error.code)
        ? parsed.data.error : { code: allowed[0] };
      // Only FastAPI's allowlisted error code and, for a persisted attempt, the safe ID cross the boundary.
      const safe = operation === "analyze" ? error : { code: error.code };
      return Response.json({ error: safe }, { status: upstream.status, headers: privateProductHeaders });
    }
    if ((config.statuses as readonly number[]).includes(upstream.status)) {
      const parsed = config.response.safeParse(data);
      if (parsed.success) {
        const result = parsed.data;
        const analysis = "analysis" in result ? result.analysis : "review_state" in result ? result :
          "latest_analysis" in result ? result.latest_analysis : undefined;
        const pair = "embeddings" in result ? result.embeddings : "profile" in result ? result : undefined;
        if ((analysis && (analysis.product_id !== productId || (analysisId && analysis.id !== analysisId) ||
            (requestedImage && analysis.image_id !== requestedImage))) ||
            ("product" in result && result.product.id !== productId) ||
            (pair && (pair.product_id !== productId || (requestedAnalysis &&
              (pair.analysis_id !== requestedAnalysis || pair.product_revision !== requestedRevision)))) ||
            (operation === "analyze" && (upstream.status === 202) !== (analysis?.state === "running"))) {
          throw new Error("Studio response did not match the request.");
        }
        const safeHeaders = new Headers(privateProductHeaders);
        const retryAfter = upstream.headers.get("Retry-After");
        if (retryAfter && /^\d{1,2}$/.test(retryAfter)) safeHeaders.set("Retry-After", retryAfter);
        if (operation === "analyze" && analysis && upstream.status !== 200) {
          safeHeaders.set("Location", "/api/products/" + productId + "/ai-analyses/" + analysis.id);
        }
        return Response.json(result, { status: upstream.status, headers: safeHeaders });
      }
    }
  } catch {
    // An interrupted or unverifiable response can follow a committed write.
  }
  return Response.json({
    error: { code: "SERVICE_UNAVAILABLE" }, ...(config.request ? { uncertain: true } : {}),
  }, { status: 503, headers: privateProductHeaders });
}
