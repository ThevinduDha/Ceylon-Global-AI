import "server-only";

import type { z } from "zod";

import { accountDestination } from "@/features/auth/account-destination";
import { accountSession, accountSnapshot } from "@/features/auth/server/account";
import { serverAuthFetch } from "@/lib/supabase/server";
import {
  productDetailSchema, productIdSchema, productPageSchema, productQueryString, type ProductQuery,
} from "../product-contract";

type Destination = "/login" | "/account" | "/onboarding";
type ProductAccess =
  | { kind: "ready"; token: string; name: string }
  | { kind: "redirect"; to: Destination }
  | { kind: "unavailable" };

export async function loadProductAccess(): Promise<ProductAccess> {
  const session = await accountSession();
  if (session.status !== 200) return session.status === 503
    ? { kind: "unavailable" } : { kind: "redirect", to: "/login" };
  const snapshot = await accountSnapshot(session.token, session.id);
  if (snapshot.status !== 200) return snapshot.status === 503
    ? { kind: "unavailable" } : { kind: "redirect", to: "/login" };
  const to = accountDestination(snapshot.account);
  if (to !== "/dashboard") return { kind: "redirect", to };
  if (!snapshot.account.profile || !snapshot.account.business) return { kind: "unavailable" };
  return { kind: "ready", token: session.token, name: snapshot.account.profile.full_name };
}

type ReadResult<T> =
  | { kind: "ready"; data: T }
  | { kind: "redirect"; to: Destination }
  | { kind: "missing" | "invalid" | "unavailable" };

export function localProductUrl(path: string) {
  const origin = process.env.CEYLON_API_ORIGIN ?? "http://127.0.0.1:8000";
  if (origin !== "http://127.0.0.1:8000" || process.env.NODE_ENV !== "development" ||
      process.env.NEXT_PUBLIC_CEYLON_LOCAL_AUTH !== "1") {
    throw new Error("Local product API is unavailable.");
  }
  return origin + path;
}

function readRequest(token: string, path: string) {
  return serverAuthFetch(localProductUrl(path), { headers: { Authorization: "Bearer " + token } });
}

export async function readPrivateProductApi<T>(token: string, path: string, schema: z.ZodType<T>): Promise<ReadResult<T>> {
  try {
    const response = await readRequest(token, path);
    if (response.status === 401 || response.status === 403) return { kind: "redirect", to: "/login" };
    if (response.status === 404) return { kind: "missing" };
    if (response.status === 422) return { kind: "invalid" };
    if (response.status === 409) {
      const code = (await response.json())?.error?.code;
      if (code === "PROFILE_REQUIRED") return { kind: "redirect", to: "/account" };
      if (code === "ONBOARDING_REQUIRED") return { kind: "redirect", to: "/onboarding" };
    }
    if (response.status === 200) {
      const parsed = schema.safeParse(await response.json());
      if (parsed.success) return { kind: "ready", data: parsed.data };
    }
  } catch {
    // A transport or contract failure leaves protected information unavailable.
  }
  return { kind: "unavailable" };
}

export function loadProducts(token: string, query: ProductQuery) {
  return readPrivateProductApi(token, "/me/products" + productQueryString(query), productPageSchema);
}

export async function loadProduct(token: string, id: string) {
  if (!productIdSchema.safeParse(id).success) return { kind: "missing" } as const;
  const result = await readPrivateProductApi(token, "/me/products/" + id, productDetailSchema);
  return result.kind === "ready" && result.data.id !== id ? { kind: "unavailable" } as const : result;
}

const imageLimit = 2 * 1024 * 1024;

export async function verifiedWebp(response: Response) {
  const length = Number(response.headers.get("content-length"));
  if (response.headers.get("content-type") !== "image/webp" ||
      !Number.isInteger(length) || length < 20 || length > imageLimit || !response.body) return null;
  const reader = response.body.getReader();
  const bytes = new Uint8Array(length);
  let offset = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.length > length - offset) return null;
      bytes.set(value, offset);
      offset += value.length;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  const view = new DataView(bytes.buffer);
  return offset === length && view.getUint32(0) === 0x52494646 &&
    view.getUint32(8) === 0x57454250 && view.getUint32(4, true) === length - 8 ? bytes : null;
}

export async function loadProductImage(token: string, productId: string, imageId: string) {
  if (!productIdSchema.safeParse(productId).success || !productIdSchema.safeParse(imageId).success) {
    return { status: 404 } as const;
  }
  try {
    const response = await readRequest(token, "/me/products/" + productId + "/images/" + imageId);
    if (response.status === 401 || response.status === 403 || response.status === 404) {
      return { status: response.status } as const;
    }
    if (response.status === 409) return { status: 404 } as const;
    if (response.status === 200) {
      const bytes = await verifiedWebp(response);
      if (bytes) return { status: 200, bytes } as const;
    }
  } catch {
    // Provider responses, private keys and paths stay outside the browser boundary.
  }
  return { status: 503 } as const;
}
