import { forwardStudio } from "@/features/products/studio/server/studio-api";

type Context = { params: Promise<{ productId: string }> };

export async function GET(request: Request, { params }: Context) {
  const { productId } = await params;
  return forwardStudio(request, "recover", productId);
}

export async function POST(request: Request, { params }: Context) {
  const { productId } = await params;
  return forwardStudio(request, "analyze", productId);
}
