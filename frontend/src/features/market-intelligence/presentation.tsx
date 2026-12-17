
"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import type { Output, Operation } from "./contract";
import "@/features/workspace/intelligence.css";

export const control = "motion-control type-control min-h-11 w-full min-w-0 rounded-md border border-input bg-field px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60";
export const panel = "workspace-panel intelligence-panel p-4 sm:p-5";
export const heading = "text-lg/snug font-semibold";

export function useMarketLabels() {
  const t = useTranslations("MarketIntelligence");
  const products = useTranslations("Products");
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 8 });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const formatDate = (value: string | null) => value ? date.format(new Date(value)) : "—";
  const code = (value: string) => t.has("codes." + value) ? t("codes." + value) : t("unknownDetail");
  const attribute = (field: string, value: string) => {
    const group = ({ colours: "colours", materials: "materials", production_technique: "techniques" } as Record<string, string>)[field];
    return group && products.has(group + "." + value) ? products(group + "." + value) : code(value);
  };
  return { t, code, attribute, number, formatDate, locale };
}

export function formatMoney(value: string | null, currency: string | null, locale: string) {
  if (value === null || currency === null) return "—";
  const [whole, fraction = ""] = value.split(".");
  const digits = new Intl.NumberFormat(locale, { useGrouping: false });
  const parts = new Intl.NumberFormat(locale, {
    style: "currency", currency, currencyDisplay: "code", minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).formatToParts(BigInt(whole));
  return parts.map((part) => part.type === "fraction"
    ? Array.from(fraction.padEnd(2, "0"), (digit) => digits.format(Number(digit))).join("")
    : part.value).join("");
}

export function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <label className="grid min-w-0 content-start gap-1.5 text-sm font-medium">{label}{children}</label>;
}

export function Details({ title, children }: { title: ReactNode; children: ReactNode }) {
  return <details className="workflow-disclosure">
    <summary className="w-fit cursor-pointer rounded-sm py-2 text-sm font-medium text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{title}</summary>
    <div className="space-y-3 pb-2 text-sm text-muted-foreground">{children}</div>
  </details>;
}

export function Reasons({ values }: { values: ({ code: string } | string | null | undefined)[] }) {
  const { code } = useMarketLabels();
  const keys = [...new Set(values.flatMap((value) => value ? [typeof value === "string" ? value : value.code] : []))];
  return keys.length > 0 && <ul className="space-y-1 text-sm text-muted-foreground">
    {keys.map((key) => <li key={key}>{code(key)}</li>)}
  </ul>;
}

export function EvidenceDetails({ data, version }: { data: Output<Operation>; version?: string }) {
  const { t, code, number, formatDate } = useMarketLabels();
  return <Details title={t("evidenceDetails")}>
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div><dt>{t("modeLabel")}</dt><dd className="text-foreground">{t("modes." + data.evidence_mode)}</dd></div>
      <div><dt>{t("scopeLabel")}</dt><dd className="text-foreground">{t("markets." + data.target_market)} · {data.currency} · {t("each")} · {data.comparison_type ? code(data.comparison_type) : t("categoryScope")}</dd></div>
      <div><dt>{t("observationWindow")}</dt><dd className="text-foreground">{formatDate(data.coverage.first_observed_at)} – {formatDate(data.coverage.last_observed_at)}</dd></div>
      <div><dt>{t("asOf")}</dt><dd className="text-foreground">{formatDate(data.coverage.observations_as_of)} · {t("windowDays", { count: data.coverage.window_days })}</dd></div>
      <div><dt>{t("referenceDate")}</dt><dd className="text-foreground">{formatDate(data.coverage.reference_date)}</dd></div>
      <div><dt>{t("rightsChecked")}</dt><dd className="text-foreground">{formatDate(data.coverage.rights_checked_at)}</dd></div>
      <div><dt>{t("policy")}</dt><dd className="text-foreground">{[version, data.config_version, data.taxonomy_version].filter(Boolean).join(" · ")}</dd></div>
    </dl>
    <p>{t("eligible")} · {data.coverage.complete ? "" : "≥ "}{number.format(data.coverage.eligible_listing_count)} · {code(data.coverage.complete ? "complete" : "incomplete_coverage")}</p>
    <Sources sources={data.sources} />
    <ul className="space-y-1">
      {Object.entries(data.coverage.exclusions).map(([reason, value]) => <li key={reason}>{code(reason)} · {number.format(value)}</li>)}
    </ul>
    <Reasons values={data.limitations} />
  </Details>;
}

export function Sources({ sources }: { sources: Output<Operation>["sources"] }) {
  const { t, number } = useMarketLabels();
  return sources.length > 0 && <ul className="space-y-2">
    {sources.map((source) => <li key={source.source_code}>
      <span className="font-medium text-foreground">{source.attribution}</span>
      <span className="block">{source.source_code} · {t("permissionRevision", { revision: source.permission_revision })} · {t("observationCount", { count: number.format(source.observation_count) })}</span>
    </li>)}
  </ul>;
}

export function AnalysisStatus({ pending, error, result, retry }: {
  pending?: boolean; error?: string; result?: boolean; retry?: () => void;
}) {
  const { t, code } = useMarketLabels();
  return <>
    <div role="status" className={pending ? "text-sm text-muted-foreground" : "sr-only"}>
      {pending ? t("loading") : result && !error ? t("ready") : ""}
    </div>
    {pending && !result && <div aria-hidden="true" className="grid gap-3 sm:grid-cols-3">
      {[0, 1, 2].map((n) => <span key={n} className="h-14 rounded-md bg-muted motion-safe:animate-pulse" />)}
    </div>}
    {error && <div role="alert" className="space-y-2 rounded-sm border-s-2 border-destructive bg-card p-3 text-sm">
      <p>{code(error)}</p>
      {retry && !["PRODUCT_VERSION_CONFLICT", "AUTH_REQUIRED", "FORBIDDEN", "RESOURCE_NOT_FOUND", "PROFILE_REQUIRED", "ONBOARDING_REQUIRED", "PRODUCT_NOT_EDITABLE"].includes(error) &&
        <Button variant="outline" className="min-h-11" onClick={retry}>{t("retry")}</Button>}
      {/* An expired session requires a fresh document when returning to sign-in. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      {error === "AUTH_REQUIRED" && <a href="/login" className="inline-flex min-h-11 items-center font-medium text-primary underline">{t("signIn")}</a>}
    </div>}
  </>;
}
