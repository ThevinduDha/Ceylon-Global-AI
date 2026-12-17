import { forwardStudio } from "@/features/products/studio/server/studio-api";

type Context = { params: Promise<{ productId: string; analysisId: string }> };

export async function POST(request: Request, { params }: Context) {
  const { productId, analysisId } = await params;
  return forwardStudio(request, "confirm", productId, analysisId);
}
