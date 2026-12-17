import { forwardStudio } from "@/features/products/studio/server/studio-api";

type Context = { params: Promise<{ productId: string; analysisId: string }> };

export async function PUT(request: Request, { params }: Context) {
  const { productId, analysisId } = await params;
  return forwardStudio(request, "review", productId, analysisId);
}
