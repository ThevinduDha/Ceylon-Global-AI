import { proxyReadiness } from "@/features/export-readiness/server/proxy";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ productId: string; operation: string }> };

async function handle(request: Request, { params }: Context) {
  const { productId, operation } = await params;
  return proxyReadiness(request, productId, operation);
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE, handle as OPTIONS, handle as HEAD };
