import { mutateProduct } from "@/features/products/server/product-mutate";

export async function PUT(request: Request, { params }: { params: Promise<{ productId: string }> }) {
  return mutateProduct(request, "status", (await params).productId);
}
