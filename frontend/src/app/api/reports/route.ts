import { appOrigin } from "@/lib/staging/runtime";
import { accountSession, accountSnapshot } from "@/features/auth/server/account";
import { workspaceAccess } from "@/features/auth/server/actor";
import { loadProduct, loadProductImage } from "@/features/products/server/product-read";
import { InvalidRequest, readProductJson } from "@/features/products/server/product-mutate";
import { reportSchema } from "@/features/reports/contract";
import { generatePdf } from "@/features/reports/pdf";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

export const runtime = "nodejs";
export const maxDuration = 60;
let rendering = false;

export async function POST(request: Request) {
  const fail = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  if (request.headers.get("origin") !== appOrigin(request)) return fail(403);
  if (rendering) return fail(429);
  try {
    const session = await accountSession();
    if (session.status !== 200) return fail(session.status);
    const parsed = reportSchema.safeParse(await readProductJson(request, 256 * 1024));
    if (!parsed.success) return fail(422);
    const report = parsed.data;
    if (report.kind === "order-confirmation") return fail(422);
    let context: { business: string; product: string; image?: Uint8Array } | undefined;
    if (report.kind === "data-quality") {
      const status = await workspaceAccess(session.token, "operator");
      if (status !== 200) return fail(status);
    } else {
      const snapshot = await accountSnapshot(session.token, session.id);
      if (snapshot.status !== 200) return fail(snapshot.status);
      if (!snapshot.account.business || !report.productId) return fail(403);
      const product = await loadProduct(session.token, report.productId);
      if (product.kind !== "ready") return fail(product.kind === "missing" ? 404 : product.kind === "redirect" ? 403 : 503);
      if (product.data.revision !== report.productRevision ||
        (report.businessRevision !== undefined && snapshot.account.business.revision !== report.businessRevision)) return fail(409);
      const p = { en, si, ta }[report.locale].Products;
      const image = product.data.primary_image;
      const photo = image ? await loadProductImage(session.token, report.productId, image.id) : undefined;
      context = { business: snapshot.account.business.name,
        product: [product.data.name, p.categories[product.data.category], p.crafts[product.data.craft_type],
          product.data.materials.map(material => p.materials[material]).join(", ")].filter(Boolean).join(" · "),
        image: photo?.status === 200 ? photo.bytes : undefined };
    }
    if (rendering) return fail(429);
    rendering = true;
    try {
      const { bytes, filename } = await generatePdf(report, context);
      return new Response(new Uint8Array(bytes), { headers: {
        "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      } });
    } finally {
      rendering = false;
    }
  } catch (error) {
    return fail(error instanceof InvalidRequest ? error.status : error instanceof SyntaxError ? 422 : 503);
  }
}
