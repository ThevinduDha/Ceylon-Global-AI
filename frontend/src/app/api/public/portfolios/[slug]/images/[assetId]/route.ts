import { showcaseImage } from "@/features/portfolio/server/showcase-api";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: RouteContext<"/api/public/portfolios/[slug]/images/[assetId]">) {
  const { slug, assetId } = await params;
  return showcaseImage(request, slug, assetId);
}
