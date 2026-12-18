import "server-only";
import { appOrigin, stagingFetch } from "@/lib/staging/runtime";

import {
  alternativeTextSchema, imageOrderSchema, imageResponseSchema, MULTIPART_LIMIT, mutationErrorSchema,
  mutationKeySchema, productChangeSchema, productInputSchema, replacementSchema, revisionSchema,
  SOURCE_LIMIT, statusChangeSchema, type MutationError,
} from "../product-edit-contract";
import { productDetailSchema, productIdSchema } from "../product-contract";
import { loadProduct, loadProductAccess, localProductUrl } from "./product-read";

export const privateProductHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
export const productMutationOrigin = () => appOrigin();
type Operation = "create" | "update" | "status" | "upload" | "replace" | "order" | "remove";
const methods = { create: "POST", update: "PUT", status: "PUT", upload: "POST", replace: "PUT", order: "PUT", remove: "DELETE" };
const errorsByStatus: Record<number, MutationError[]> = {
  401: ["AUTH_REQUIRED"], 403: ["FORBIDDEN"], 404: ["RESOURCE_NOT_FOUND"],
  409: ["PROFILE_REQUIRED", "ONBOARDING_REQUIRED", "PRODUCT_VERSION_CONFLICT", "INVALID_PRODUCT_TRANSITION",
    "PRODUCT_NOT_EDITABLE", "IMAGE_LIMIT_REACHED", "IDEMPOTENCY_CONFLICT", "REQUEST_IN_PROGRESS", "REQUEST_NO_LONGER_APPLICABLE"],
  413: ["PAYLOAD_TOO_LARGE"], 415: ["UNSUPPORTED_MEDIA_TYPE"], 422: ["VALIDATION_ERROR"], 429: ["RATE_LIMITED"],
};

function reply(data: unknown, status: number) {
  return Response.json(data, { status, headers: privateProductHeaders });
}

function failure(status: number, code: MutationError = errorsByStatus[status]?.[0] ?? "SERVICE_UNAVAILABLE", uncertain = false) {
  return reply({ error: { code }, ...(uncertain ? { uncertain: true } : {}) }, status);
}

function accessFailure(access: Exclude<Awaited<ReturnType<typeof loadProductAccess>>, { kind: "ready" }>) {
  if (access.kind === "unavailable") return failure(503);
  if (access.to === "/login") return failure(401);
  return failure(409, access.to === "/account" ? "PROFILE_REQUIRED" : "ONBOARDING_REQUIRED");
}

export class InvalidRequest extends Error {
  constructor(readonly status: number) { super("Invalid product request"); }
}

export async function boundedBody(request: Request | Response, maximum: number) {
  const declared = request.headers.get("content-length");
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > maximum)) throw new InvalidRequest(413);
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximum) {
        await reader.cancel().catch(() => undefined);
        throw new InvalidRequest(413);
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  return bytes;
}

function requestMediaType(request: Request) {
  const encoding = request.headers.get("content-encoding");
  if (encoding && encoding.toLowerCase() !== "identity") throw new InvalidRequest(415);
  return request.headers.get("content-type") ?? "";
}

export async function readProductJson(request: Request, maximum = 32 * 1024): Promise<unknown> {
  if (requestMediaType(request).split(";")[0].trim().toLowerCase() !== "application/json") throw new InvalidRequest(415);
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await boundedBody(request, maximum)));
}

async function multipart(request: Request): Promise<FormData> {
  const type = requestMediaType(request);
  if (type.split(";")[0].trim().toLowerCase() !== "multipart/form-data") throw new InvalidRequest(415);
  const bytes = await boundedBody(request, MULTIPART_LIMIT);
  const original = await new Response(bytes, { headers: { "Content-Type": type } }).formData();
  const entries = [...original.keys()];
  const file = original.get("file");
  const revision = original.get("expected_revision");
  const alt = original.get("alt_text");
  const checkedAlt = alternativeTextSchema.safeParse(alt);
  if (entries.length !== new Set(entries).size ||
      entries.some((key) => !["file", "expected_revision", "alt_text"].includes(key)) ||
      !(file instanceof File) || !file.size || typeof revision !== "string" ||
      !/^[0-9]{1,10}$/.test(revision) || !revisionSchema.safeParse(Number(revision)).success || !checkedAlt.success) {
    throw new InvalidRequest(422);
  }
  if (file.size > SOURCE_LIMIT) throw new InvalidRequest(413);
  const body = new FormData();
  body.set("file", file, "product-image");
  body.set("expected_revision", String(Number(revision)));
  if (checkedAlt.data) body.set("alt_text", checkedAlt.data);
  return body;
}

