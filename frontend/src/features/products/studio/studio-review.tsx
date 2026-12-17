"use client";

import { ArrowDown, Check, ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { resolveLocale } from "@/i18n/locales";
import { ProductChoice, productFieldClass } from "../product-form-fields";
import type { ProductDetail } from "../product-contract";
import { choiceLimits, descriptions, reviewFields, reviewOptions, type Analysis, type Decision, type Decisions, type ReviewField, type ReviewValue } from "./studio-contract";
import { catalogueFields, confirmationRows, currentValue } from "./studio-workflow";

const catalogueLabels = {
  category: "category", colours: "coloursLabel", craft_type: "craftType", production_technique: "technique", materials: "materialsLabel",
} as const;
const catalogueVocabulary = {
  category: "categories", colours: "colours", craft_type: "crafts", production_technique: "techniques", materials: "materials",
} as const;

function useReviewLabels() {
  const t = useTranslations("ProductStudio");
  const products = useTranslations("Products");
  const editor = useTranslations("ProductEditor");
  function label(field: ReviewField) {
    if (field in catalogueLabels) return products(catalogueLabels[field as keyof typeof catalogueLabels]);
    if (field === "visual_description") return editor("description");
    return t("fields." + field);
  }
  function option(field: ReviewField, value: string) {
    if (field in catalogueVocabulary) return products(catalogueVocabulary[field as keyof typeof catalogueVocabulary] + "." + value);
    if (field === "visual_description") return value;
    return t("vocabulary." + value);
  }
  return { label, option };
}

function Value({ field, value }: { field: ReviewField; value: ReviewValue | null }) {
  const t = useTranslations("ProductStudio");
  const { option } = useReviewLabels();
  const locale = useLocale();
  if (value === null) return <>{t("notRecorded")}</>;
  if (Array.isArray(value)) {
    if (!value.length) return <>{t("none")}</>;
    const list = new Intl.ListFormat(locale, { type: "conjunction" });
    return <>{list.format(value.map((entry) => option(field, entry)))}</>;
  }
  if (field === "visual_description") {
    const language = Object.entries(descriptions).find(([, entries]) => (entries as readonly string[]).includes(value))?.[0];
    return <span lang={language} className="whitespace-pre-wrap">{value}</span>;
  }
  return <>{option(field, value)}</>;
}

function Correction({ field, value, change }: { field: ReviewField; value: ReviewValue; change: (value: ReviewValue) => void }) {
  const t = useTranslations("ProductStudio");
  const editor = useTranslations("ProductEditor");
  const { label, option } = useReviewLabels();
  const locale = resolveLocale(useLocale());
  const id = useId();
  if (field === "colours" || field === "materials") {
    const chosen = Array.isArray(value) ? value : [];
    const limit = choiceLimits[field];
    return <fieldset className="min-w-0 space-y-2" aria-describedby={id}>
      <legend className="text-sm font-medium">{t("correctionFor", { field: label(field) })}</legend>
      <p id={id} className="text-xs/relaxed text-muted-foreground">{editor("chooseLimit", { count: limit })} {t("clearChoices")}</p>
      <div className="flex flex-wrap gap-2">
        {reviewOptions[field].map((code) => <ProductChoice key={code} label={option(field, code)}
          colour={field === "colours" ? code as (typeof reviewOptions.colours)[number] : undefined}
          checked={chosen.includes(code)} disabled={!chosen.includes(code) && chosen.length >= limit}
          onChange={(event) => change(event.target.checked ? [...chosen, code].sort() : chosen.filter((item) => item !== code))} />)}
      </div>
    </fieldset>;
  }

  const invalid = value === "";
  const options = field === "visual_description"
    ? [...descriptions[locale], ...reviewOptions.visual_description.filter((entry) => !(descriptions[locale] as readonly string[]).includes(entry))]
    : reviewOptions[field];
  return <div className="space-y-1.5">
    <label htmlFor={id} className="block text-sm font-medium">{t("correctionFor", { field: label(field) })}</label>
    <select id={id} className={productFieldClass} required value={typeof value === "string" ? value : ""}
      aria-invalid={invalid || undefined} aria-describedby={invalid ? id + "-error" : undefined} onChange={(event) => change(event.target.value)}>
      <option value="">{editor("choose")}</option>
      {options.map((entry) => <option key={entry} value={entry}>{option(field, entry)}</option>)}
    </select>
    {invalid && <p id={id + "-error"} className="text-sm text-destructive">{t("chooseCorrection")}</p>}
  </div>;
}

function ReviewRow({ field, product, analysis, decision, change, editable }: {
  field: ReviewField; product: ProductDetail; analysis: Analysis; decision?: Decision;
  change: (decision?: Decision) => void; editable: boolean;
}) {
  const t = useTranslations("ProductStudio");
  const { label } = useReviewLabels();
  const id = useId();
  const suggestion = analysis.suggestions?.[field];
  if (!suggestion) return null;
  const existing = currentValue(product, field);
  const confirmed = analysis.confirmed_values?.[field];
  const selected = decision?.action ?? "unconfirmed";
  return <fieldset className="intelligence-panel min-w-0 space-y-3 rounded-md border px-3.5 pb-4 pt-2 sm:px-5">
    <legend className="max-w-full border-s-2 border-accent bg-card ps-2 pe-2 font-semibold">{label(field)}</legend>
    <dl className="grid gap-3 text-sm [grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr))]">
      <div className="min-w-0 rounded-sm bg-secondary p-2.5 text-secondary-foreground">
        <dt className="mb-1 text-xs font-semibold">{t("suggestion")}</dt>
        <dd className="space-y-1">
          <p className="font-medium">{suggestion.basis === "unknown" ? t("basis.unknown") : <Value field={field} value={suggestion.value} />}</p>
          <p className="text-xs/relaxed text-muted-foreground">
            {suggestion.reason_code ? t("reasons." + suggestion.reason_code) : t("basis." + suggestion.basis)}
          </p>
        </dd>
      </div>
      {field in catalogueFields && <div className="min-w-0 rounded-sm border p-2.5">
        <dt className="mb-1 text-xs font-medium text-muted-foreground">{t("catalogueValue")}</dt>
        <dd className="whitespace-pre-wrap"><Value field={field} value={existing} /></dd>
      </div>}
    </dl>
    {confirmed ? <p className="flex items-start gap-2 rounded-sm bg-success-soft p-2.5 text-sm text-success"><Check aria-hidden="true" className="size-4 shrink-0" />
      <span>{t(confirmed.source === "user_provided" ? "yourCorrection" : "confirmedValue")} <Value field={field} value={confirmed.value} /></span>
    </p> : !editable ? <p className="text-sm text-muted-foreground">{t("decisions." + selected)}
      {decision?.action === "correct" && <> · <Value field={field} value={decision.value} /></>}
    </p> : <>
      <div className="space-y-1.5">
        <label htmlFor={id} className="block text-sm font-medium">{t("decisionFor", { field: label(field) })}</label>
        <select id={id} value={selected} className={productFieldClass} onChange={(event) => {
          switch (event.target.value) {
            case "accept": change({ action: "accept" }); break;
            case "reject": change({ action: "reject" }); break;
            case "correct": change({ action: "correct", value: field === "colours" || field === "materials"
              ? (suggestion.value ?? existing ?? []) : "" }); break;
            default: change();
          }
        }}>
          <option value="unconfirmed">{t("decisions.unconfirmed")}</option>
          <option value="accept" disabled={suggestion.value === null}>{t("decisions.accept")}</option>
          <option value="correct">{t("decisions.correct")}</option>
          <option value="reject">{t("decisions.reject")}</option>
        </select>
      </div>
      {decision?.action === "correct" && <Correction field={field} value={decision.value}
        change={(value) => change({ action: "correct", value })} />}
    </>}
  </fieldset>;
}

export function QualityFeedback({ analysis }: { analysis: Analysis }) {
  const t = useTranslations("ProductStudio");
  const quality = analysis.suggestions?.image_quality;
  if (!quality) return null;
  return <section aria-label={t("quality")} className={quality.status === "usable"
    ? "border-s-2 border-accent bg-muted/60 px-4 py-3"
    : "border-s-2 border-warning bg-warning-soft px-4 py-3 text-warning"}>
    <h3 className="text-sm font-semibold">{t("quality")} · {t("qualityStates." + quality.status)}</h3>
    {quality.flags.length > 0 && <ul className="mt-1 list-disc space-y-0.5 ps-4 text-sm/relaxed">
      {quality.flags.map((flag) => <li key={flag}>{t("qualityFlags." + flag)}</li>)}
    </ul>}
  </section>;
}

export function ReviewFields({ analysis, product, draft, change, editable, busy, valid, dirty, save }: {
  analysis: Analysis; product: ProductDetail; draft: Decisions; change: (draft: Decisions) => void; editable: boolean;
  busy: boolean; valid: boolean; dirty: boolean; save: () => void;
}) {
  const t = useTranslations("ProductStudio");
  function row(field: ReviewField) {
    return <ReviewRow key={field} field={field} analysis={analysis} product={product} decision={draft[field]}
      editable={editable} change={(decision) => {
        const revised = { ...draft };
        if (decision) revised[field] = decision;
        else delete revised[field];
        change(revised);
      }} />;
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (valid && dirty) save();
  }
  return <form onSubmit={submit}>
    <fieldset disabled={busy} className="min-w-0 space-y-4">
      <legend className="sr-only">{t("reviewTitle")}</legend>
      {reviewFields.slice(0, 3).map(row)}
      <details className="group border-y">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-sm py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          {t("otherAttributes")}<ChevronDown aria-hidden="true" className="size-4 shrink-0 group-open:rotate-180" />
        </summary>
        <div className="space-y-4 pb-4 pt-2">{reviewFields.slice(3).map(row)}</div>
      </details>
      {editable && <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" className="h-auto max-w-full whitespace-normal" disabled={!dirty || !valid}>{t("saveReview")}</Button>
        {dirty && <p className="text-sm text-muted-foreground">{t("unsavedReview")}</p>}
      </div>}
    </fieldset>
  </form>;
}

export function ConfirmationSummary({ product, analysis, dirty, disabled, open }: {
  product: ProductDetail; analysis: Analysis; dirty: boolean; disabled: boolean; open: () => void;
}) {
  const t = useTranslations("ProductStudio");
  const { label } = useReviewLabels();
  const rows = confirmationRows(product, analysis);
  return <section aria-labelledby="studio-confirm" className="space-y-3 border-t pt-5">
    <h3 id="studio-confirm" className="text-lg font-semibold">{t("summaryTitle")}</h3>
    <p className="text-sm/relaxed text-muted-foreground">{t(dirty ? "summaryUnsaved" : "summaryHelp")}</p>
    <ul className="divide-y rounded-md border bg-card">
      {rows.map((row) => <li key={row.field} className="space-y-1 px-3.5 py-2.5 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <span className="font-medium">{label(row.field)}</span>
          <span className={row.outcome === "changed" ? "font-medium text-primary" : "text-xs text-muted-foreground"}>
            {t("outcomes." + row.outcome)}
          </span>
        </div>
        {row.outcome === "changed" ? <div className="space-y-1 text-sm/relaxed">
          <p className="text-muted-foreground"><span className="sr-only">{t("catalogueValue")} </span><Value field={row.field} value={row.before} /></p>
          <p className="flex items-start gap-1.5 font-medium"><ArrowDown aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
            <span><span className="sr-only">{t("newValue")} </span><Value field={row.field} value={row.after} /></span>
          </p>
        </div> : row.outcome === "recorded" ? <p><Value field={row.field} value={row.after} /></p> : null}
      </li>)}
    </ul>
    {rows.some((row) => row.field === "visual_description" && row.outcome === "changed" && row.before) &&
      <p className="border-s-2 border-warning bg-warning-soft px-3 py-2 text-sm text-warning">{t("replaceDescription")}</p>}
    <Button type="button" className="h-auto max-w-full whitespace-normal" disabled={disabled || dirty} onClick={open}>
      {t("openConfirm")}
    </Button>
  </section>;
}
