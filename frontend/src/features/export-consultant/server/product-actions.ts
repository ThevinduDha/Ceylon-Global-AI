"use server";

import { z } from "zod";

import { normalizeProductQuery, productIdSchema } from "@/features/products/product-contract";
import { loadProductAccess, loadProducts } from "@/features/products/server/product-read";

import { consultationProduct, type ConsultantProduct, type ProductContextResult } from "../product-context";
import { readConsultationProduct } from "./products";

const productSearch = z.strictObject({ q: z.string().max(200), cursor: z.string().max(1024).regex(/^[\w-]+$/).optional() });
type SearchResult = { kind: "ready"; items: ConsultantProduct[]; nextCursor: string | null } |
  { kind: "unavailable" | "session" };

export async function searchConsultantProducts(input: unknown): Promise<SearchResult> {
  const parsed = productSearch.safeParse(input);
  if (!parsed.success) return { kind: "unavailable" };
  const access = await loadProductAccess();
  if (access.kind === "redirect") return { kind: "session" };
  if (access.kind !== "ready") return { kind: "unavailable" };
  const result = await loadProducts(access.token, normalizeProductQuery(parsed.data));
  if (result.kind === "redirect") return { kind: "session" };
  if (result.kind !== "ready") return { kind: "unavailable" };
  return { kind: "ready", items: result.data.items.flatMap((item) => consultationProduct(item) ?? []), nextCursor: result.data.next_cursor };
}

export async function refreshConsultantProduct(id: unknown): Promise<ProductContextResult> {
  const parsed = productIdSchema.safeParse(id);
  if (!parsed.success) return { kind: "missing" };
  const access = await loadProductAccess();
  if (access.kind === "redirect") return { kind: "session" };
  if (access.kind !== "ready") return { kind: "unavailable" };
  return readConsultationProduct(access.token, parsed.data);
}
