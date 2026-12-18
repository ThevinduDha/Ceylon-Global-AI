import "server-only";
import { stagingFetch } from "@/lib/staging/runtime";

import { accountSession } from "@/features/auth/server/account";
import { productIdSchema } from "@/features/products/product-contract";
import { boundedBody, InvalidRequest, privateProductHeaders, productMutationOrigin } from "@/features/products/server/product-mutate";
import { localProductUrl } from "@/features/products/server/product-read";
import {
  assessmentRequest, assessmentSchema, availabilitySchema, BODY_LIMIT, matchesAssessment,
  publicStatuses, RESPONSE_LIMIT, upstreamError, upstreamStatuses, type AssessmentInput, type ReadinessError,
} from "../contract";

const mediaType = /^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i;
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function failure(code: ReadinessError, allow?: string) {
  return Response.json({ error: { code } }, { status: publicStatuses[code],
    headers: { ...privateProductHeaders, ...(allow ? { Allow: allow } : {}) } });
}

export async function proxyReadiness(request: Request, productId: string, operation: string) {
  if (operation !== "availability" && operation !== "assessment") return failure("RESOURCE_NOT_FOUND");
  const compute = operation === "assessment";
  const method = compute ? "POST" : "GET";
  if (request.method !== method) return failure("METHOD_NOT_ALLOWED", method);
  const origin = request.headers.get("origin");
  if (compute && origin !== productMutationOrigin()) return failure("FORBIDDEN");
  const session = await accountSession();
  if (session.status === 401) return failure("AUTH_REQUIRED");
  if (session.status === 403) return failure("FORBIDDEN");
  if (session.status !== 200) return failure("SERVICE_UNAVAILABLE");
  if (!productIdSchema.safeParse(productId).success || new URL(request.url).searchParams.size) return failure("VALIDATION_ERROR");

  let body: string | undefined;
  let input: AssessmentInput | undefined;
  if (compute) {
    if (!mediaType.test(request.headers.get("content-type") ?? "") ||
      !/^identity$/i.test(request.headers.get("content-encoding") ?? "identity")) return failure("UNSUPPORTED_MEDIA_TYPE");
    try {
      body = decoder.decode(await boundedBody(request, BODY_LIMIT));
      const parsed = assessmentRequest.safeParse(JSON.parse(body));
      if (!parsed.success) return failure("VALIDATION_ERROR");
      input = parsed.data;
    } catch (error) {
      return failure(error instanceof InvalidRequest && error.status === 413 ? "PAYLOAD_TOO_LARGE" : "VALIDATION_ERROR");
    }
  }

  let destination: string;
  try {
    destination = localProductUrl(`/me/products/${productId}/export-readiness/${operation}`);
  } catch {
    return failure("SERVICE_UNAVAILABLE");
  }
  let upstream: Response;
  try {
    upstream = await stagingFetch(destination, {
      method, headers: { Authorization: "Bearer " + session.token,
        ...(compute && { "Content-Type": "application/json", Origin: productMutationOrigin() }) },
      // Preserve JSON syntax for FastAPI's duplicate-key and strict numeric checks.
      body, cache: "no-store", redirect: "error", signal: AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]),
    });
  } catch (error) {
    return failure(error instanceof Error && error.name === "TimeoutError" ? "SERVICE_UNAVAILABLE" : "NETWORK_ERROR");
  }

  try {
    if (!mediaType.test(upstream.headers.get("content-type") ?? "")) return failure("MALFORMED_RESPONSE");
    const payload: unknown = JSON.parse(decoder.decode(await boundedBody(upstream, RESPONSE_LIMIT)));
    if (upstream.status !== 200) {
      const parsed = upstreamError.safeParse(payload);
      if (parsed.success && upstreamStatuses[parsed.data.error.code] === upstream.status) return failure(parsed.data.error.code);
    } else if (input) {
      const parsed = assessmentSchema.safeParse(payload);
      if (parsed.success && matchesAssessment(parsed.data, productId, input)) return Response.json(parsed.data, { headers: privateProductHeaders });
    } else {
      const parsed = availabilitySchema.safeParse(payload);
      if (parsed.success && parsed.data.product_id === productId) return Response.json(parsed.data, { headers: privateProductHeaders });
    }
  } catch {
    // Treat an undecodable or over-limit upstream response as invalid.
  }
  return failure("MALFORMED_RESPONSE");
}
