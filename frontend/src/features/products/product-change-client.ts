import { productDetailSchema, type ProductDetail } from "./product-contract";
import { mutationErrorSchema, productFormSchema, productFormValues, type MutationError, type ProductInput } from "./product-edit-contract";

export type ProductAttempt = { path: string; method: "POST" | "PUT" | "DELETE"; body?: object | FormData; key?: string };
export type ChangeResult = { ok: true; product: ProductDetail; unpublished?: boolean } | { ok: false; code: MutationError; uncertain: boolean };

export async function productRequest(request: ProductAttempt | { path: string; method: "GET" }, lifetime?: AbortSignal): Promise<ChangeResult> {
  const attempt = "body" in request ? request.body : undefined;
  const form = attempt instanceof FormData;
  const headers = new Headers();
  if (attempt && !form) headers.set("Content-Type", "application/json");
  if ("key" in request && request.key) headers.set("Idempotency-Key", request.key);
  const deadline = AbortSignal.timeout(60_000);
  try {
    const response = await fetch(request.path, {
      method: request.method, headers, body: form ? attempt : attempt && JSON.stringify(attempt),
      cache: "no-store", redirect: "error", signal: lifetime ? AbortSignal.any([deadline, lifetime]) : deadline,
    });
    const data = await response.json();
    if (response.ok) {
      const parsed = productDetailSchema.safeParse(data?.product ?? data);
      if (parsed.success) return { ok: true, product: parsed.data, ...(data?.portfolio_unpublished === true ? { unpublished: true } : {}) };
    } else {
      const code = mutationErrorSchema.safeParse(data?.error?.code);
      if (code.success) return { ok: false, code: code.data, uncertain: data.uncertain === true };
    }
  } catch {
    // An interrupted write can still have committed.
  }
  return { ok: false, code: "SERVICE_UNAVAILABLE", uncertain: request.method !== "GET" };
}

export function readLatest(id: string, lifetime?: AbortSignal) {
  return productRequest({ path: "/api/products/" + id, method: "GET" }, lifetime);
}

export function matchesInput(detail: ProductDetail, input: ProductInput) {
  const normalized = productFormSchema.safeParse(productFormValues(detail));
  return normalized.success && JSON.stringify(normalized.data) === JSON.stringify(input);
}

export function admissionRedirect(code: MutationError) {
  switch (code) {
    case "AUTH_REQUIRED": return "/login";
    case "PROFILE_REQUIRED": return "/account";
    case "ONBOARDING_REQUIRED": return "/onboarding";
    default: return undefined;
  }
}
