
"use client";

import { Layers3, PackageSearch } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { signals, type Output } from "./contract";
import { Details, EvidenceDetails, Field, Reasons, Sources, control, formatMoney, heading, panel, useMarketLabels } from "./presentation";

export function Modalities({ data }: { data: Output<"availability" | "matches">["modalities"] }) {
  const { code } = useMarketLabels();
  return <dl className="grid gap-3 sm:grid-cols-3">
    {signals.map((signal) => <div key={signal} className="border-s-2 border-border ps-3">
      <dt className="font-medium">{code(signal)}</dt>
      <dd className="text-sm text-muted-foreground">{code(data[signal].status)}</dd>
      {data[signal].reason && <dd className="text-sm text-muted-foreground">{code(data[signal].reason)}</dd>}
    </div>)}
  </dl>;
}

export function Overview({ data, editHref, studioHref, selectDemo, go }: {
  data: Output<"availability">; editHref: string; studioHref: string;
  selectDemo: () => void; go: (view: "pricing" | "insights" | "matches") => void;
}) {
  const { t, number, formatDate, code } = useMarketLabels();
  const noObserved = data.evidence_mode === "observed" && data.reasons.some((reason) => reason.code === "no_authorized_evidence");
  const countLabel = (value: number) => (data.coverage.complete ? "" : "≥ ") + number.format(value);
  return <div className="space-y-5">
    <dl className="workspace-panel grid divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {[[t("eligible"), countLabel(data.coverage.eligible_listing_count)],
        [t("priceComparable"), countLabel(data.coverage.priced_comparable_count)],
        [t("latestObservation"), formatDate(data.coverage.last_observed_at)]].map(([label, value]) =>
        <div key={label} className="min-w-0 p-4 sm:p-5">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">{value}</dd>
        </div>)}
    </dl>
    {noObserved && <section className={panel + " grid items-start gap-4 border-s-2 border-s-accent sm:grid-cols-[auto_minmax(0,1fr)]"}>
      <PackageSearch className="size-7 text-primary" aria-hidden="true" />
      <div className="space-y-3">
        <h3 className={heading}>{t("emptyObservedTitle")}</h3>
        <p className="max-w-prose text-sm/relaxed text-muted-foreground">{t("emptyObservedDescription")}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonVariants({ variant: "outline", className: "min-h-11 whitespace-normal" })} onClick={selectDemo}>{t("exploreDemo")}</button>
          <button type="button" className={buttonVariants({ variant: "ghost", className: "min-h-11 whitespace-normal" })} onClick={() => go("pricing")}>{t("costTitle")}</button>
          <button type="button" className={buttonVariants({ variant: "ghost", className: "min-h-11 whitespace-normal" })} onClick={() => go("insights")}>{t("catalogueReview")}</button>
        </div>
      </div>
    </section>}
    <div className="grid items-start gap-4 xl:grid-cols-[3fr_2fr]">
      <section className={panel + " space-y-3"}>
        <h3 className={heading}>{t("matchingSignals")}</h3>
        <Modalities data={data.modalities} />
        <button type="button" onClick={() => go("matches")} className="min-h-11 rounded-sm font-medium text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring">{t("tabs.matches")}</button>
      </section>
      <section className={panel + " space-y-3"}>
        <h3 className={heading}>{t("coverageTitle")}</h3>
        <p className="text-sm">{code(data.status)} · {t("askingCohort")} {code(data.asking_price_cohort.status)}</p>
        <Reasons values={[...data.reasons, data.asking_price_cohort.reason, ...data.missing_product_criteria]} />
        {data.missing_product_criteria.length > 0 && <Link href={editHref} prefetch={false} className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline">{t("catalogueReview")}</Link>}
        {data.comparison_type_origin !== "current_confirmation" && <Link href={studioHref} prefetch={false}
          className="block w-fit py-3 text-sm font-medium text-primary underline">{t("studioReview")}</Link>}
      </section>
    </div>
    <EvidenceDetails data={data} />
  </div>;
}

