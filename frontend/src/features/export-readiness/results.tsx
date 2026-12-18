"use client";

import { ArrowUpRight, ChevronDown, ClipboardList, Layers, ListChecks } from "lucide-react";
import { createTranslator, useFormatter, useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { productJourney } from "@/features/workspace/product-journey";
import { ReportButton } from "@/features/reports/report-button";
import type { Report, ReportTone } from "@/features/reports/contract";
import { reportDate, reportLabels, type ReportMessages } from "@/features/reports/localization";
import type { Locale } from "@/i18n/locales";
import { dimensionWeights, type Action, type Assessment, type Criterion, type Measure } from "./contract";

export const disclosure = "motion-control flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-sm px-3 py-2 text-sm/relaxed font-semibold hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring group-open:bg-muted/50 [&::-webkit-details-marker]:hidden";
const disclosureChevron = "size-4 shrink-0 group-open:rotate-180 motion-safe:transition-transform motion-safe:duration-(--motion-hover)";
const pilotDestinations = new Set(["EU", "AU", "FR", "DE", "GB", "US"]);

export function useReadinessFormat() {
  const locale = useLocale();
  const t = useTranslations("ExportReadiness");
  return readinessFormat(locale, t);
}

type ReadinessFormatKey = "dash" | `countries.${keyof ReportMessages["ExportReadiness"]["countries"]}`;

function readinessFormat(locale: string, t: (key: ReadinessFormatKey) => string) {
  const percentage = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const regions = new Intl.DisplayNames(locale, { type: "region" });
  return {
    percent: (points: number | null) => points === null ? t("dash") : percentage.format(points / 10000),
    country: (id: string) => pilotDestinations.has(id) ? t(`countries.${id as keyof ReportMessages["ExportReadiness"]["countries"]}`) : regions.of(id) ?? id,
  };
}

function Indicator({ value, coverage, label, formatted }: { value: number | null; coverage: boolean; label: string; formatted: string }) {
  if (value === null) return null;
  return <div className={"mt-3 h-2 overflow-hidden rounded-full " + (coverage ? "bg-muted" : "bg-white/20")}
    role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value / 100} aria-valuetext={formatted}>
    <div className={coverage ? "h-full rounded-full bg-chart-1" : "h-full rounded-full bg-accent"} style={{ width: `${value / 100}%` }} />
  </div>;
}

function Metric({ kind, measure }: { kind: "score" | "coverage"; measure: Measure }) {
  const t = useTranslations("ExportReadiness");
  const { percent } = useReadinessFormat();
  const value = kind === "score" ? measure.score_bp : measure.coverage_bp;
  const isScore = kind === "score";
  const formatted = value === null ? t(`readinessStatus.${measure.status}`) : percent(value);
  return <div className="intelligence-metric min-w-0" data-emphasis={isScore || undefined}>
    <dt className="text-sm font-semibold text-muted-foreground">{t(kind)}</dt>
    <dd className="mt-1">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className={`${value === null ? "text-xl" : "text-3xl"} font-semibold tabular-nums`}>{formatted}</span>
        {isScore && value !== null && <span className="text-xs font-medium">{t(`readinessStatus.${measure.status}`)}</span>}
      </div>
      <Indicator value={value} coverage={!isScore} label={t(kind)} formatted={formatted} />
      <p className="mt-2 text-sm leading-relaxed">{t(isScore ? "scoreNote" : "coverageNote")}</p>
    </dd>
  </div>;
}

function CriterionDetail({ row }: { row: Criterion }) {
  const t = useTranslations("ExportReadiness");
  const { percent } = useReadinessFormat();
  const tone = row.state === "met" ? "bg-success-soft text-success" : row.state === "not_applicable"
    ? "bg-secondary text-secondary-foreground" : "bg-warning-soft text-warning";
  return <li id={`criterion-${row.id}`} className="grid min-w-0 gap-2 border-t px-3 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(8rem,auto)] sm:gap-4">
    <div>
      <h4 className="font-semibold">{t(`criteria.${row.id}`)}</h4>
      {row.reasons.map((reason) => <p key={reason} className="mt-1 leading-relaxed text-muted-foreground">{t(`reason.${reason}`)}</p>)}
    </div>
    <div className="sm:text-end">
      <p className={"inline-block rounded-sm px-2 py-1 text-xs font-medium " + tone}>{t(`criterionState.${row.state}`)} · {percent(row.weight * 100)}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t(`evidence.${row.evidence}`)}</p>
    </div>
  </li>;
}

