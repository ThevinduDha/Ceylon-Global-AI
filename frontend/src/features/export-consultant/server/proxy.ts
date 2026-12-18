import "server-only";
import { stagingFetch } from "@/lib/staging/runtime";

import { accountSession } from "@/features/auth/server/account";
import { productIdSchema } from "@/features/products/product-contract";
import { boundedBody, InvalidRequest, privateProductHeaders, productMutationOrigin } from "@/features/products/server/product-mutate";
import { localProductUrl } from "@/features/products/server/product-read";

import { CONSULTANT_BODY_LIMIT, consultantQuery, consultationResponse, matchesQuery, publicStatuses,
  questionIssue, upstreamError, upstreamStatuses, type ConsultantError } from "../contract";
import { historyDetail, historyPage, historySaveHeader, historySaveStatus } from "../history-contract";

const mediaType = /^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i;

function failure(code: ConsultantError) {
  return Response.json({ error: { code } }, { status: publicStatuses[code], headers: privateProductHeaders });
}

export async function proxyConsultation(request: Request) {
  if (request.headers.get("origin") !== productMutationOrigin()) return failure("FORBIDDEN");
  const session = await accountSession();
  if (session.status === 401) return failure("AUTH_REQUIRED");
  if (session.status === 403) return failure("FORBIDDEN");
  if (session.status !== 200) return failure("SERVICE_UNAVAILABLE");
  if (new URL(request.url).searchParams.size) return failure("VALIDATION_ERROR");
  if (!mediaType.test(request.headers.get("content-type") ?? "") ||
      !/^identity$/i.test(request.headers.get("content-encoding") ?? "identity")) return failure("UNSUPPORTED_MEDIA_TYPE");

  let body: string;
  let destination: string;
  try {
    destination = localProductUrl("/me/export-consultant/query");
  } catch {
    return failure("SERVICE_UNAVAILABLE");
  }
  let value: unknown;
  try {
    body = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await boundedBody(request, CONSULTANT_BODY_LIMIT));
    value = JSON.parse(body);
  } catch (error) {
    return failure(error instanceof InvalidRequest && error.status === 413 ? "PAYLOAD_TOO_LARGE" : "VALIDATION_ERROR");
  }
  const query = consultantQuery.safeParse(value);
  if (!query.success) {
    return failure(typeof value === "object" && value !== null && "question" in value && typeof value.question === "string" &&
      questionIssue(value.question) === "tooLong" ? "QUERY_TOO_LONG" : "VALIDATION_ERROR");
  }

  let response: Response;
  try {
    response = await stagingFetch(destination, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.token },
      // Retain the original JSON so FastAPI can enforce duplicate-key and numeric wire rules.
      body, cache: "no-store", redirect: "error", signal: AbortSignal.any([request.signal, AbortSignal.timeout(32_000)]),
    });
  } catch (error) {
    return failure(error instanceof Error && error.name === "TimeoutError" ? "SERVICE_UNAVAILABLE" : "NETWORK_ERROR");
  }

  try {
    if (!mediaType.test(response.headers.get("content-type") ?? "")) return failure("MALFORMED_RESPONSE");
    const payload: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
      .decode(await boundedBody(response, CONSULTANT_BODY_LIMIT)));
    if (response.status === 200) {
      const parsed = consultationResponse.safeParse(payload);
      if (parsed.success && matchesQuery(parsed.data, query.data)) {
        const headers = new Headers(privateProductHeaders);
        if (query.data.history_save_id) {
          const saved = historySaveStatus.safeParse(response.headers.get(historySaveHeader));
          headers.set(historySaveHeader, saved.success ? saved.data : "unavailable");
        }
        return Response.json(parsed.data, { headers });
      }
    } else {
      const parsed = upstreamError.safeParse(payload);
      if (parsed.success && upstreamStatuses[parsed.data.error.code] === response.status) return failure(parsed.data.error.code);
    }
  } catch {
    // Every decoding and contract failure is represented by the same public error.
  }
  return failure("MALFORMED_RESPONSE");
}

export async function proxyConsultationHistory(request: Request, id?: string) {
  const deleting = request.method === "DELETE";
  if (deleting && request.headers.get("origin") !== productMutationOrigin()) return failure("FORBIDDEN");
  const session = await accountSession();
  if (session.status === 401) return failure("AUTH_REQUIRED");
  if (session.status === 403) return failure("FORBIDDEN");
  if (session.status !== 200) return failure("SERVICE_UNAVAILABLE");

  const params = new URL(request.url).searchParams;
  const before = params.get("before");
  if ((id !== undefined && (!productIdSchema.safeParse(id).success || params.size)) ||
      (id === undefined && params.size && (params.size !== 1 || !productIdSchema.safeParse(before).success))) {
    return failure("VALIDATION_ERROR");
  }
  if (deleting) {
    try {
      if ((await boundedBody(request, 1)).byteLength) return failure("VALIDATION_ERROR");
    } catch {
      return failure("VALIDATION_ERROR");
    }
  }

  let response: Response;
  try {
    const suffix = id !== undefined ? "/" + id : before ? "?before=" + before : "";
    const destination = localProductUrl("/me/export-consultant/history" + suffix);
    response = await stagingFetch(destination, {
      method: request.method, headers: { Authorization: "Bearer " + session.token },
      cache: "no-store", redirect: "error", signal: AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
    });
  } catch {
    return failure("SERVICE_UNAVAILABLE");
  }
  if (deleting && response.status === 204) return new Response(null, { status: 204, headers: privateProductHeaders });
  if (response.status === 401) return failure("AUTH_REQUIRED");
  if (response.status === 403) return failure("FORBIDDEN");
  if (response.status === 404) return failure("RESOURCE_NOT_FOUND");
  if (response.status === 503) return failure("SERVICE_UNAVAILABLE");
  if (!deleting && response.status === 200 && mediaType.test(response.headers.get("content-type") ?? "")) {
    try {
      const payload: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
        .decode(await boundedBody(response, CONSULTANT_BODY_LIMIT)));
      if (id === undefined) {
        const parsed = historyPage.safeParse(payload);
        if (parsed.success) return Response.json(parsed.data, { headers: privateProductHeaders });
      } else {
        const parsed = historyDetail.safeParse(payload);
        if (parsed.success && parsed.data.item.id === id) return Response.json(parsed.data, { headers: privateProductHeaders });
      }
    } catch {
      // Reject unreadable history instead of forwarding upstream content.
    }
  }
  return failure("MALFORMED_RESPONSE");
}