export function Matches({ data }: { data: Output<"matches"> }) {
  const { t, code, attribute, number, formatDate, locale } = useMarketLabels();
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  return <div className="space-y-5">
    <Modalities data={data.modalities} />
    <p className="text-sm font-medium">{code(data.status)}</p>
    <Reasons values={data.reasons} />
    <p className="text-sm text-muted-foreground">{t("rankingHelp")}</p>
    {data.display_truncated && <p className="text-sm text-muted-foreground">{t("truncated", { limit: number.format(data.display_limit) })}</p>}
    {data.groups.map((group) => <section className="overflow-hidden rounded-md border bg-card"
      key={[group.signal_group, group.pricing_status, ...group.compared_fields].join(":")}>
      <header className="space-y-1 border-b bg-secondary px-4 py-3 text-secondary-foreground">
        <h3 className="font-semibold">{code(group.signal_group)} · {code(group.pricing_status)}</h3>
        {group.compared_fields.length > 0 && <p className="text-sm text-muted-foreground">{group.compared_fields.map(code).join(" · ")}</p>}
      </header>
      <ul className="divide-y">
        {group.items.map((item) => <li key={item.listing_id} className="space-y-3 p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
            <div className="atelier-placeholder grid size-12 place-items-center rounded-sm text-muted-foreground" aria-hidden="true"><Layers3 className="size-5" /></div>
            <div>
              <h4 className="font-semibold">{item.title}</h4>
              <p className="text-sm text-muted-foreground">{code(item.comparison_type)} · {t("modes." + item.evidence_mode)}</p>
            </div>
            <div className="text-sm sm:text-end">
              <p className="font-semibold">{item.asking_offer ? formatMoney(item.asking_offer.amount, item.asking_offer.currency, locale) : code("unpriced")}</p>
              <p className="text-muted-foreground">{item.ranking_score === null ? code("unscored") :
                t("similarity", { score: number.format(item.ranking_score) })}</p>
            </div>
          </div>
          <Details title={t("matchDetails")}>
            <p>{item.rank_in_group !== null && t("groupRank", { rank: number.format(item.rank_in_group) })} {t("comparableFields", { count: item.explanation.comparable_field_count, minimum: item.explanation.minimum_comparable_fields })}</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {item.explanation.attributes.map((value) => <li key={value.field}>
                <span className="font-medium text-foreground">{code(value.field)} · {code(value.outcome)}</span>
                <div>{t("yourValue")} {value.artisan_values.map((entry) => attribute(value.field, entry)).join(", ") || "—"}</div>
                <div>{t("comparisonValue")} {value.candidate_values.map((entry) => attribute(value.field, entry)).join(", ") || "—"}</div>
              </li>)}
            </ul>
            {group.modalities.length > 0 && <p>{t("effectiveWeights")} {group.modalities.map((signal) => {
              const weight = item.explanation.effective_weights[signal];
              const value = item.explanation.modality_values[signal];
              return code(signal) + " " + (weight === undefined ? "—" : percent.format(weight)) + " (" + (value === undefined ? "—" : number.format(value)) + ")";
            }).join(" · ")}</p>}
            <Reasons values={item.explanation.excluded_signals} />
            <p>{formatDate(item.observed_at)} · {t("ageDays", { count: item.observation_age_days })} · {code(item.freshness)}</p>
            <p>{item.source.attribution} · {item.source.source_code} · {t("permissionRevision", { revision: item.source.permission_revision })}</p>
            {item.asking_offer && <p>{t("compareBasis")} · {code(item.asking_offer.offer_kind)} · {t("each")} · {
              code(item.asking_offer.tax_included === null ? "tax_unspecified" : item.asking_offer.tax_included ? "tax_included" : "tax_excluded")
            }</p>}
            <p>{code(item.price_comparable ? "price_compatible" : item.price_exclusion ?? "unpriced")}</p>
          </Details>
        </li>)}
      </ul>
    </section>)}
    <EvidenceDetails data={data} version={data.ranking_version} />
  </div>;
}

const editorActions = {
  confirm_colours: "product-craft-details", confirm_materials: "product-craft-details",
  confirm_production_technique: "product-craft-details", supply_comparable_asking_price: "product-commercial",
  review_confirmed_cost_inputs: "product-commercial", review_catalogue_category: "product-essentials",
  review_catalogue_attributes: "product-craft-details",
} as const;

