
"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import type { ProductDetail } from "@/features/products/product-contract";
import { components, costInputs, currency, pricingRequest, quartiles, type Costs, type OwnerPrice, type Output, type Scope } from "./contract";
import { Details, EvidenceDetails, Field, Reasons, control, formatMoney, heading, panel, useMarketLabels } from "./presentation";
import { AnalysisStatus } from "./presentation";
import type { Analysis } from "./use-analysis";
import { PricingReport } from "./pricing-report";

type CostDraft = {
  currency: Costs["currency"];
  fee: string;
  kind: "" | "markup_on_cost" | "margin_on_price";
  target: string;
  states: Record<(typeof components)[number], "unknown" | "known" | "not_applicable">;
  amounts: Record<(typeof components)[number], string>;
};
const emptyAmounts: CostDraft["amounts"] = { production: "", packaging: "", seller_shipping: "", fixed_fees: "", other: "" };

function CostBreakdown({ inputs, total }: { inputs: Costs; total: string }) {
  const { t, code, locale } = useMarketLabels();
  const amount = Number(total);
  return <div className="rounded-md border bg-card p-3 sm:p-4">
    <h4 className="font-semibold">{t("costBreakdown")}</h4>
    <dl className="mt-3 space-y-3">
      {components.map((name) => {
        const item = inputs[name];
        if (item?.state !== "known") return null;
        const width = amount > 0 ? Math.min(100, Number(item.amount) / amount * 100) : 0;
        return <div key={name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1 text-sm">
          <dt>{code(name)}</dt><dd className="font-medium tabular-nums">{formatMoney(item.amount, inputs.currency, locale)}</dd>
          <div aria-hidden="true" className="col-span-full h-1.5 rounded-sm bg-secondary">
            <div className="h-full rounded-sm bg-chart-1" style={{ width: width + "%" }} />
          </div>
        </div>;
      })}
    </dl>
  </div>;
}

export function CostForm({ product, calculate, calculation, retry, comparison, comparisonData }: {
  product: ProductDetail; calculate: (costs: Costs) => void; calculation: Analysis<"pricing">; retry: () => void; comparison: ReactNode; comparisonData?: Output<"pricing">;
}) {
  const { t, code, locale } = useMarketLabels();
  const errorId = useId();
  const [invalid, setInvalid] = useState(false);
  const [showTarget, setShowTarget] = useState(false);
  const [submittedCosts, setSubmittedCosts] = useState<Costs>();
  const { control: fields, register, handleSubmit, getValues, setValue } = useForm<CostDraft>({
    defaultValues: { currency: product.currency ?? "LKR", fee: "", kind: "", target: "",
      states: { production: "unknown", packaging: "unknown", seller_shipping: "unknown", fixed_fees: "unknown", other: "unknown" },
      amounts: emptyAmounts },
  });
  function submit(draft: CostDraft) {
    if (calculation.pending) return;
    const costs = costInputs.safeParse({
      currency: draft.currency, offer_basis: "each",
      ...Object.fromEntries(components.map((name) => [name, draft.states[name] === "known"
        ? { state: "known", amount: draft.amounts[name].trim() } : { state: draft.states[name] }])),
      percentage_fee_rate: draft.fee.trim() || undefined,
      target: draft.kind ? { kind: draft.kind, rate: draft.target.trim() } : undefined,
    });
    setInvalid(!costs.success);
    if (costs.success) {
      setSubmittedCosts(costs.data);
      calculate(costs.data);
    }
  }
  const cost = calculation.data?.cost_guidance;
  return <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
    <section className={panel + " space-y-4"}>
      <div>
        <h3 className={heading}>{t("costTitle")}</h3>
        <p className="mt-1 text-sm/relaxed text-muted-foreground">{t("costHelp")}</p>
      </div>
      <form noValidate onSubmit={handleSubmit(submit)} className="space-y-4" aria-describedby={invalid ? errorId : undefined}>
        <Field label={t("costCurrency")}><select className={control} {...register("currency", {
          onChange: () => setValue("amounts", { ...emptyAmounts }),
        })}>
          {currency.options.map((unit) => <option key={unit}>{unit}</option>)}
        </select></Field>
        <p className="text-xs text-muted-foreground">{t("costCurrencyHelp")}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {components.map((name) => <Controller key={name} name={`states.${name}`} control={fields} render={({ field }) =>
            <div className="min-w-0 space-y-2 rounded-md border bg-field p-3">
              <Field label={code(name)}><select className={control} {...field}>
                <option value="unknown">{code("unknown")}</option><option value="known">{t("knownAmount")}</option>
                <option value="not_applicable">{code("not_applicable")}</option>
              </select></Field>
              {field.value === "known" && <Field label={t("amountFor", { name: code(name) })}>
                <input className={control} inputMode="decimal" maxLength={24} {...register(`amounts.${name}`)} />
              </Field>}
            </div>} />)}
          {product.production_cost !== null && product.currency && <div className="self-end">
            <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" type="button" onClick={() => {
              if (getValues("currency") !== product.currency) setValue("amounts", { ...emptyAmounts });
              setValue("currency", product.currency!);
              setValue("states.production", "known");
              setValue("amounts.production", product.production_cost!);
            }}>{t("confirmCost", { amount: formatMoney(product.production_cost, product.currency, locale) })}</Button>
          </div>}
        </div>
        <Field label={t("fee")}><input className={control} inputMode="decimal" {...register("fee")} maxLength={24} /></Field>
        <p className="text-xs text-muted-foreground">{t("rateHelp")}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("target")}><select className={control} {...register("kind", { onChange: (event) => setShowTarget(Boolean(event.target.value)) })}>
            <option value="">{t("noTarget")}</option><option value="markup_on_cost">{code("markup_on_cost")}</option>
            <option value="margin_on_price">{code("margin_on_price")}</option>
          </select></Field>
          {showTarget && <Field label={t("targetRate")}><input className={control} inputMode="decimal" {...register("target")} maxLength={24} /></Field>}
        </div>
        <p className="text-xs text-muted-foreground">{t("targetHelp")}</p>
        <Details title={t("target")}><p>{t("targetDefinitions")}</p></Details>
        {invalid && <p id={errorId} role="alert" className="text-sm text-destructive">{t("invalidCosts")}</p>}
        <Button type="submit" className="h-auto min-h-11 w-full whitespace-normal sm:w-auto" loading={calculation.pending}>{t("calculate")}</Button>
      </form>
    </section>
    <div className="min-w-0 space-y-4">
      <AnalysisStatus {...calculation} result={Boolean(cost)} retry={retry} />
      {cost && <section className={panel + " intelligence-context space-y-3"}>
        {submittedCosts && calculation.data && !calculation.pending && !invalid && <PricingReport product={product} data={calculation.data} costs={submittedCosts} comparison={comparisonData} />}
        <dl className="grid gap-2.5 min-[480px]:grid-cols-2">
          {[
            { name: t("breakEven"), value: cost.break_even_price, emphasis: cost.break_even_price !== null },
            { name: t("targetPrice"), value: cost.target_price, detail: cost.target_kind ? code(cost.target_kind) : undefined },
            { name: t("costTotal"), value: cost.cost_total },
          ].map(({ name, value, emphasis, detail }) =>
            <div key={name} className="intelligence-metric min-w-0" data-emphasis={emphasis || undefined}>
              <dt className="text-sm text-muted-foreground">{name}</dt>
              <dd className="mt-1 break-words text-xl">{formatMoney(value, cost.currency, locale)}</dd>
              {detail && <dd className="mt-1 text-xs text-muted-foreground">{detail}</dd>}
            </div>)}
        </dl>
        <p className="text-sm text-muted-foreground">{cost.currency ? cost.currency + " · " + t("each") + " · " : ""}{code("owner_cost_inputs")}</p>
        {cost.production_basis && <p className="text-sm">{code(cost.production_basis)}</p>}
        {submittedCosts && cost.status === "ok" && cost.cost_total !== null &&
          components.some((name) => submittedCosts[name]?.state === "known") &&
          <CostBreakdown inputs={submittedCosts} total={cost.cost_total} />}
        {cost.missing_components.length > 0 && <p className="text-sm">{t("missingCosts")} {cost.missing_components.map(code).join(" · ")}</p>}
        <Reasons values={cost.reasons} />
        <Details title={t("assumptions")}><Reasons values={[cost.rounding_policy, ...cost.assumptions]} /></Details>
        {calculation.data && cost.break_even_price !== null && <Details title={t("costComparison")}>
          <Reasons values={[calculation.data.positioning.cost_floor_vs_q3 ?? calculation.data.positioning.cost_floor_comparison_reason]} />
          <EvidenceDetails data={calculation.data} version={calculation.data.pricing_version} />
        </Details>}
      </section>}
      {comparison}
    </div>
  </div>;
}

