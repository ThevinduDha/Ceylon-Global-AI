import { z } from "zod";
import { accountSession } from "@/features/auth/server/account";
import { marketplaceData } from "@/features/marketplace/server";
import { ordersSchema, money } from "@/features/marketplace/contract";
import { generatePdf } from "@/features/reports/pdf";
import { loadReportMessages } from "@/features/reports/localization";

export const runtime = "nodejs";
export const maxDuration = 60;
let rendering = false;
export async function GET(request: Request) {
  const fail = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  const query = new URL(request.url).searchParams;
  const reference = z.uuid().safeParse(query.get("reference"));
  const locale = z.enum(["en","si","ta"]).safeParse(query.get("locale"));
  if (!reference.success || !locale.success) return fail(422);
  const session = await accountSession();
  if (session.status !== 200) return fail(session.status);
  const data = await marketplaceData("/me/buyer/marketplace/orders", session.token, ordersSchema);
  const order = data?.orders.find(order => order.reference === reference.data);
  if (!order) return fail(404);
  if (rendering) return fail(429);
  rendering = true;
  try {
    const t = (await loadReportMessages(locale.data)).Marketplace;
    const { bytes, filename } = await generatePdf({
      kind: "order-confirmation", locale: locale.data, title: t.confirmation, subtitle: order.payment_mode === "simulation" ? t.simulationNotice : t.sandboxDisclaimer,
      metrics: [{ label: t.total, value: money(order.total, order.currency) },
        { label: t.paymentStatus, value: t[order.payment_status] }],
      sections: [{ title: t.details, headers: [t.field, t.value], rows: [
        [t.orderReference, order.reference], [t.quantity, String(order.quantity) + (order.snapshot.selling_unit ? " " + t.sellingUnits[order.snapshot.selling_unit] : "")],
        [t.unitPrice, money(order.unit_price, order.currency)], [t.total, money(order.total, order.currency)],
        [t.orderStatus, t[order.order_status]], [t.paymentStatus, t[order.payment_status]],
      ] }], notes: [order.payment_mode === "simulation" ? t.simulationNotice : t.sandboxDisclaimer, t.reportDisclaimer],
    }, { business: order.snapshot.business_name, product: order.snapshot.name });
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="' + filename + '"', "Cache-Control": "private, no-store" } });
  } catch { return fail(503); }
  finally { rendering = false; }
}
