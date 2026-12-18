import "server-only";
import { appOrigin, stagingFetch } from "@/lib/staging/runtime";

import { serverAuthFetch } from "@/lib/supabase/server";
import { loadProduct, loadProductAccess, localProductUrl, readPrivateProductApi } from "@/features/products/server/product-read";
import { productPageSchema, productQueryString, type ProductQuery } from "@/features/products/product-contract";
import {
  descriptionRequest, descriptionResponse, discoverySchema, portfolioRevisionSchema, portfolioSchema, previewSchema, publishSchema, updateSchema, type PortfolioChoice,
} from "../portfolio-contract";

export function loadPortfolio(token: string) {
  return readPrivateProductApi(token, "/me/portfolio", portfolioSchema);
}

export function loadPortfolioPreview(token: string) {
  return readPrivateProductApi(token, "/me/portfolio/preview", previewSchema);
}

export async function loadChoices(token: string, selected: string[], query: ProductQuery) {
  const params = new URLSearchParams(productQueryString({ ...query, status: "active" }));
  params.set("limit", "8");
  const page = await readPrivateProductApi(token, "/me/products?" + params, productPageSchema);
  if (page.kind !== "ready") return page;
  const candidates = page.data.items.map((item) => item.id);
  const ids = [...new Set([...selected, ...candidates])];
  const choices: Record<string, PortfolioChoice> = {};
  for (let i = 0; i < ids.length; i += 3) {
    const details = await Promise.all(ids.slice(i, i + 3).map((id) => loadProduct(token, id)));
    for (const result of details) {
      if (result.kind === "missing") continue;
      if (result.kind !== "ready") return result;
      const product = result.data;
      if (product.status === "active") {
        choices[product.id] = { id: product.id, name: product.name, category: product.category,
          images: product.images.map(({ id, alt_text }) => ({ id, alt_text })) };
      }
    }
  }
  return { kind: "ready" as const, choices, candidates: candidates.filter((id) => id in choices), next: page.data.next_cursor };
}

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const errors: Record<number, string[]> = {
  401: ["AUTH_REQUIRED"], 403: ["FORBIDDEN"], 404: ["RESOURCE_NOT_FOUND"],
  409: ["PROFILE_REQUIRED", "ONBOARDING_REQUIRED", "PORTFOLIO_VERSION_CONFLICT", "PREVIEW_STALE", "PORTFOLIO_NOT_READY"],
  413: ["PAYLOAD_TOO_LARGE"], 415: ["UNSUPPORTED_MEDIA_TYPE"], 422: ["VALIDATION_ERROR"],
};

function fail(status: number, code = errors[status]?.[0] ?? "SERVICE_UNAVAILABLE") {
  return Response.json({ error: { code } }, { status, headers });
}

async function readRequest(request: Request, limit: number) {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let body = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return body + decoder.decode();
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
  } finally { reader.releaseLock(); }
}

export async function portfolioHandler(request: Request, operation?: "publish" | "unpublish" | "description" | "discovery") {
  const method = request.method;
  if (operation && method !== "POST") return fail(405);
  if (method !== "GET" && request.headers.get("origin") !== appOrigin()) return fail(403);
  const access = await loadProductAccess();
  if (access.kind === "unavailable") return fail(503);
  if (access.kind === "redirect") {
    if (access.to === "/login") return fail(401);
    return fail(409, access.to === "/account" ? "PROFILE_REQUIRED" : "ONBOARDING_REQUIRED");
  }
  if (new URL(request.url).search) return fail(422);
  let body: string | undefined;
  if (method !== "GET") {
    const schema = operation === "description" ? descriptionRequest : operation === "publish" ? publishSchema
      : operation === "discovery" ? discoverySchema : operation === "unpublish" ? portfolioRevisionSchema
      : method === "PUT" ? updateSchema : null;
    const content = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    const encoding = request.headers.get("content-encoding");
    if ((encoding && encoding !== "identity") || (schema && content !== "application/json")) return fail(415);
    try {
      const raw = await readRequest(request, operation ? 1024 : schema ? 32 * 1024 : 0);
      if (raw === null) return fail(schema ? 413 : 422);
      if (schema) {
        const checked = schema.safeParse(JSON.parse(raw));
        if (!checked.success) return fail(422);
        body = JSON.stringify(checked.data);
      }
    } catch { return fail(422); }
  }

  try {
    const destination = localProductUrl("/me/portfolio" + (operation ? "/" + operation : ""));
    const options = {
      method, body, headers: { Authorization: "Bearer " + access.token, ...(body ? { "Content-Type": "application/json" } : {}) },
    };
    if (operation === "description") {
      const result = await stagingFetch(destination, { ...options, cache: "no-store", redirect: "error",
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(32_000)]) });
      if (result.status === 200) {
        const checked = descriptionResponse.safeParse(await result.json());
        if (checked.success && checked.data.language === JSON.parse(body ?? "{}").language) {
          return Response.json(checked.data, { headers });
        }
      }
      return fail(result.status >= 400 && result.status < 500 ? result.status : 503);
    }
    const result = await serverAuthFetch(destination, options);
    if (result.status === 200 || (!operation && method === "POST" && result.status === 201)) {
      const checked = portfolioSchema.safeParse(await result.json());
      if (checked.success) return Response.json(checked.data, { status: result.status, headers });
    }
    const allowed = errors[result.status];
    if (allowed) {
      const code = (await result.json())?.error?.code;
      if (allowed.includes(code)) return fail(result.status, code);
    }
  } catch {
    // A write whose response is lost must be reconciled using an authorized read.
  }
  return fail(503);
}