type Summary = Output<"pricing">["asking_price_summary"];

export function FiveNumberSummary({ summary }: { summary: Summary }) {
  const { t, locale } = useMarketLabels();
  const values = quartiles.map((key) => summary[key]);
  if (summary.status !== "ok" || !summary.complete || values.some((value) => value === null)) return null;
  const amounts = values as string[];
  const scale = Math.max(...amounts.map((value) => value.split(".")[1]?.length ?? 0));
  const numbers = amounts.map((value) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole + fraction.padEnd(scale, "0"));
  });
  const spread = numbers[4] - numbers[0];
  const [minimum, lower, median, upper, maximum] = numbers.map((value) =>
    spread === BigInt(0) ? 200 : 16 + Number((value - numbers[0]) * BigInt(36_800) / spread) / 100);
  return <figure className="@container space-y-3 rounded-md border p-3 sm:p-4">
    <figcaption className="text-sm font-medium">{t("fiveNumbers")}</figcaption>
    <svg aria-hidden="true" viewBox="0 0 400 50" className="w-full text-chart-1">
      <line x1={minimum} x2={maximum} y1="25" y2="25" stroke="currentColor" strokeWidth="2" />
      <rect x={lower} y="13" width={upper - lower} height="24" rx="2" fill="var(--secondary)" stroke="currentColor" />
      {[minimum, median, maximum].map((x, index) =>
        <line key={index} x1={x} x2={x} y1={index === 1 ? 11 : 17} y2={index === 1 ? 39 : 33} stroke="currentColor" strokeWidth="2" />)}
    </svg>
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-3 @xs:grid-cols-3 @2xl:grid-cols-5">
      {quartiles.map((key) => <div key={key} className="min-w-0 wrap-anywhere">
        <dt className="text-sm/relaxed text-muted-foreground">{t("statistics." + key)}</dt>
        <dd className="mt-0.5 text-sm font-semibold tabular-nums">{formatMoney(summary[key], summary.currency, locale)}</dd>
      </div>)}
    </dl>
  </figure>;
}