export function Findings({ data, editHref, studioHref }: { data: Output<"gaps">; editHref: string; studioHref: string }) {
  const { t, code, attribute, number, locale, formatDate } = useMarketLabels();
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const points = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  return <div className="space-y-4">
    <Reasons values={data.reasons} />
    {data.signals.map((finding) => {
      const action = finding.action_code;
      const anchor = action && Object.hasOwn(editorActions, action) ? editorActions[action as keyof typeof editorActions] : undefined;
      const target = action === "confirm_pattern_if_known" ? studioHref : anchor ? editHref + "#" + anchor : null;
      return <article key={finding.finding_id} className={panel + " space-y-3"}>
        <p className="text-xs font-medium text-primary">{finding.origin === "catalogue" ? t("catalogueReview") : finding.evidence_mode && t("modes." + finding.evidence_mode)} · {code(finding.status)}
          {finding.kind === "inferred_opportunity" && " · " + code(finding.kind)}</p>
        <h3 className={heading}>{code(finding.rule_code)}</h3>
        {finding.attribute && <p className="text-sm font-medium">{code(finding.attribute.field)} · {finding.attribute.values.map((value) =>
          attribute(finding.attribute!.field, value)).join(" + ")} · {code(finding.attribute.comparison)}</p>}
        {finding.field && !finding.attribute && <p className="text-sm font-medium">{code(finding.field)}</p>}
        {finding.rule_code === "assortment_difference" && finding.comparison_type && <p className="text-sm font-medium">{code(finding.comparison_type)}</p>}
        <Reasons values={[finding.explanation_code, finding.unavailable_reason]} />
        {finding.attribute && <p className="text-sm text-muted-foreground">{t("frequencyHelp")}</p>}
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {finding.metrics.map(({ code: metric, value, denominator }) => {
            const ratio = /(?:frequency|_share|_coverage)$/.test(metric);
            const difference = metric === "absolute_share_difference";
            const currency = finding.evidence?.currency ?? data.currency;
            const label = metric.startsWith("target_") && finding.evidence
              ? t("markets." + finding.evidence.market) + " · " + finding.evidence.currency + " · "
              : metric.startsWith("comparison_") && finding.comparison_evidence
                ? t("markets." + finding.comparison_evidence.market) + " · " + finding.comparison_evidence.currency + " · " : "";
            return <div key={metric} className="min-w-0 border-s border-border ps-3 text-sm">
              <dt className="text-muted-foreground">{label}{code(metric)}</dt>
              <dd className="font-semibold tabular-nums">{value === null ? "—" : ratio ? percent.format(Number(value))
                : difference ? t("percentagePoints", { value: points.format(Number(value) * 100) })
                : ["q1", "median", "q3"].includes(metric) ? formatMoney(String(value), currency, locale) : number.format(Number(value))}
                {denominator !== null && value !== null && !ratio && " / " + number.format(denominator)}</dd>
              {ratio && value !== null && <meter className="block h-2.5 w-full max-w-40 accent-primary" min={0} max={1}
                value={Number(value)} aria-label={label + code(metric)} />}
              {ratio && denominator !== null && <p className="text-xs text-muted-foreground">{t("denominator", { count: number.format(denominator) })}</p>}
            </div>;
          })}
        </dl>
        {target && action ? <Link href={target} prefetch={false} className={buttonVariants({ variant: "outline", className: "min-h-11 max-w-full whitespace-normal" })}>{code(action)}</Link>
          : action && <p className="text-sm font-medium">{code(action)}</p>}
        {(finding.evidence || finding.comparison_evidence || finding.limitations.length > 0) && <Details title={t("evidenceDetails")}>
          {finding.known_value_coverage !== null && <p>{t("knownCoverage")} {percent.format(Number(finding.known_value_coverage))}</p>}
          {[finding.evidence, finding.comparison_evidence].flatMap((scope) => scope ? [
            <div key={scope.market} className="space-y-2">
              <p>{t("markets." + scope.market)} · {scope.currency} · {t(scope.scope === "category" ? "categoryScope" : "subtypeScope")} · {t("eligible")} {number.format(scope.coverage.eligible_listing_count)}</p>
              <p>{t("observationWindow")} · {formatDate(scope.coverage.first_observed_at)} – {formatDate(scope.coverage.last_observed_at)}</p>
              <Sources sources={scope.sources} />
            </div>,
          ] : [])}
          <Reasons values={finding.limitations} />
        </Details>}
      </article>;
    })}
    <EvidenceDetails data={data} version={data.gap_version} />
  </div>;
}

export function MatchLimit({ limit, onChange }: { limit: number; onChange: (value: number) => void }) {
  const { t, number } = useMarketLabels();
  return <Field label={t("displayLimit")}><select value={limit} onChange={(event) => onChange(Number(event.target.value))} className={control}>
    {[5, 10, 15, 20, 25].map((value) => <option value={value} key={value}>{number.format(value)}</option>)}
  </select></Field>;
}
