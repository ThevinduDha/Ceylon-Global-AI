"use client";

import { createTranslator, useTranslations } from "next-intl";
import { ReportButton } from "@/features/reports/report-button";
import type { Report } from "@/features/reports/contract";
import { reportDate, reportLabels, type ReportMessages } from "@/features/reports/localization";
import type { Locale } from "@/i18n/locales";
import type { OperatorSummary } from "./actor-contract";

export function buildQualityReport(data: OperatorSummary, locale: Locale, messages: ReportMessages): Omit<Report, "locale"> {
  const t = reportLabels(locale, messages);
  const a = createTranslator({ locale, messages, namespace: "ActorDashboard" });
  const cohort = (synthetic: boolean) => t(synthetic ? "synthetic" : "observed");
  const date = (value: string | null) => value ? reportDate(value, messages) : t("unknown");
  const sections: Report["sections"] = [
    { title: a("marketCompleteness"), headers: [t("scope"), t("total"), t("complete"), t("missing")], widths: [30, 20, 22, 28],
      rows: data.market.map(row => [cohort(row.synthetic), String(row.observations), String(row.complete), String(row.observations - row.complete)]),
      bars: data.market.flatMap(row => row.observations ? [{ label: cohort(row.synthetic), value: 100 * row.complete / row.observations }] : []) },
    { title: a("quality"), headers: [t("scope"), t("status"), t("count")], widths: [35, 43, 22], statusColumn: 1,
      statusTones: data.quality.map(row => row.outcome === "accepted" ? "success" : row.outcome === "rejected" ? "critical" : "warning"),
      rows: data.quality.map(row => [cohort(row.synthetic), a(`states.${row.outcome}`), String(row.count)]) },
    { title: a("ingestion"), headers: [t("source"), t("scope"), t("status"), t("recordedStart"), t("details")],
      widths: [20, 20, 15, 22, 23], statusColumn: 2,
      statusTones: data.ingestion.map(row => row.status === "succeeded" ? "success" : row.status === "failed" ? "critical" : row.status === "partial" ? "warning" : "info"),
      rows: data.ingestion.map(row => [row.source, cohort(row.synthetic) + " · " + a(`runKinds.${row.kind}`), a(`states.${row.status}`), date(row.started_at),
        a("runOutcome", { accepted: row.accepted, rejected: row.rejected, quarantined: row.quarantined })]) },
    { title: a("sources"), headers: [t("source"), t("status"), t("details"), t("successfulRun"), t("freshness")],
      widths: [22, 20, 20, 20, 18], statusColumn: 1, statusTones: data.sources.map(row => row.eligible ? "success" : "warning"),
      rows: data.sources.map(row => [
        row.name + " (" + row.code + ")", a(row.eligible ? "eligible" : "ineligible"), a(`sourceKind.${row.kind}`) + " · " + a(`permissions.${row.permission}`),
        date(row.last_completed), t("unknown"),
      ]) },
    { title: a("tradeEvidence"), headers: [t("metric"), t("value")], widths: [58, 42], rows: [[a("tradeRows"), String(data.trade.rows)],
      [t("available"), String(data.trade.available)], [t("missing"), String(data.trade.rows - data.trade.available)], [t("retrieval"), date(data.trade.last_retrieved)], [t("observation"), t("unknown")]] },
    { title: a("knowledgeDistribution"), headers: [t("scope"), t("total"), a("eligibleChunks")], widths: [38, 25, 37],
      rows: data.knowledge.map(row => [row.jurisdiction + " · " + row.language, String(row.documents), String(row.chunks)]) },
  ];
  return { kind: "data-quality", title: t("quality"), subtitle: t("snapshot") + " · " + date(data.as_of),
    fictionalEvidence: data.market.some(row => row.synthetic) || data.quality.some(row => row.synthetic) || data.ingestion.some(row => row.synthetic),
    metrics: [{ label: a("eligibleSources"), value: String(data.sources.filter(row => row.eligible).length) + " / " + String(data.sources.length) },
      { label: a("tradeRows"), value: String(data.trade.rows) }, { label: a("eligibleChunks"), value: String(data.knowledge.reduce((sum, row) => sum + row.chunks, 0)) }],
    sections, actions: [t("qualityAction")], notes: [t("qualityLimit"), a("ingestionScope"), a("historyScope")] };
}

export function QualityReport({ data }: { data: OperatorSummary }) {
  const t = useTranslations("Enhancements");
  return <ReportButton title={t("quality")} buildReport={(locale, messages) => buildQualityReport(data, locale, messages)} />;
}