function Breakdown({ assessment }: { assessment: Assessment }) {
  const t = useTranslations("ExportReadiness");
  const { percent } = useReadinessFormat();
  return <section aria-labelledby="readiness-breakdown" className="space-y-3">
    <h2 id="readiness-breakdown" className="atelier-display flex items-center gap-2 text-xl"><Layers className="size-4 shrink-0 text-primary" aria-hidden="true" />{t("breakdown")}</h2>
    <div className="grid gap-2.5">
      {assessment.readiness.dimensions.map((dimension) => <details className="workspace-panel intelligence-panel group p-1" key={dimension.id}>
        <summary className={disclosure}>
          <span className="min-w-0">{t(`dimensions.${dimension.id}`)}
            <span className="mt-1 block text-xs font-normal text-muted-foreground">{t("dimensionCoverage", { value: percent(dimension.measure.coverage_bp) })}</span>
          </span>
          <span className="flex max-w-[55%] flex-wrap items-center justify-end gap-x-2 gap-y-1 text-end text-xs font-medium text-muted-foreground">
            {t("dimensionWeight", { value: percent(dimensionWeights[dimension.id] * 100) })}
            <span>{dimension.measure.status === "withheld" ? t("withheldShort") : dimension.measure.score_bp === null
              ? t(`readinessStatus.${dimension.measure.status}`) : percent(dimension.measure.score_bp)}</span>
            <ChevronDown className={disclosureChevron} aria-hidden="true" />
          </span>
        </summary>
        <ul>{assessment.readiness.criteria.filter((row) => row.dimension === dimension.id).map((row) => <CriterionDetail key={row.id} row={row} />)}</ul>
      </details>)}
    </div>
  </section>;
}

function MarketAssessment({ market }: { market: Assessment["market"] }) {
  const t = useTranslations("ExportReadiness");
  const formatter = useFormatter();
  const { country } = useReadinessFormat();
  return <section aria-labelledby="readiness-market" className="space-y-3">
    <h2 id="readiness-market" className="atelier-display flex items-center gap-2 text-xl"><ClipboardList className="size-4 shrink-0 text-primary" aria-hidden="true" />{t("marketHeading")}</h2>
    <div className="workspace-panel space-y-2 border-s-[3px] border-s-accent p-4">
      <p className="font-semibold">{market ? `${country(market.jurisdiction)} · ${t(`marketStatus.${market.status}`)}` : t("marketNotSelected")}</p>
      {market?.reasons.map((reason) => <p key={reason} className="text-sm leading-relaxed text-muted-foreground">{t(`marketReason.${reason}`)}</p>)}
      <p className="text-sm leading-relaxed text-muted-foreground">{t("marketLimit")}</p>
    </div>
    {market?.requirements.length ? <ul className="divide-y rounded-lg border bg-card">
      {market.requirements.map((row) => <li key={row.id} className="space-y-2 p-4 text-sm">
        <h3 className="font-semibold">{t("requirement", { id: row.id })} · {t(`requirementState.${row.state}`)}</h3>
        {row.rule_version && <p>{t("ruleVersion", { version: row.rule_version })}</p>}
        {row.applicable_from && <p>{t("applicableFrom", {
          date: formatter.dateTime(new Date(row.applicable_from), { dateStyle: "medium", timeZone: "UTC" }),
        })}</p>}
        {row.reasons.map((reason) => <p className="text-muted-foreground" key={reason}>{t(`marketReason.${reason}`)}</p>)}
        {row.needed_evidence.length > 0 && <p>{t("neededEvidence", { items: row.needed_evidence.join(", ") })}</p>}
        {row.missing_evidence.length > 0 && <p>{t("missingEvidence", { items: row.missing_evidence.join(", ") })}</p>}
        {row.provenance && <ul className="space-y-2 text-muted-foreground" aria-label={t("approvedSources")}>
          {[row.provenance, ...(row.supporting_sources ?? [])].map((source, index) => <li key={index}>
            <p>{[source.source_key, source.official_id, source.edition, source.locator].filter(Boolean).join(" · ")}</p>
            {source.reference_url && <a className="inline-flex min-h-11 items-center underline focus-visible:outline-2 focus-visible:outline-ring"
              href={source.reference_url} rel="noreferrer">{t("viewSource")}</a>}
          </li>)}
        </ul>}
      </li>)}
    </ul> : null}
  </section>;
}

