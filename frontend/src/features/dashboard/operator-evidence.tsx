import { Activity } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { QualityReport } from "./quality-report";
import { CsvButton } from "@/features/reports/csv-button";
import type { OperatorSummary } from "./actor-contract";

export function IntegrationStatus({ data }: { data: OperatorSummary }) {
  const t = useTranslations("Enhancements");
  const a = useTranslations("ActorDashboard");
  const format = useFormatter();
  const date = (value: string | null) => value ? format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC" : t("unknown");
  const source = (code: string) => data.sources.find(item => item.code === code);
  const retained = (count: number) => t(count ? "retained" : "unknown");
  const rows = [
    ["Supabase Database", t("operational"), date(data.as_of) + " · " + a("healthScope")],
    ["Supabase Auth", t("limited"), date(data.as_of) + " · " + a("healthScope")],
    ["Supabase Storage", t("retained"), t("storageEvidence")],
    ["World Bank", retained(data.trade.rows), t("retrieval") + " · " + date(data.trade.last_retrieved)],
    ["EUR-Lex", retained(data.knowledge.reduce((sum, row) => sum + row.documents, 0)), t("successfulRun") + " · " + date(source("eur-lex")?.last_completed ?? null)],
    ["Synthetic marketplace", retained(data.market.find(row => row.synthetic)?.observations ?? 0), t("successfulRun") + " · " + date(source("synthetic-development")?.last_completed ?? null)],
    ["OpenCLIP", t(data.vision === "disabled" ? "notConfigured" : "limited"), a(`runtimeValue.${data.vision}`) + " · " + a("runtimeScope")],
    ["Qwen LLM", t("retained"), t("qwenEvidence") + " · " + a(`runtimeValue.${data.consultant}`)],
    ["Embedding qualification", t("retained"), t("embeddingEvidence") + " · 2026-12-18 UTC"],
    ["Marketplace API", t("unknown"), t("verified") + " · " + t("unknown")],
    ["Hybrid retrieval", t("retained"), t("hybridEvidence")],
  ];
  return <section className="workspace-panel space-y-4 p-4 sm:p-5">
    <h2 className="operator-panel-heading"><Activity aria-hidden="true" />{t("integration")}</h2>
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{rows.map(([name, status, detail]) => <li key={name} className="rounded-md border bg-card p-3 space-y-2">
      <h3 className="font-semibold">{name}</h3><p className="operator-permission bg-muted w-fit">{status}</p>
      <p className="text-xs text-muted-foreground">{detail}</p>
    </li>)}</ul>
  </section>;
}

export function SourceFreshness({ source, asOf, runs }: { source: OperatorSummary["sources"][number]; asOf: string; runs: OperatorSummary["ingestion"] }) {
  const t = useTranslations("Enhancements");
  const a = useTranslations("ActorDashboard");
  const format = useFormatter();
  const age = source.last_completed ? Math.max(0, Math.floor((Date.parse(asOf) - Date.parse(source.last_completed)) / 86400000)) : null;
  const started = runs.filter(run => run.source === source.code && run.status === "succeeded" &&
    (run.kind === "market" || run.kind === "trade" || run.kind === "knowledge"))
    .sort((first, second) => Date.parse(second.started_at) - Date.parse(first.started_at))[0]?.started_at;
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
  return <div className="text-xs space-y-1 text-muted-foreground">
    <p className="font-semibold">{t("freshness")} · {t("unknown")}</p>
    <p>{t("successfulRun")} · {source.last_completed ? date(source.last_completed) : t("unknown")}</p>
    <p>{t("ingestionStart")} · {started ? date(started) : t("unknown")}</p>
    <p>{t("ingested")} · {t("unknown")}</p>
    <p>{t("ingestionAge")} · {age === null ? t("unknown") : t("days", { count: age })}</p>
    <p>{t("age")} · {t("unknown")}</p>
    <p>{t("verified")} · {t("unknown")}</p><p>{t("observation")} · {t("unknown")}</p>
    <p>{t("status")} · {a(source.eligible ? "eligible" : "ineligible")} · {t(source.last_completed ? "retained" : "unknown")}</p>
  </div>;
}

export function QualityExports({ data }: { data: OperatorSummary }) {
  const records: (string | number)[][] = [["record_type", "source_or_cohort", "metric", "value", "timestamp_utc"]];
  for (const row of data.market) for (const [metric, value] of Object.entries({ observations: row.observations, complete: row.complete, incomplete: row.observations - row.complete })) records.push(["market", row.synthetic ? "synthetic" : "observed", metric, value, data.as_of]);
  for (const row of data.quality) records.push(["validation", row.synthetic ? "synthetic" : "observed", row.outcome, row.count, data.as_of]);
  for (const row of data.ingestion) for (const [metric, value] of Object.entries({ status: row.status, kind: row.kind, synthetic: String(row.synthetic), accepted: row.accepted, rejected: row.rejected, quarantined: row.quarantined })) records.push(["ingestion", row.source, metric, value, row.started_at]);
  for (const row of data.sources) for (const [metric, value] of Object.entries({ permission: row.permission, eligible: String(row.eligible), last_successful_run: row.last_completed ?? "" })) records.push(["source", row.code, metric, value, data.as_of]);
  for (const row of data.knowledge) records.push(["knowledge", row.jurisdiction + " " + row.language, "documents", row.documents, data.as_of], ["knowledge", row.jurisdiction + " " + row.language, "chunks", row.chunks, data.as_of]);
  records.push(["trade", "World Bank", "rows", data.trade.rows, data.as_of], ["trade", "World Bank", "available", data.trade.available, data.as_of],
    ["trade", "World Bank", "missing", data.trade.rows - data.trade.available, data.as_of],
    ["trade", "World Bank", "last_retrieved", data.trade.last_retrieved ?? "", data.as_of]);
  return <div className="flex flex-wrap items-start gap-2">
    <QualityReport data={data} />
    <CsvButton records={records} />
  </div>;
}
