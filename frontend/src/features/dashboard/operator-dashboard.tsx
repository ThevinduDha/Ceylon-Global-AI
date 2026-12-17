import { Activity, BookOpen, Database, Globe2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { MetricCard } from "@/components/shared/metric-card";

import type { OperatorSummary } from "./actor-contract";
import { DashboardChart } from "./dashboard-chart";

export function OperatorOverview({ data, evidence }: { data: OperatorSummary; evidence: boolean }) {
  const t = useTranslations("ActorDashboard");
  const format = useFormatter();
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
  const cohort = (synthetic: boolean) => t(synthetic ? "synthetic" : "observed");
  const eligible = data.sources.filter((source) => source.eligible).length;
  const metrics = [
    { label: t("eligibleSources"), value: format.number(eligible), Icon: Database },
    { label: t("tradeRows"), value: format.number(data.trade.rows), Icon: Globe2, tone: "cyan" },
    { label: t("eligibleChunks"), value: format.number(data.knowledge.reduce((sum, row) => sum + row.chunks, 0)), Icon: BookOpen, tone: "violet" },
    { label: t("apiHealth"), value: t("responding"), Icon: Activity, tone: "emerald" },
  ] as const;
  return <div className="space-y-5">
    <p className="text-sm text-muted-foreground">{t("snapshot", { when: date(data.as_of) })}</p>
    <dl className="dashboard-summary">
      {metrics.map(({ label, value, Icon, ...style }) => <MetricCard key={label} label={label} value={value} icon={<Icon />} {...style} />)}
    </dl>
    {!evidence && <div className="actor-chart-grid">
      <DashboardChart title={t("sourceCoverage")} rows={[
        { label: t("eligibleSources"), value: eligible },
        { label: t("otherSources"), value: data.sources.length - eligible },
      ]} />
      <DashboardChart title={t("marketEvidence")} rows={data.market.map((item) => ({ label: cohort(item.synthetic), value: item.observations }))} />
      <DashboardChart title={t("marketCompleteness")} unit="%" maximum={100} rows={data.market.map((item) => ({
        label: cohort(item.synthetic), value: item.observations ? 100 * item.complete / item.observations : null,
        status: `${format.number(item.complete)} / ${format.number(item.observations)}`,
      }))} />
      <DashboardChart title={t("knowledgeDistribution")} rows={data.knowledge.map((item) => ({
        label: `${item.jurisdiction} · ${item.language}`, value: item.chunks,
      }))} />
    </div>}
    <div className="actor-chart-grid">
      <section className="workspace-panel space-y-3 p-4 sm:p-5" aria-labelledby="operator-runtime">
        <h2 id="operator-runtime" className="type-section">{t("runtime")}</h2>
        <dl className="grid gap-3 text-sm">
          <div><dt className="font-semibold">{t("studio")}</dt><dd>{t(`runtimeValue.${data.vision}`)}</dd></div>
          <div><dt className="font-semibold">{t("consultant")}</dt><dd>{t(`runtimeValue.${data.consultant}`)}</dd></div>
          <div><dt className="font-semibold">{t("apiHealth")}</dt><dd>{t("healthScope")}</dd></div>
        </dl>
        <p className="text-sm text-muted-foreground">{t("runtimeScope")}</p>
      </section>
      <section className="workspace-panel space-y-3 p-4 sm:p-5" aria-labelledby="operator-trade">
        <h2 id="operator-trade" className="type-section">{t("tradeEvidence")}</h2>
        <p className="text-sm">{t("tradeCoverage", { available: format.number(data.trade.available), rows: format.number(data.trade.rows) })}</p>
        {data.trade.last_retrieved && <p className="text-sm text-muted-foreground">{t("retrieved", { when: date(data.trade.last_retrieved) })}</p>}
        <p className="text-sm text-muted-foreground">{t("historyScope")}</p>
      </section>
    </div>
    <section className="workspace-panel space-y-3 p-4 sm:p-5" aria-labelledby="operator-sources">
      <h2 id="operator-sources" className="type-section">{t("sources")}</h2>
      {data.sources.length ? <ul className="divide-y">{data.sources.map((source) => <li key={source.code} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3 text-sm">
        <div><p className="font-semibold" dir="auto">{source.name}</p><p className="text-muted-foreground">{t(`sourceKind.${source.kind}`)} · {t(`permissions.${source.permission}`)}</p></div>
        <div><p>{t(source.eligible ? "eligible" : "ineligible")}</p><p className="text-muted-foreground">{source.last_completed ? date(source.last_completed) : t("noSuccess")}</p></div>
      </li>)}</ul> : <p className="text-sm text-muted-foreground">{t("emptyRecords")}</p>}
    </section>
    {evidence && <div className="actor-chart-grid">
      <DashboardChart title={t("quality")} rows={data.quality.map((item) => ({
        label: `${cohort(item.synthetic)} · ${t(`states.${item.outcome}`)}`, value: item.count,
      }))} />
      <DashboardChart title={t("ingestion")} rows={[false, true].flatMap((synthetic) =>
        (["succeeded", "partial", "failed", "running"] as const).map((status) => ({
          label: `${cohort(synthetic)} · ${t(`states.${status}`)}`,
          value: data.ingestion.filter((item) => item.synthetic === synthetic && item.status === status).length,
        })))} />
    </div>}
    <section className="workspace-panel space-y-3 p-4 sm:p-5" aria-labelledby="operator-ingestion">
      <h2 id="operator-ingestion" className="type-section">{t("ingestion")}</h2>
      <p className="text-sm text-muted-foreground">{t("ingestionScope")}</p>
      {data.ingestion.length ? <ul className="divide-y text-sm">{data.ingestion.map((run, index) => <li
        key={`${run.source}:${run.started_at}:${index}`} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
        <div><p className="font-semibold" dir="auto">{run.source}</p><p className="text-muted-foreground">{t(`runKinds.${run.kind}`)} · {cohort(run.synthetic)}</p></div>
        <div><p>{t(`states.${run.status}`)}</p><time dateTime={run.started_at} className="text-muted-foreground">{date(run.started_at)}</time></div>
      </li>)}</ul> : <p className="text-sm text-muted-foreground">{t("emptyRecords")}</p>}
    </section>
  </div>;
}
