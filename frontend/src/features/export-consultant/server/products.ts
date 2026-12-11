import "server-only";

import { loadProduct } from "@/features/products/server/product-read";

import { consultationProduct, type ProductContextResult } from "../product-context";

export async function readConsultationProduct(token: string, productId: string): Promise<ProductContextResult> {
  const result = await loadProduct(token, productId);
  if (result.kind === "redirect") return { kind: "session" };
  if (result.kind === "missing" || result.kind === "invalid") return { kind: "missing" };
  if (result.kind !== "ready") return { kind: "unavailable" };
  const product = consultationProduct(result.data);
  return product ? { kind: "ready", product } : { kind: "missing" };
}