function ActionPlan({ assessment }: { assessment: Assessment }) {
  const t = useTranslations("ExportReadiness");
  const { country } = useReadinessFormat();
  const criteria = new Map(assessment.readiness.criteria.map((row) => [row.id, row]));
  const requirements = new Map(assessment.market?.requirements.map((row) => [row.id, row]));
  const journey = productJourney(assessment.product_id, assessment.market?.jurisdiction);
  const actionLinks = {
    business_settings: "/settings/business",
    product_editor: `${journey.editor}${journey.editor.includes("?") ? "&" : "?"}from=readiness`,
    product_studio: journey.studio,
    market_intelligence: journey.pricing,
    export_consultant: journey.consultant,
  };
  function title(row: Action) {
    if (row.message_key === "export_readiness.actions.collect_price_and_cost") return t("combinedFinance");
    if (row.source.kind === "criterion") {
      const criterion = criteria.get(row.source.id)!;
      return t(`actionVerb.${criterion.state}`, { label: t(`criteria.${criterion.id}`) });
    }
    if (row.source.kind === "market_scope") return t("externalVerification");
    return t(`actionKind.${row.kind}`);
  }
  function sourceLabel(source: Action["source"]) {
    if (source.kind === "criterion") {
      const row = criteria.get(source.id)!;
      return <><span className="font-medium">{t(`criteria.${source.id}`)}</span>
        <span className="block text-muted-foreground">{t(`criterionState.${row.state}`)} · {t(`evidence.${row.evidence}`)}</span>
        {row.reasons.map((reason) => <span key={reason} className="block text-muted-foreground">{t(`reason.${reason}`)}</span>)}</>;
    }
    if (source.kind === "market_scope") return <>{country(source.id)} · {t("marketLimit")}</>;
    const row = requirements.get(source.id)!;
    return <>{t("requirement", { id: source.id })} · {t(`requirementState.${row.state}`)}</>;
  }
  const titles = new Map(assessment.actions.map((row) => [row.id, title(row)]));
  return <section aria-labelledby="readiness-actions" className="space-y-3">
    <h2 id="readiness-actions" className="atelier-display flex items-center gap-2 text-xl"><ListChecks className="size-4 shrink-0 text-primary" aria-hidden="true" />{t("actionHeading")}</h2>
    {assessment.actions.length === 0 ? <p className="text-sm text-muted-foreground">{t("noActions")}</p> :
      <ol className="grid gap-3">
        {assessment.actions.map((row) => {
          const criterion = row.source.kind === "criterion" ? row.source.id : undefined;
          const activation = criterion === "PRD_ACTIVE";
          return <li key={row.id} id={row.id} tabIndex={-1} className="workspace-panel intelligence-panel space-y-2 p-4 focus-visible:outline-2 focus-visible:outline-ring">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium">
              <span className="rounded-sm bg-secondary px-2 py-1 text-secondary-foreground">{t(`priorities.${row.priority}`)}</span>
              <span className="text-muted-foreground">{t(`actionKind.${row.kind}`)}</span>
            </div>
            <h3 className="text-base font-semibold">{titles.get(row.id)}</h3>
            {row.source.kind === "market_scope" && <p className="text-sm text-muted-foreground">{
              t(assessment.market?.status === "insufficient_evidence" ? "insufficientAction"
                : assessment.market?.status === "withheld" ? "withheldAction" : "unsupportedAction")
            }</p>}
            {(criterion === "DOC_PACK_PLAN" || criterion === "DOC_INVENTORY") && <p className="text-sm text-muted-foreground">{t("unsupportedField")}</p>}
            {row.depends_on.length > 0 && <div className="text-sm">
              <p className="font-medium">{t("prerequisites")}</p>
              <ul className="flex flex-wrap gap-x-4">{row.depends_on.map((id) => <li key={id}>
                <a href={`#${id}`} className="inline-flex min-h-11 items-center text-primary underline focus-visible:outline-2 focus-visible:outline-ring">{titles.get(id)}</a>
              </li>)}</ul>
            </div>}
            <details className="group">
              <summary className={disclosure + " border border-border"}>{t("actionSources")}<ChevronDown className={disclosureChevron} aria-hidden="true" /></summary>
              <dl className="space-y-2 px-3 py-2 text-sm leading-relaxed">
                <dt className="text-xs font-semibold">{t("primarySource")}</dt><dd>{sourceLabel(row.source)}</dd>
                {row.related_sources.length > 0 && <><dt className="text-xs font-semibold">{t("relatedSources")}</dt>
                  <dd><ul className="space-y-2">{row.related_sources.map((source) => <li key={source.id}>{sourceLabel(source)}</li>)}</ul></dd></>}
              </dl>
            </details>
            {row.destination && <Link href={activation ? journey.detail : actionLinks[row.destination]} prefetch={false}
              className={buttonVariants({ variant: "ghost", className: "min-h-11 max-w-full whitespace-normal text-primary" })}>
              {t(activation ? "reviewProduct" : `workflow.${row.destination}`)}<ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>}
            {criterion === "FIN_COST_COVER" && <Link href={journey.pricing} prefetch={false}
              className={buttonVariants({ variant: "ghost", className: "min-h-11 max-w-full whitespace-normal text-primary" })}>{t("checkPricing")}</Link>}
          </li>;
        })}
      </ol>}
  </section>;
}