export function AskingPrices({ data }: { data: Output<"pricing"> }) {
  const { t, code, number, formatDate } = useMarketLabels();
  const summary = data.asking_price_summary;
  const position = data.positioning;
  return <div className="space-y-4">
    <p className="text-sm font-medium">{t("modes." + summary.evidence_mode)} · {summary.currency} · {t("each")}</p>
    <dl className="grid gap-2 sm:grid-cols-2">
      <div><dt className="text-sm text-muted-foreground">{t("sampleCount")}</dt><dd>{summary.complete ? "" : "≥ "}{number.format(summary.sample_count)}</dd></div>
      <div><dt className="text-sm text-muted-foreground">{t("minimumSample")}</dt><dd>{number.format(summary.minimum_sample_count)}</dd></div>
    </dl>
    <FiveNumberSummary summary={summary} />
    <Reasons values={summary.reasons} />
    <p className="text-sm">{t("taxBasis")} {code("tax_" + summary.tax_basis)} · {t("condition")} {summary.condition ? code("condition_" + summary.condition) : "—"}</p>
    <div className="space-y-2 border-t pt-3">
      <h4 className="font-semibold">{t("positioning")}</h4>
      <p className="text-sm">{code(position.position ?? position.status)}</p>
      <Reasons values={position.reasons} />
    </div>
    <Details title={t("askingMethod")}>
      <p>{t("observationWindow")} · {formatDate(summary.first_observed_at)} – {formatDate(summary.last_observed_at)}</p>
      <Reasons values={[summary.price_basis, summary.quantile_method, summary.rounding_policy, "shipping_excluded", ...summary.limitations]} />
    </Details>
    <EvidenceDetails data={data} version={data.pricing_version} />
  </div>;
}

export function AskingPriceForm({ product, apply, value, compareNew, scope }: {
  product: ProductDetail; apply: (price: OwnerPrice | undefined, compareNew: boolean) => void;
  value?: OwnerPrice; compareNew: boolean; scope: Scope;
}) {
  const { t, locale } = useMarketLabels();
  const [amount, setAmount] = useState(value?.amount ?? "");
  const [unit, setUnit] = useState<OwnerPrice["currency"]>(value?.currency ?? product.currency ?? "LKR");
  const [tax, setTax] = useState<"" | OwnerPrice["tax_basis"]>(value?.tax_basis ?? "");
  const [condition, setCondition] = useState(compareNew);
  const [invalid, setInvalid] = useState(false);
  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = pricingRequest.safeParse({
      ...scope, comparison_condition: condition ? "new" : undefined,
      owner_asking_price: amount.trim() ? { amount: amount.trim(), currency: unit, offer_basis: "each", tax_basis: tax, condition: condition ? "new" : undefined } : undefined,
    });
    setInvalid(!parsed.success);
    if (parsed.success) apply(parsed.data.owner_asking_price, condition);
  }
  return <Details title={t("ownerPrice")}>
    <form onSubmit={submit} className="space-y-3">
      <p>{t("ownerPriceHelp")}</p>
      <label className="flex min-h-11 items-center gap-2 text-foreground">
        <input type="checkbox" checked={condition} onChange={(event) => setCondition(event.target.checked)} className="size-4 accent-primary" />{t("confirmNew")}
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label={t("ownerPriceAmount")}><input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} className={control} maxLength={24} /></Field>
        <Field label={t("currencyLabel")}><select value={unit} onChange={(event) => setUnit(currency.parse(event.target.value))} className={control}>
          {currency.options.map((code) => <option key={code}>{code}</option>)}
        </select></Field>
        <Field label={t("taxBasis")}><select value={tax} onChange={(event) => setTax(event.target.value as typeof tax)} className={control}>
          <option value="">{t("chooseTax")}</option><option value="included">{t("codes.tax_included")}</option>
          <option value="excluded">{t("codes.tax_excluded")}</option>
        </select></Field>
        {product.selling_price !== null && product.currency && <Button variant="outline" type="button" className="h-auto min-h-11 self-end whitespace-normal"
          onClick={() => { setAmount(product.selling_price!); setUnit(product.currency!); }}>
          {t("useAsking", { amount: formatMoney(product.selling_price, product.currency, locale) })}
        </Button>}
      </div>
      {invalid && <p role="alert" className="text-destructive">{t("invalidAsking")}</p>}
      <Button type="submit" variant="outline" className="min-h-11">{t("applyAsking")}</Button>
    </form>
  </Details>;
}