const jsonSchemas = { create: productInputSchema, update: replacementSchema, status: statusChangeSchema, order: imageOrderSchema };

export async function mutateProduct(request: Request, operation: Operation, productId?: string, imageId?: string) {
  if (request.headers.get("origin") !== productMutationOrigin()) return failure(403);
  if (request.method !== methods[operation]) return failure(422);
  const access = await loadProductAccess();
  if (access.kind !== "ready") return accessFailure(access);
  if ((operation !== "create" && !productIdSchema.safeParse(productId).success) ||
      ((operation === "replace" || operation === "remove") && !productIdSchema.safeParse(imageId).success)) return failure(404);

  const path = "/me/products" + (productId ? "/" + productId : "");
  let destination = path;
  const params = new URL(request.url).searchParams;
  const headers: Record<string, string> = { Authorization: "Bearer " + access.token };
  let body: BodyInit | undefined;
  const upload = operation === "upload" || operation === "replace";
  try {
    if (operation !== "remove" && params.size) throw new InvalidRequest(422);
    if (operation === "create" || upload) {
      const key = mutationKeySchema.safeParse(request.headers.get("idempotency-key"));
      if (!key.success) throw new InvalidRequest(422);
      headers["Idempotency-Key"] = key.data;
    }
    if (upload) {
      body = await multipart(request);
      destination += "/images" + (operation === "replace" ? "/" + imageId : "");
    } else if (operation === "remove") {
      requestMediaType(request);
      const revision = params.get("expected_revision");
      if (params.size !== 1 || !revision || !/^[0-9]{1,10}$/.test(revision) ||
          !revisionSchema.safeParse(Number(revision)).success || (await boundedBody(request, 0)).length) {
        throw new InvalidRequest(422);
      }
      destination += "/images/" + imageId + "?expected_revision=" + Number(revision);
    } else {
      const checked = jsonSchemas[operation].safeParse(await readProductJson(request));
      if (!checked.success) throw new InvalidRequest(422);
      body = JSON.stringify(checked.data);
      headers["Content-Type"] = "application/json";
      if (operation === "status") destination += "/status";
      if (operation === "order") destination += "/images";
    }
  } catch (error) {
    return failure(error instanceof InvalidRequest ? error.status : 422);
  }

  try {
    const response = await stagingFetch(localProductUrl(destination), {
      method: methods[operation], headers, body, cache: "no-store", redirect: "error",
      signal: AbortSignal.timeout(upload ? 45_000 : 12_000),
    });
    const allowed = errorsByStatus[response.status];
    if (allowed) {
      const parsed = mutationErrorSchema.safeParse((await response.json())?.error?.code);
      if (parsed.success && allowed.includes(parsed.data)) return failure(response.status, parsed.data);
      if (response.status !== 409) return failure(response.status);
    }
    if (response.status === 200 || (response.status === 201 && (operation === "create" || operation === "upload"))) {
      const data = await response.json();
      const parsed = operation === "create" || operation === "update" ? productDetailSchema.safeParse(data)
        : upload ? imageResponseSchema.safeParse(data) : productChangeSchema.safeParse(data);
      if (parsed.success) {
        const detail = "product" in parsed.data ? parsed.data.product : parsed.data;
        if ((!productId || detail.id === productId) &&
            (!("image_id" in parsed.data) || detail.images.some((image) => "image_id" in parsed.data && image.id === parsed.data.image_id))) {
          return reply(parsed.data, response.status);
        }
      }
    }
  } catch {
    // After forwarding, a failed response does not establish whether a write committed.
  }
  return failure(503, "SERVICE_UNAVAILABLE", true);
}

export async function readProductForRecovery(productId: string) {
  const access = await loadProductAccess();
  if (access.kind !== "ready") return accessFailure(access);
  const result = await loadProduct(access.token, productId);
  if (result.kind === "ready") return reply(result.data, 200);
  if (result.kind === "redirect") return accessFailure(result);
  return result.kind === "missing" ? failure(404) : failure(503);
}
