import type { ProductSummary } from "@/features/products/product-contract";

export type ConsultantProduct = Pick<ProductSummary, "id" | "name" | "category" | "revision">;
export type ProductContextResult =
  | { kind: "ready"; product: ConsultantProduct }
  | { kind: "none" | "missing" | "unavailable" | "session" };

export function consultationProduct(product: ProductSummary): ConsultantProduct | null {
  if (product.status === "archived") return null;
  const { id, name, category, revision } = product;
  return { id, name, category, revision };
}
