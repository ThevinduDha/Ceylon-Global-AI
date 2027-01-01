"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { downloadFile } from "@/features/reports/contract";
import { Button } from "@/components/ui/button";
import type { ProductDetail } from "@/features/products/product-contract";
import { checkoutSchema, money, quantityTotal, type Offer, type Order, type OwnOffer } from "./contract";
import { SimulationPayment } from "./simulation-payment";

export function OfferApproval({ product, initial }: { product: ProductDetail; initial: OwnOffer | null }) {
  const t = useTranslations("Marketplace");
  const [confirmed, setConfirmed] = useState(false);
  const [remaining, setRemaining] = useState(initial?.available_quantity?.toString() ?? "");
  const [approved, setApproved] = useState(initial?.approved ?? false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = product.status === "active" && Number(product.selling_price) > 0 && product.currency &&
    (product.availability === "in_stock" || product.availability === "made_to_order");
  async function save(enabled: boolean) {
    setBusy(true); setStatus("");
    try {
      const response = await fetch("/api/marketplace?action=offer&id=" + product.id, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: product.revision, enabled,
          available_quantity: enabled && product.availability === "in_stock" ? Number(remaining) : null }),
      });
      setStatus(response.ok ? enabled ? "approved" : "disabled" : "approvalError");
      if (response.ok) setApproved(enabled);
      setConfirmed(false);
    } catch { setStatus("error"); }
    finally { setBusy(false); }
  }
  return <section className="workspace-panel mt-5 space-y-4 p-5">
    <h2 className="type-section">{t("approval")}</h2>
    <p className="text-sm text-muted-foreground">{t("approvalHelp")}</p>
    {initial && <p className="text-sm font-medium">{t(approved ? "approved" : "disabled")}</p>}
    {ready && <>
      <p className="text-xl font-semibold">{money(product.selling_price!, product.currency!)}</p>
      {product.availability === "in_stock" && <label className="grid max-w-xs gap-2 text-sm">{t("availableQuantity")}
        <input type="number" min={product.minimum_order_quantity ?? 1} max={100000} value={remaining}
          onChange={e => setRemaining(e.target.value)} className="min-h-11 rounded-md border bg-field px-3" />
      </label>}
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} className="mt-1 size-4 accent-primary" />{t("approveFields")}</label>
    </>}
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy || !ready || !confirmed || (product.availability === "in_stock" && (!Number.isInteger(Number(remaining)) || Number(remaining) < (product.minimum_order_quantity ?? 1) || Number(remaining) > 100000))}
        onClick={() => void save(true)}>{t("enable")}</Button>
      <Button disabled={busy} variant="outline" onClick={() => void save(false)}>{t("disable")}</Button>
    </div>
    {status && <p role="status" className="text-sm">{t(status)}</p>}
  </section>;
}

const subscribe = () => () => {};

