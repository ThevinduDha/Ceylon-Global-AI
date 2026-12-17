import { ArrowRight, BadgeCheck, ChartNoAxesCombined, Earth, Images, Package, Settings, Sparkles, WandSparkles } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";

import { TradeContext } from "@/features/market-intelligence/trade-context";
import type { Market } from "@/features/market-intelligence/contract";
import { categories, statuses, type ProductDetail } from "@/features/products/product-contract";
import { productJourney } from "@/features/workspace/product-journey";
import type { ArtisanSummary } from "./actor-contract";
import { DashboardChart } from "./dashboard-chart";
import "./actor-workspace.css";

export function ArtisanActions({ productId, destination }: { productId?: string; destination?: unknown }) {
  const t = useTranslations("ActorDashboard");
  const workspace = useTranslations("Workspace");
  const links = productId ? productJourney(productId, destination) : undefined;
  const actions = [
    ["/products", workspace("products"), Package, undefined],
    [links?.studio ?? "/products#product-collection", t("studio"), WandSparkles, "violet"],
    [links?.market ?? "/market-intelligence", workspace("markets"), Earth, "cyan"],
    [links?.pricing ?? "/market-intelligence?view=pricing", workspace("pricing"), ChartNoAxesCombined, "emerald"],
    [links?.readiness ?? "/export-readiness", workspace("readiness"), BadgeCheck, "emerald"],
    [links?.consultant ?? "/export-consultant", workspace("consultant"), Sparkles, "violet"],
    ["/portfolio", workspace("portfolio"), Images, "cyan"],
    ["/settings/business", t("businessProfile"), Settings, undefined],
  ] as const;
  return <section aria-labelledby="artisan-actions" className="space-y-3">
    <h2 id="artisan-actions" className="dashboard-section-title">{t("quickActions")}</h2>
    <ul className="dashboard-action-grid">
      {actions.map(([href, label, Icon, tone]) => <li key={label} className="min-w-0">
        <Link href={href} prefetch={false} className="workspace-panel dashboard-action motion-control">
          <span className="gradient-icon" data-tone={tone}><Icon aria-hidden="true" className="size-4" /></span>
          <span className="min-w-0 flex-1">{label}</span><ArrowRight aria-hidden="true" className="dashboard-action-arrow size-4 shrink-0" />
        </Link>
      </li>)}
    </ul>
  </section>;
}

export function ArtisanInsights({ summary, destination, selected }: { summary?: ArtisanSummary; destination: Market; selected?: ProductDetail }) {
  const t = useTranslations("ActorDashboard");
  const products = useTranslations("Products");
  const readiness = useTranslations("ExportReadiness");
  const format = useFormatter();
  if (!summary) return <p className="workspace-panel p-4 text-sm text-muted-foreground" role="status">{t("insightsUnavailable")}</p>;
  const categoryRows = categories.map((category) => ({ label: products(`categories.${category}`),
    value: summary.catalogue.filter((row) => row.category === category).reduce((sum, row) => sum + row.count, 0) }))
    .filter((row) => row.value > 0);
  const statusRows = statuses.map((status) => ({ label: products(`status.${status}`),
    value: summary.catalogue.filter((row) => row.status === status).reduce((sum, row) => sum + row.count, 0) }));
  return <section aria-labelledby="artisan-insights" className="space-y-4">
    <h2 id="artisan-insights" className="dashboard-section-title">{t("insights")}</h2>
    <div className="actor-chart-grid">
      {summary.readiness && <DashboardChart title={t("readinessDimensions")} unit="%" maximum={100} tone="emerald"
        rows={summary.readiness.map((row) => ({ label: readiness(`dimensions.${row.id}`),
          value: row.score_bp === null ? null : row.score_bp / 100, status: readiness(`readinessStatus.${row.status}`) }))} />}
      {!summary.readiness && <div className="workspace-panel space-y-2 p-4">
        <h3 className="type-section">{t("readinessDimensions")}</h3>
        <p className="text-sm text-muted-foreground">{t(selected ? "readinessOutside" : "readinessSelect")}</p>
      </div>}
      <section className="workspace-panel space-y-2 p-4 sm:p-5" aria-labelledby="studio-activity">
        <h3 id="studio-activity" className="type-section">{t("studioActivity")}</h3>
        {summary.studio.length ? <ul className="divide-y text-sm">{summary.studio.map((row, index) => <li key={`${row.created_at}:${index}`} className="flex justify-between gap-2 py-2">
          <time dateTime={row.created_at}>{format.dateTime(new Date(row.created_at), { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC</time>
          <span>{t(`states.${row.state}`)}</span>
        </li>)}</ul> : <p className="text-sm text-muted-foreground">{t("emptyRecords")}</p>}
      </section>
      <DashboardChart title={t("categoryDistribution")} rows={categoryRows} tone="cyan" />
      <DashboardChart title={t("catalogueStatus")} rows={statusRows} />
    </div>
    <TradeContext destination={destination} observations={summary.trade?.observations} showChart />
  </section>;
}