export function buildReadinessReport(assessment: Assessment, productName: string | undefined, locale: Locale, messages: ReportMessages): Omit<Report, "locale"> {
  const t = createTranslator({ locale, messages, namespace: "ExportReadiness" });
  const r = reportLabels(locale, messages);
  const { percent, country } = readinessFormat(locale, t);
  const { measure } = assessment.readiness;
  if (!measure) throw new Error("Readiness report requires an assessment measure.");
  const score = (value: Measure) => value.score_bp === null ? t(`readinessStatus.${value.status}`) : percent(value.score_bp);
  const measureTone = (value: Measure): ReportTone => value.score_bp === null ? "warning" : "info";
  const criterionTone = (state: Criterion["state"]): ReportTone => state === "met" ? "success" : state === "not_applicable" ? "neutral" : "warning";
  const headers = [r("item"), r("value"), r("details")];
  return { kind: "readiness", title: r("readiness"), subtitle: productName ?? assessment.product_id, productId: assessment.product_id,
      productRevision: assessment.product_revision, businessRevision: assessment.business_revision,
      metrics: [{ label: t("score"), value: score(measure), tone: measureTone(measure) }, { label: t("coverage"), value: percent(measure.coverage_bp) },
        { label: r("status"), value: t(`readinessStatus.${measure.status}`), tone: measureTone(measure) }],
      sections: [
        { title: r("overview"), headers: [r("item"), r("value")], widths: [40, 60], rows: [
          [t("destination"), assessment.market ? country(assessment.market.jurisdiction) : t("marketNotSelected")],
          [t("assessmentDetails"), reportDate(assessment.assessed_at, messages)],
          [t("businessRevision"), String(assessment.business_revision)], [t("productRevision"), String(assessment.product_revision)],
        ], bars: [
          ...measure.score_bp === null ? [] : [{ label: t("score"), value: measure.score_bp / 100 }],
          ...measure.coverage_bp === null ? [] : [{ label: t("coverage"), value: measure.coverage_bp / 100 }],
        ] },
        { title: t("breakdown"), headers, widths: [35, 27, 38], statusColumn: 1,
          statusTones: assessment.readiness.dimensions.map(row => measureTone(row.measure)), rows: assessment.readiness.dimensions.map(row => [
          t(`dimensions.${row.id}`), score(row.measure), t("dimensionCoverage", { value: percent(row.measure.coverage_bp) }) + " · " + t("dimensionWeight", { value: percent(dimensionWeights[row.id] * 100) }),
        ]), bars: assessment.readiness.dimensions.flatMap(row => row.measure.score_bp === null ? [] : [{ label: t(`dimensions.${row.id}`), value: row.measure.score_bp / 100 }]) },
        { title: t("summary"), headers, widths: locale === "ta" ? [28, 25, 47] : [27, 20, 53], statusColumn: 1,
          statusTones: assessment.readiness.criteria.map(row => criterionTone(row.state)), rows: assessment.readiness.criteria.map(row => [
          t(`criteria.${row.id}`), t(`criterionState.${row.state}`), [t(`evidence.${row.evidence}`), ...row.reasons.map(reason => t(`reason.${reason}`))].join(" · "),
        ]) },
        { title: t("actionHeading"), headers, widths: [25, 49, 26], numberedRows: assessment.actions.length, statusColumn: 0,
          statusTones: assessment.actions.map(() => "info"), rows: assessment.actions.map(row => {
          const criterion = assessment.readiness.criteria.find(item => row.source.kind === "criterion" && item.id === row.source.id);
          const title = row.message_key === "export_readiness.actions.collect_price_and_cost" ? t("combinedFinance") :
            criterion ? t(`actionVerb.${criterion.state}`, { label: t(`criteria.${criterion.id}`) }) :
            row.source.kind === "market_scope" ? t("externalVerification") : t("requirement", { id: row.source.id });
          return [t(`priorities.${row.priority}`), title, t(`actionKind.${row.kind}`)];
        }) },
        { title: t("marketHeading"), headers, widths: [25, 28, 47], statusColumn: 1,
          statusTones: assessment.market ? [assessment.market.status === "limited_assessment" ? "info" : "warning",
            ...assessment.market.requirements.map(row => row.state === "documented_satisfied" ? "success" as const : "warning" as const)] : ["neutral"],
          rows: assessment.market ? [
          [country(assessment.market.jurisdiction), t(`marketStatus.${assessment.market.status}`), assessment.market.reasons.map(reason => t(`marketReason.${reason}`)).join(" · ")],
          ...assessment.market.requirements.map(row => [row.id, t(`requirementState.${row.state}`), [
            ...row.reasons.map(reason => t(`marketReason.${reason}`)),
            row.rule_version ? t("ruleVersion", { version: row.rule_version }) : "",
            row.applicable_from ? t("applicableFrom", { date: reportDate(row.applicable_from, messages, false) }) : "",
            row.needed_evidence.length ? t("neededEvidence", { items: row.needed_evidence.join(", ") }) : "",
            row.missing_evidence.length ? t("missingEvidence", { items: row.missing_evidence.join(", ") }) : "",
          ].filter(Boolean).join(" · ")]),
        ] : [[t("marketNotSelected"), r("unknown"), t("marketLimit")]] },
        ...(assessment.market?.requirements.some(row => row.provenance) ? [{
          title: t("approvedSources"), headers: [r("item"), r("source"), r("details")], widths: [25, 30, 45],
          rows: assessment.market.requirements.flatMap(row => [row.provenance, ...(row.supporting_sources ?? [])].flatMap(source => source ? [[
            row.id, [source.source_key, source.official_id, source.edition, source.locator].filter(Boolean).join(" · "),
            source.reference_url ?? r("unavailable"),
          ]] : [])),
        }] : []),
      ], notes: [r("readinessLimit"), t("marketLimit"), t("methodology", { version: assessment.policies.readiness })] };
}

export function ReadinessResults({ assessment, productName }: { assessment: Assessment; productName?: string }) {
  const t = useTranslations("ExportReadiness");
  const r = useTranslations("Enhancements");
  const { measure } = assessment.readiness;
  if (!measure) return <><p role="status">{t("unsupportedProduct")}</p><MarketAssessment market={assessment.market} /></>;
  return <div className="space-y-7">
    <ReportButton title={r("readiness")} buildReport={(locale, messages) => buildReadinessReport(assessment, productName, locale, messages)} />
    <section aria-labelledby="readiness-summary" className="space-y-3">
      <h2 id="readiness-summary" className="atelier-display text-xl">{t("summary")}</h2>
      <dl className="grid gap-3 sm:grid-cols-2"><Metric kind="score" measure={measure} /><Metric kind="coverage" measure={measure} /></dl>
      <p className="border-s-2 border-accent ps-3 text-sm leading-relaxed text-muted-foreground">
        {t("methodology", { version: assessment.policies.readiness })}
      </p>
    </section>
    <Breakdown assessment={assessment} />
    <MarketAssessment market={assessment.market} />
    <ActionPlan assessment={assessment} />
  </div>;
}
