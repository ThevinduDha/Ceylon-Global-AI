
import { forwardMarket } from "@/features/market-intelligence/server/market-api";

type Context = { params: Promise<{ productId: string; operation: string }> };

async function handle(request: Request, { params }: Context) {
  const { productId, operation } = await params;
  return forwardMarket(request, productId, operation);
}

export { handle as GET, handle as POST };
