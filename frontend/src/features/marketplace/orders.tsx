import { getLocale, getTranslations } from "next-intl/server";
import { ProductPhoto } from "@/features/products/product-media";
import { showcaseImageHref } from "@/features/portfolio/portfolio-contract";
import { FulfilOrder, OrderReportDownloads } from "./actions";
import { money, type Order, monitorSchema } from "./contract";
import type { z } from "zod";
import { SimulationPayment } from "./simulation-payment";

export async function Orders({ orders, artisan = false, readOnly = false, simulationEnabled = false }: { orders: Order[]; artisan?: boolean; readOnly?: boolean; simulationEnabled?: boolean }) {
  const t = await getTranslations("Marketplace");
  const locale = await getLocale();
  return <section className="space-y-4">
    <p className="text-sm text-muted-foreground">{t("sandboxDisclaimer")}</p>
    {!orders.length && <div className="workspace-panel p-6">{t("emptyOrders")}</div>}
    {orders.map((order, index) => <article className="workspace-panel grid gap-4 overflow-hidden p-4 sm:grid-cols-[9rem_1fr] sm:p-5" key={order.reference}>
      <ProductPhoto src={showcaseImageHref(order.snapshot.slug, order.snapshot.image.asset_id)} alt={order.snapshot.name}
        unavailable={t("photoUnavailable")} eager={index === 0} fit="contain" className="aspect-square rounded-md" sizes="144px" />
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap justify-between gap-2"><h2 className="type-section">{order.snapshot.name}</h2>
          <span className="text-lg font-semibold">{money(order.total, order.currency)}</span></div>
        <p className="text-sm text-muted-foreground">{order.snapshot.business_name} · {new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(order.created_at))}</p>
        <p className="break-all text-xs text-muted-foreground">{order.reference}</p>
        {order.payment_mode === "simulation" && <p className="text-sm font-semibold">{t("simulationNotice")}</p>}
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="rounded-md border px-3 py-1">{t("quantity")} · {order.quantity}{order.snapshot.selling_unit ? " " + t("sellingUnits." + order.snapshot.selling_unit) : ""}</span>
          <span className="rounded-md border px-3 py-1">{t("paymentStatus")} · {t(order.payment_status)}</span>
          <span className="rounded-md border px-3 py-1">{t("orderStatus")} · {t(order.order_status)}</span>
        </div>
        <details className="rounded-md border p-3"><summary className="cursor-pointer font-medium">{t("details")}</summary>
          <div className="space-y-2 pt-3"><p>{order.snapshot.description}</p><p>{t("unitPrice")} · {money(order.unit_price, order.currency)}</p>
            {order.provider_reference && <p className="break-all text-sm">{t("providerReference")} · {order.provider_reference}</p>}
            {!artisan && <OrderReportDownloads reference={order.reference} />}
          </div>
        </details>
        {artisan && !readOnly && <FulfilOrder order={order} />}
        {!artisan && <SimulationPayment order={order} enabled={simulationEnabled} />}
      </div>
    </article>)}
  </section>;
}

export async function MarketplaceMonitor({ data }: { data: z.infer<typeof monitorSchema> }) {
  const t = await getTranslations("Marketplace");
  return <section className="workspace-panel space-y-4 p-5">
    <h2 className="type-section">{t("monitor")}</h2>
    <p className="text-sm text-muted-foreground">{t(data.simulation_enabled ? "simulationNotice" : data.provider_enabled ? "providerEnabled" : "providerDisabled")}</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {["totalOrders", "pending", "verified", "failed", "cancelled", "chargeback"].map(key =>
        <div className="rounded-md border p-3" key={key}><p className="text-sm text-muted-foreground">{t(key)}</p>
          <p className="text-2xl font-semibold">{key === "totalOrders" ? Object.values(data.counts).reduce((a,b) => a+b,0) : data.counts[key] ?? 0}</p></div>)}
    </div>
    <h3 className="font-semibold">{t("sandboxTotals")}</h3>
    {Object.entries(data.totals).map(([currency,total]) => <p key={currency}>{money(total,currency)}</p>)}
    {!Object.keys(data.totals).length && <p>—</p>}
    <h3 className="font-semibold">{t("recent")}</h3>
    <Orders orders={data.recent} artisan readOnly />
  </section>;
}
