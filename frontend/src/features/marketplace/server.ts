import "server-only";
import { z } from "zod";
import { localProductUrl } from "@/features/products/server/product-read";
import { serverAuthFetch } from "@/lib/supabase/server";
import { offerSchema } from "./contract";

export async function marketplaceApi(path: string, token?: string, method = "GET", body?: string) {
  return serverAuthFetch(localProductUrl(path), {
    method, headers: { ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}) }, body,
  });
}

export async function loadOffer(asset: string) {
  if (!z.uuid().safeParse(asset).success) return null;
  try {
    const response = await marketplaceApi("/marketplace/offers/" + asset);
    return response.ok ? z.object({ offer: offerSchema.nullable() }).parse(await response.json()).offer : null;
  } catch { return null; }
}

export async function marketplaceData<T>(path: string, token: string, schema: z.ZodType<T>) {
  try {
    const response = await marketplaceApi(path, token);
    return response.ok ? schema.parse(await response.json()) : null;
  } catch { return null; }
}
