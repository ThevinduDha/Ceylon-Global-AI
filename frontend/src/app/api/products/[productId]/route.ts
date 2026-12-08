import { mutateProduct, readProductForRecovery } from "@/features/products/server/product-mutate";

type Context = { params: Promise<{ productId: string }> };

export async function PUT(request: Request, { params }: Context) {
  return mutateProduct(request, "update", (await params).productId);
}

export async function GET(_request: Request, { params }: Context) {
  return readProductForRecovery((await params).productId);
}
