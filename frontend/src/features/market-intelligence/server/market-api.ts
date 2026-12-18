
import "server-only";
import { stagingFetch } from "@/lib/staging/runtime";

import { productIdSchema } from "@/features/products/product-contract";
import { InvalidRequest, privateProductHeaders, productMutationOrigin, readProductJson } from "@/features/products/server/product-mutate";
import { loadProductAccess, localProductUrl } from "@/features/products/server/product-read";
import { currency, matchesScope, operations, scopeQuery, type Operation } from "../contract";

const errors: Record<number, readonly string[]> = {
  401: ["AUTH_REQUIRED"], 403: ["FORBIDDEN"], 404: ["RESOURCE_NOT_FOUND"],
  409: ["PRODUCT_VERSION_CONFLICT", "PRODUCT_NOT_EDITABLE", "PROFILE_REQUIRED", "ONBOARDING_REQUIRED", "EMBEDDINGS_REQUIRED", "STALE_EMBEDDINGS"],
  413: ["PAYLOAD_TOO_LARGE"], 415: ["UNSUPPORTED_MEDIA_TYPE"],
  422: ["VALIDATION_ERROR", "UNSUPPORTED_CURRENCY", "UNSUPPORTED_OFFER_BASIS", "CONVERSION_RATE_UNAVAILABLE"],
  503: ["SERVICE_UNAVAILABLE"],
};

function failure(status: number, code?: unknown) {
  const allowed = errors[status];
  if (status === 409 && (typeof code !== "string" || !allowed.includes(code))) return failure(503);
  const fallback = allowed[0];
  return Response.json({ error: { code: typeof code === "string" && allowed.includes(code) ? code : fallback } },
    { status, headers: privateProductHeaders });
}

export async function forwardMarket(request: Request, productId: string, name: string) {
  if (!Object.hasOwn(operations, name) || !productIdSchema.safeParse(productId).success) return failure(404);
  const operation = name as Operation;
  const config = operations[operation];
  const get = config.method === "GET";
  if (request.method !== config.method) {
    return Response.json({ error: { code: "METHOD_NOT_ALLOWED" } },
      { status: 405, headers: { ...privateProductHeaders, Allow: config.method } });
  }
  if (!get && request.headers.get("origin") !== productMutationOrigin()) return failure(403);
  const access = await loadProductAccess();
  if (access.kind === "unavailable") return failure(503);
  if (access.kind === "redirect") {
    if (access.to === "/login") return failure(401);
    return failure(409, access.to === "/account" ? "PROFILE_REQUIRED" : "ONBOARDING_REQUIRED");
  }

  const params = new URL(request.url).searchParams;
  if (get ? params.size !== new Set(params.keys()).size : params.size > 0) return failure(422);
  const revision = params.get("expected_revision");
  let input: unknown;
  try {
    input = get ? {
      ...Object.fromEntries(params),
      expected_revision: revision && /^[1-9][0-9]{0,9}$/.test(revision) ? Number(revision) : undefined,
    } : await readProductJson(request);
  } catch (error) {
    return error instanceof InvalidRequest ? failure(error.status) : failure(422);
  }
  if (input && typeof input === "object") {
    if ("currency" in input && !currency.safeParse(input.currency).success) return failure(422, "UNSUPPORTED_CURRENCY");
    if ("offer_basis" in input && input.offer_basis !== "each") return failure(422, "UNSUPPORTED_OFFER_BASIS");
  }
  const parsed = config.request.safeParse(input);
  if (!parsed.success) return failure(422);
  try {
    const path = "/me/products/" + productId + "/market-intelligence/" + operation;
    const response = await stagingFetch(localProductUrl(path + (get ? "?" + scopeQuery(parsed.data) : "")), {
      method: request.method,
      headers: { Authorization: "Bearer " + access.token, ...(!get && { "Content-Type": "application/json" }) },
      body: get ? undefined : JSON.stringify(parsed.data),
      cache: "no-store", redirect: "error", signal: AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
    });
    const data = await response.json();
    if (errors[response.status]) return failure(response.status, data?.error?.code);
    const result = config.response.safeParse(data);
    if (response.status === 200 && result.success && matchesScope(result.data, productId, parsed.data)) {
      return Response.json(result.data, { headers: privateProductHeaders });
    }
  } catch {
    return failure(503);
  }
  return failure(503);
}