export function Checkout({ offer }: { offer: Offer }) {
  const t = useTranslations("Marketplace");
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const [quantity, setQuantity] = useState(String(offer.minimum_quantity));
  const [result, setResult] = useState<ReturnType<typeof checkoutSchema.parse> | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const requestKey = useRef<{ quantity: string; key: string } | null>(null);
  const valid = Number.isInteger(Number(quantity)) && Number(quantity) >= offer.minimum_quantity && Number(quantity) <= 100000;
  async function confirm() {
    if (!valid || sending.current || !hydrated) return;
    sending.current = true;
    setBusy(true); setError(false);
    const storageKey = "cgai-sandbox-order:" + offer.asset_id + ":" + offer.revision + ":" + quantity;
    try {
      if (requestKey.current?.quantity !== quantity) {
        const key = sessionStorage.getItem(storageKey) ?? crypto.randomUUID();
        sessionStorage.setItem(storageKey, key);
        requestKey.current = { quantity, key };
      }
      const response = await fetch("/api/marketplace?action=buy", { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({
          asset_id: offer.asset_id, revision: offer.revision, price: offer.price, currency: offer.currency,
          quantity: Number(quantity), request_key: requestKey.current.key,
        }) });
      if (!response.ok) throw new Error();
      setResult(checkoutSchema.parse(await response.json()));
      sessionStorage.removeItem(storageKey);
    } catch { setError(true); }
    finally { sending.current = false; setBusy(false); }
  }
  return <section className="workspace-panel space-y-4 p-5 sm:p-7">
    <h2 className="type-section">{t("checkout")}</h2>
    <p className="rounded-md border border-accent/60 bg-accent/10 p-3 text-sm">{t("sandboxDisclaimer")}</p>
    {result ? <>
      <p className="font-semibold" role="status">{t("orderCreated")}</p>
      <p className="break-all text-sm">{result.order.reference}</p>
      <p>{t("paymentStatus")} · {t(result.order.payment_status)}</p>
      <p className="text-2xl font-semibold">{money(result.order.total, result.order.currency)}</p>
      {result.order.payment_mode === "simulation" ? <SimulationPayment order={result.order} onComplete={order => setResult({ ...result, order })} /> : result.checkout ? <form action={result.checkout.url} method="post">
        {Object.entries(result.checkout.fields).map(([key,value]) => <input key={key} type="hidden" name={key} value={value} />)}
        <Button type="submit">{t("paySandbox")}</Button>
      </form> : result.order.payment_status === "pending" && !result.order.provider_reference && <p className="text-sm text-muted-foreground">{t("providerDisabled")}</p>}
      <a className="text-primary underline" href="/buyer/dashboard?view=orders">{t("myOrders")}</a>
    </> : <>
      <label className="grid max-w-xs gap-2 text-sm">{t("quantity")}
        <input type="number" min={offer.minimum_quantity} max={100000} value={quantity} onChange={e => setQuantity(e.target.value)}
          className="min-h-11 rounded-md border bg-field px-3" disabled={!hydrated || busy} />
      </label>
      <dl className="space-y-2 border-y py-4">
        <div className="flex justify-between gap-3"><dt>{t("unitPrice")}{offer.selling_unit ? " / " + t("sellingUnits." + offer.selling_unit) : ""}</dt><dd>{money(offer.price, offer.currency)}</dd></div>
        <div className="flex justify-between gap-3"><dt>{t("subtotal")}</dt><dd>{valid ? money(quantityTotal(offer.price, Number(quantity)), offer.currency) : "—"}</dd></div>
        <div className="flex justify-between gap-3 text-lg font-semibold"><dt>{t("total")}</dt><dd>{valid ? money(quantityTotal(offer.price, Number(quantity)), offer.currency) : "—"}</dd></div>
      </dl>
      {error && <p role="alert" className="text-destructive">{t("purchaseError")}</p>}
      <Button loading={busy} disabled={!hydrated || !valid || busy} onClick={() => void confirm()}>{t("confirm")}</Button>
    </>}
  </section>;
}

export function FulfilOrder({ order }: { order: Order }) {
  const t = useTranslations("Marketplace");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (order.payment_status !== "verified" || !["placed", "processing"].includes(order.order_status)) return null;
  const next = order.order_status === "placed" ? "processing" : "fulfilled";
  async function update() {
    setBusy(true);
    try {
      const result = await fetch("/api/marketplace?action=fulfil&id=" + order.reference, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: next }),
      });
      if (!result.ok) throw new Error();
      location.reload();
    } catch { setError(true); setBusy(false); }
  }
  return <div><Button variant="outline" disabled={busy} onClick={() => void update()}>{t(next === "processing" ? "start" : "fulfil")}</Button>
    {error && <p role="alert">{t("error")}</p>}</div>;
}

export function OrderReportDownloads({ reference }: { reference: string }) {
  const t = useTranslations("Marketplace");
  const status = useTranslations("Enhancements");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function download(locale: string) {
    setBusy(true); setError(false);
    try {
      const response = await fetch("/api/marketplace/report?reference=" + reference + "&locale=" + locale);
      if (!response.ok || response.headers.get("Content-Type") !== "application/pdf") throw new Error();
      const filename = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1];
      downloadFile(await response.blob(), filename ?? "order-confirmation-" + locale + ".pdf");
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2" aria-label={t("download")}>
      {([["en","English"],["si","සිංහල"],["ta","தமிழ்"]] as const).map(([locale,language]) =>
        <Button key={locale} variant="outline" disabled={busy} onClick={() => void download(locale)}>{t("download")} · <span lang={locale}>{language}</span></Button>)}
    </div>
    {busy && <p role="status" className="text-sm">{status("generatingReport")}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{status("downloadError")}</p>}
  </div>;
}
