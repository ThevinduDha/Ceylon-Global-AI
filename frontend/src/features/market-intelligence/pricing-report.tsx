"use client";

import { createTranslator, useTranslations } from "next-intl";
import { ReportButton } from "@/features/reports/report-button";
import type { Report } from "@/features/reports/contract";
import { reportDate, reportLabels, type ReportMessages } from "@/features/reports/localization";
import type { Locale } from "@/i18n/locales";
import type { ProductDetail } from "@/features/products/product-contract";
import { components, quartiles, type Costs, type Output } from "./contract";
import { formatMoney } from "./presentation";

// Derive the profit from the returned target price, cost total and fee.
// The pricing engine remains the source of the target price and rounding policy.
export function targetProfit(price: string | null, total: string | null, fee: string | null) {
  if (price === null || total === null || fee === null) return null;
  const digits = Math.max(price.split(".")[1]?.length ?? 0, total.split(".")[1]?.length ?? 0, fee.split(".")[1]?.length ?? 0, 2);
  const scale = BigInt(10) ** BigInt(digits);
  function units(value: string) {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole + fraction.padEnd(digits, "0"));
  }
  const profit = units(price) * (scale - units(fee)) - units(total) * scale;
  const absolute = (profit < BigInt(0) ? -profit : profit).toString().padStart(2 * digits + 1, "0");
  const fraction = absolute.slice(-2 * digits).replace(/0+$/, "").padEnd(2, "0");
  return (profit < BigInt(0) ? "-" : "") + absolute.slice(0, -2 * digits) + "." + fraction;
}

type PricingReportData = { product: ProductDetail; data: Output<"pricing">; costs: Costs; comparison?: Output<"pricing"> };

export function buildPricingReport({ product, data, costs, comparison }: PricingReportData, locale: Locale, messages: ReportMessages): Omit<Report, "locale"> {
  const t = createTranslator({ locale, messages, namespace: "MarketIntelligence" });
  const r = reportLabels(locale, messages);
  const p = createTranslator({ locale, messages, namespace: "Products" });
  const code = (value: string) => Object.hasOwn(messages.MarketIntelligence.codes, value)
    ? t(`codes.${value as keyof ReportMessages["MarketIntelligence"]["codes"]}`) : t("unknownDetail");
  const formatDate = (value: string | null) => value ? reportDate(value, messages) : r("unknown");
  const cost = data.cost_guidance;
  const marketEvidence = comparison ?? data;
  const summary = marketEvidence.asking_price_summary;
  const money = (value: string | null) => formatMoney(value, cost.currency, locale);
  const headers = [r("item"), r("value")];
  const profit = targetProfit(cost.target_price, cost.cost_total, cost.percentage_fee_rate);
  const rate = (value: string | null) => value === null ? r("unknown") : new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 8 }).format(Number(value));
  const sections: Report["sections"] = [
    { title: r("overview"), headers, widths: [40, 60], rows: [
      [product.name, p(`categories.${product.category}`) + " · " + p(`crafts.${product.craft_type}`)],
      [r("details"), product.materials.map(material => p(`materials.${material}`)).join(", ") || r("unknown")],
      [t("scopeLabel"), t(`markets.${data.target_market}`)],
      [t("costCurrency"), cost.currency ?? r("unknown")],
      [r("currentPrice"), formatMoney(product.selling_price, product.currency, locale)],
      [t("fee"), rate(cost.percentage_fee_rate)],
      [t("target"), cost.target_kind ? code(cost.target_kind) + " · " + rate(cost.target_rate) : r("unknown")],
      [r("profit"), profit === null ? r("unavailable") : money(profit)],
    ] },
    { title: t("costBreakdown"), headers, widths: [54, 46], rows: components.map(name => {
      const item = costs[name];
      return [code(name), item?.state === "known" ? formatMoney(item.amount, costs.currency, locale) : code(item?.state ?? "unknown")];
    }), bars: cost.cost_total && Number(cost.cost_total) > 0 ? components.flatMap(name => {
      const item = costs[name];
      return item?.state === "known" ? [{ label: code(name), value: Math.min(100, 100 * Number(item.amount) / Number(cost.cost_total)) }] : [];
    }) : [] },
    { title: t("askingTitle"), headers, widths: [40, 60], statusColumn: 1, rows: [
      [t("modeLabel"), t(`modes.${summary.evidence_mode}`)],
      [r("status"), code(summary.status)],
      [t("sampleCount"), String(summary.sample_count)],
      [t("rightsChecked"), formatDate(marketEvidence.coverage.rights_checked_at)],
      [t("asOf"), formatDate(marketEvidence.coverage.observations_as_of)],
      [t("observationWindow"), formatDate(summary.first_observed_at) + " – " + formatDate(summary.last_observed_at)],
      ...summary.status === "ok" && summary.complete ? quartiles.map(key => [t(`statistics.${key}`), formatMoney(summary[key], summary.currency, locale)]) : [],
      [t("positioning"), code(marketEvidence.positioning.position ?? marketEvidence.positioning.status)],
      [t("costComparison"), code(data.positioning.cost_floor_vs_q3 ?? data.positioning.cost_floor_comparison_reason ?? data.positioning.status)],
      ...summary.sources.map(source => [source.source_code, source.attribution + " · " + source.permission_revision]),
    ], statusTones: [
      summary.evidence_mode === "synthetic_demo" ? "info" : null,
      summary.status === "ok" ? "success" : "warning",
      ...Array.from({ length: 6 + (summary.status === "ok" && summary.complete ? quartiles.length : 0) + summary.sources.length }, () => null),
    ] },
    { title: r("findings"), headers, widths: [32, 68], numberedRows: cost.target_price === null ? 1 : 2, rows: [
      [r("findings"), cost.break_even_price === null ? r("confirmCosts") : r("breakEvenAction", { value: money(cost.break_even_price) })],
      ...cost.target_price === null ? [] : [[r("findings"), r("targetAction", { value: money(cost.target_price) })]],
      ...cost.missing_components.map(name => [t("missingCosts"), code(name)]),
      ...[...cost.reasons.map(reason => reason.code), ...cost.assumptions, cost.rounding_policy, ...summary.reasons.map(reason => reason.code), ...marketEvidence.limitations].map(reason => [t("assumptions"), code(reason)]),
      [t("target"), t("targetHelp")],
    ] },
  ];
  return { kind: "pricing", title: r("pricing"), subtitle: product.name, productId: data.product_id, productRevision: data.product_revision,
    fictionalEvidence: summary.evidence_mode === "synthetic_demo",
    metrics: [
      { label: t("costTotal"), value: money(cost.cost_total), tone: cost.cost_total === null ? "warning" : undefined },
      { label: t("breakEven"), value: money(cost.break_even_price), tone: cost.break_even_price === null ? "warning" : undefined },
      { label: t("targetPrice"), value: money(cost.target_price), tone: cost.target_price === null ? "neutral" : undefined },
    ], sections, notes: [r("pricingLimit"), profit === null ? r("profitLimit") : r("profitFormula"), data.pricing_version] };
}

export function PricingReport(props: PricingReportData) {
  const r = useTranslations("Enhancements");
  return <ReportButton title={r("pricing")} buildReport={(locale, messages) => buildPricingReport(props, locale, messages)} />;
}
