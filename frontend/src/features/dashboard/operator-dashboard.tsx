import { Activity, ArrowUpRight, BookOpen, Database, Globe2, ShieldCheck } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { MetricCard } from "@/components/shared/metric-card";
import { buttonVariants } from "@/components/ui/button";

import type { OperatorSummary } from "./actor-contract";
import { operatorHome } from "./actor-workspace";
import { DashboardChart } from "./dashboard-chart";
import { IntegrationStatus, QualityExports, SourceFreshness } from "./operator-evidence";

export function OperatorOverview({ data, view }: { data: OperatorSummary; view: "overview" | "evidence" | "sources" }) {
  const t = useTranslations("ActorDashboard");
  const studio = useTranslations("ProductStudio");
  const format = useFormatter();
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
  const cohort = (synthetic: boolean) => t(synthetic ? "synthetic" : "observed");
  const eligible = data.sources.filter((source) => source.eligible).length;
  const evidence = view === "evidence";
  const registry = view === "sources";
  const sources = registry ? data.sources : data.sources.slice(0, 4);
  const runs = data.ingestion;
  const runCounts = [false, true].flatMap((synthetic) =>
    (["succeeded", "partial", "failed", "running"] as const).flatMap((status) => {
      const value = runs.filter((item) => item.synthetic === synthetic && item.status === status).length;
      return value ? [{ label: `${cohort(synthetic)} · ${t(`states.${status}`)}`, value }] : [];
    }));
  const metrics = [
    { label: t("eligibleSources"), value: format.number(eligible), Icon: Database },
    { label: t("tradeRows"), value: format.number(data.trade.rows), Icon: Globe2, tone: "cyan" },
    { label: t("eligibleChunks"), value: format.number(data.knowledge.reduce((sum, row) => sum + row.chunks, 0)), Icon: BookOpen, tone: "violet" },
    { label: t("apiHealth"), value: t("responding"), Icon: Activity, tone: "emerald" },
  ] as const;
  return <div className="space-y-6">
    <div className="operator-snapshot workspace-panel">
      <span className="inline-flex items-center gap-2 font-semibold text-success">
        <span aria-hidden="true" className="size-2 rounded-full bg-current" />{t("responding")}
      </span>
      <span>{t("healthScope")}</span>
      <time dateTime={data.as_of}>{t("snapshot", { when: date(data.as_of) })}</time>
    </div>
    <dl className="dashboard-summary">
      {metrics.map(({ label, value, Icon, ...style }) => <MetricCard key={label} label={label} value={value} icon={<Icon />} {...style} />)}
    </dl>
    {view === "overview" && <IntegrationStatus data={data} />}
    {evidence && <QualityExports data={data} />}
    {view === "overview" && <div className="actor-chart-grid">
      <DashboardChart title={t("sourceCoverage")} rows={[
        { label: t("eligibleSources"), value: eligible },
        { label: t("otherSources"), value: data.sources.length - eligible },
      ]} tone="cyan" />
      <DashboardChart title={t("marketEvidence")} tone="violet"
        rows={data.market.map((item) => ({ label: cohort(item.synthetic), value: item.observations }))} />
      <DashboardChart title={t("marketCompleteness")} unit="%" maximum={100} tone="emerald" rows={data.market.map((item) => ({
        label: cohort(item.synthetic), value: item.observations ? 100 * item.complete / item.observations : null,
        status: `${format.number(item.complete)} / ${format.number(item.observations)}`,
      }))} />
      <DashboardChart title={t("knowledgeDistribution")} tone="violet" rows={data.knowledge.map((item) => ({
        label: `${item.jurisdiction} · ${item.language}`, value: item.chunks,
      }))} />
    </div>}
    {view === "overview" && <div className="actor-chart-grid">
      <section className="workspace-panel space-y-3 p-4 sm:p-5" aria-labelledby="operator-runtime">
        <h2 id="operator-runtime" className="operator-panel-heading"><BookOpen aria-hidden="true" />{t("runtime")}</h2>
        <dl className="operator-facts">
          <div><dt className="font-semibold">{studio("title")}</dt><dd>{t(`runtimeValue.${data.vision}`)}</dd></div>
          <div><dt className="font-semibold">{t("consultant")}</dt><dd>{t(`runtimeValue.${data.consultant}`)}</dd></div>
          <div><dt className="font-semibold">{t("portfolioDescription")}</dt><dd>{t(`runtimeValue.${data.portfolio}`)}</dd></div>
          <div><dt className="font-semibold">{t("apiHealth")}</dt><dd>{t("healthScope")}</dd></div>
        </dl>
        <p className="text-sm text-muted-foreground">{t("runtimeScope")}</p>
      </section>
      <section className="workspace-panel space-y-3 p-4 sm:p-5" aria-labelledby="operator-trade">
        <h2 id="operator-trade" className="operator-panel-heading"><Globe2 aria-hidden="true" />{t("tradeEvidence")}</h2>
        <p className="text-sm">{t("tradeCoverage", { available: format.number(data.trade.available), rows: format.number(data.trade.rows) })}</p>
        {data.trade.last_retrieved && <p className="text-sm text-muted-foreground">{t("retrieved", { when: date(data.trade.last_retrieved) })}</p>}
        <p className="text-sm text-muted-foreground">{t("historyScope")}</p>
      </section>
    </div>}
    {!evidence && <section className="workspace-panel space-y-3 p-4 sm:p-5" aria-labelledby="operator-sources">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="operator-sources" className="operator-panel-heading"><ShieldCheck aria-hidden="true" />{t("sources")}</h2>
        {!registry && <Link href={operatorHome + "?view=sources"} className={buttonVariants({ variant: "outline" })}>
          {t("allSources")}<ArrowUpRight aria-hidden="true" />
        </Link>}
      </div>
      {sources.length ? <ul className="operator-source-list">{sources.map((source) => <li key={source.code}>
        <div className="min-w-0"><p className="font-semibold" dir="auto">{source.name}</p><p className="text-muted-foreground">{t(`sourceKind.${source.kind}`)}</p></div>
        <div className="min-w-0 space-y-1">
          <p className={`operator-permission w-fit ${source.eligible ? "bg-success-soft text-success" : "bg-muted text-muted-foreground"}`}>
            {t(source.eligible ? "eligible" : "ineligible")}
          </p>
          <p className="text-muted-foreground">{t(`permissions.${source.permission}`)}</p>
        </div>
        <SourceFreshness source={source} asOf={data.as_of} runs={runs} />
      </li>)}</ul> : <p className="text-sm text-muted-foreground">{t("emptyRecords")}</p>}
    </section>}
    {evidence && <div className="actor-chart-grid">
      <DashboardChart title={t("quality")} tone="violet" rows={data.quality.map((item) => ({
        label: `${cohort(item.synthetic)} · ${t(`states.${item.outcome}`)}`, value: item.count,
      }))} />
      <DashboardChart title={t("ingestion")} rows={runCounts} tone="cyan" />
    </div>}
    {!registry && <section className="workspace-panel space-y-3 p-4 sm:p-5" aria-labelledby="operator-ingestion">
      <h2 id="operator-ingestion" className="operator-panel-heading"><Activity aria-hidden="true" />{t("ingestion")}</h2>
      <p className="text-sm text-muted-foreground">{t("ingestionScope")}</p>
      {runs.length ? <ul className="operator-source-list">{(evidence ? runs : runs.slice(0, 4)).map((run, index) => <li
        key={`${run.source}:${run.started_at}:${index}`}>
        <div><p className="font-semibold" dir="auto">{run.source}</p><p className="text-muted-foreground">{t(`runKinds.${run.kind}`)} · {cohort(run.synthetic)}</p></div>
        <p className="operator-permission bg-muted">{t(`states.${run.status}`)}</p>
        <div className="min-w-0"><time dateTime={run.started_at} className="text-muted-foreground">{date(run.started_at)}</time>
          {evidence && <p className="mt-1">{t("runOutcome", {
            accepted: format.number(run.accepted), rejected: format.number(run.rejected), quarantined: format.number(run.quarantined),
          })}</p>}
        </div>
      </li>)}</ul> : <p className="text-sm text-muted-foreground">{t("emptyRecords")}</p>}
    </section>}
  </div>;
}
