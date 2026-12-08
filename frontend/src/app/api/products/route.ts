import { mutateProduct } from "@/features/products/server/product-mutate";

export function POST(request: Request) {
  return mutateProduct(request, "create");
}
