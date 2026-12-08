import { mutateProduct } from "@/features/products/server/product-mutate";

type Context = { params: Promise<{ productId: string }> };

export async function POST(request: Request, { params }: Context) {
  return mutateProduct(request, "upload", (await params).productId);
}

export async function PUT(request: Request, { params }: Context) {
  return mutateProduct(request, "order", (await params).productId);
}
