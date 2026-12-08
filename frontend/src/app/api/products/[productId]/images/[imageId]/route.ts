import { productIdSchema } from "@/features/products/product-contract";
import { mutateProduct } from "@/features/products/server/product-mutate";
import { loadProductAccess, loadProductImage } from "@/features/products/server/product-read";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};

type Context = { params: Promise<{ productId: string; imageId: string }> };

export async function PUT(request: Request, { params }: Context) {
  const { productId, imageId } = await params;
  return mutateProduct(request, "replace", productId, imageId);
}

export async function DELETE(request: Request, { params }: Context) {
  const { productId, imageId } = await params;
  return mutateProduct(request, "remove", productId, imageId);
}

export async function GET(_request: Request, context: { params: Promise<{ productId: string; imageId: string }> }) {
  const access = await loadProductAccess();
  if (access.kind === "unavailable") return new Response(null, { status: 503, headers });
  if (access.kind === "redirect") {
    return new Response(null, { status: access.to === "/login" ? 401 : 404, headers });
  }
  const { productId, imageId } = await context.params;
  if (!productIdSchema.safeParse(productId).success || !productIdSchema.safeParse(imageId).success) {
    return new Response(null, { status: 404, headers });
  }
  const image = await loadProductImage(access.token, productId, imageId);
  if (image.status !== 200) return new Response(null, { status: image.status, headers });
  return new Response(image.bytes, { headers: { ...headers, "Content-Type": "image/webp", "Content-Length": String(image.bytes.length) } });
}
