
import { z } from "zod";

import { categories, productIdSchema } from "@/features/products/product-contract";
import { revisionSchema } from "@/features/products/product-edit-contract";

export const nativeCurrency = { USA: "USD", GBR: "GBP", DEU: "EUR", FRA: "EUR", AUS: "AUD" } as const;
export const markets = ["USA", "GBR", "DEU", "FRA", "AUS"] as const;
export const market = z.enum(markets);
export function marketDestination(value: unknown) {
  return market.safeParse(value).data;
}

export function destinationQuery(destination: Market | undefined) {
  return destination ? "?destination=" + destination : "";
}
export const currency = z.enum(["AUD", "EUR", "GBP", "USD", "LKR"]);
const basis = z.literal("each");
const mode = z.enum(["observed", "synthetic_demo"]);
export const subtypes = {
  batik_scarf: "accessory", batik_clothing: "apparel", textile_bag: "accessory",
  cushion_cover: "home_textile", table_textile: "home_textile",
} as const;
const subtype = z.enum(subtypesKeys());
function subtypesKeys() {
  return Object.keys(subtypes) as (keyof typeof subtypes)[];
}

export const scopeSchema = z.strictObject({
  expected_revision: revisionSchema, evidence_mode: mode, target_market: market,
  currency, offer_basis: basis, comparison_type: subtype.optional(),
});
export const matchRequest = scopeSchema.extend({
  limit: z.number().int().min(1).max(25).optional(),
  signal_policy: z.enum(["available", "require_hybrid"]).optional(),
});
export const moneyInput = z.string().regex(/^(0|[1-9][0-9]{0,14})(\.[0-9]{1,8})?$/)
  .refine((value) => !/^999999999999999\.\d*[1-9]/.test(value));
const rate = moneyInput.refine((value) => /^0(?:\.|$)/.test(value));
const costComponent = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("known"), amount: moneyInput }),
  z.strictObject({ state: z.enum(["unknown", "not_applicable"]) }),
]);
export const components = ["production", "packaging", "seller_shipping", "fixed_fees", "other"] as const;
const target = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("markup_on_cost"), rate: moneyInput }),
  z.strictObject({ kind: z.literal("margin_on_price"), rate }),
]);
function rateUnits(value: string) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(8, "0"));
}

export const costInputs = z.strictObject({
  currency, offer_basis: basis, production: costComponent.optional(), packaging: costComponent.optional(),
  seller_shipping: costComponent.optional(), fixed_fees: costComponent.optional(), other: costComponent.optional(),
  percentage_fee_rate: rate.optional(), target: target.optional(),
}).refine(({ target, percentage_fee_rate }) => target?.kind !== "margin_on_price" || percentage_fee_rate === undefined ||
  rateUnits(target.rate) + rateUnits(percentage_fee_rate) < BigInt(100_000_000));
const ownerPrice = z.strictObject({
  amount: moneyInput, currency, offer_basis: basis, tax_basis: z.enum(["included", "excluded"]), condition: z.literal("new"),
});
const positioningInputs = { owner_asking_price: ownerPrice.optional(), comparison_condition: z.literal("new").optional() };
export const pricingRequest = scopeSchema.extend({ ...positioningInputs, costs: costInputs.optional() });
export const gapRequest = scopeSchema.extend({
  ...positioningInputs, comparison_market: market.optional(), comparison_currency: currency.optional(),
}).refine((value) => !value.comparison_market ? !value.comparison_currency :
  value.comparison_market !== value.target_market && value.comparison_currency !== undefined);

const instant = z.iso.datetime({ offset: true });
const decimal = z.string().regex(/^-?\d+(?:\.\d+)?$/);
const count = z.number().int().nonnegative();
const score = z.number().min(0).max(1);
const reason = z.object({ code: z.string(), field: z.string().nullish() });
const strings = z.array(z.string());
const source = z.object({ source_code: z.string(), attribution: z.string(), permission_revision: z.string() });
const sources = z.array(source.extend({ observation_count: count }));
const coverage = z.object({
  eligible_listing_count: count, priced_comparable_count: count, source_count: count,
  first_observed_at: instant.nullable(), last_observed_at: instant.nullable(), observations_as_of: instant,
  reference_date: z.iso.date(), rights_checked_at: instant.nullable(), window_days: count,
  complete: z.boolean(), exclusions: z.record(z.string(), count),
});
const result = z.object({
  product_id: productIdSchema, product_revision: revisionSchema, category: z.enum(categories),
  evidence_mode: mode, target_market: market, currency, offer_basis: basis, comparison_type: subtype.nullable(),
  comparison_type_origin: z.enum(["owner_selected", "current_confirmation", "unknown"]),
  status: z.enum(["ok", "partial", "insufficient_evidence", "missing_product_information"]),
  reasons: z.array(reason), limitations: strings, config_version: z.string(), taxonomy_version: z.string(),
  coverage, sources, missing_product_criteria: strings,
});
const availability = z.object({ status: z.enum(["available", "unavailable"]), reason: z.string().nullish() });
export const signals = ["structured", "text", "visual"] as const;
const signal = z.enum(signals);
const modalities = z.object({ structured: availability, text: availability, visual: availability });
export const tradeIndicators = ["BM.GSR.MRCH.CD", "BX.GSR.MRCH.CD", "NE.TRD.GNFS.ZS"] as const;
export const tradeContextSchema = z.object({ kind: z.literal("aggregate_trade"), observations: z.array(z.object({
  indicator_code: z.enum(tradeIndicators), economy_code: market, reporting_year: z.number().int().min(2021).max(2025),
  unit: z.enum(["current_usd", "percent_of_gdp"]), observed_value: decimal.nullable(), observation_status: z.enum(["observed", "missing"]),
  retrieved_at: instant, source_revision: z.string(), attribution: z.string(),
})).max(15) });
const availabilityResponse = result.extend({
  modalities, asking_price_cohort: availability,
  price_groups: z.array(z.object({ currency, offer_basis: basis, priced_comparable_count: count })),
  trade_context: tradeContextSchema.nullish(),
}).refine((data) => {
  if (!data.trade_context) return true;
  const { observations } = data.trade_context;
  return data.evidence_mode === "observed" && observations.every((row) =>
    row.economy_code === data.target_market && (row.observed_value === null) === (row.observation_status === "missing") &&
    row.unit === (row.indicator_code === "NE.TRD.GNFS.ZS" ? "percent_of_gdp" : "current_usd")) &&
    new Set(observations.map((row) => row.indicator_code + row.reporting_year)).size === observations.length;
});
const quote = z.object({ amount: decimal, currency, offer_basis: basis, tax_included: z.boolean().nullable(), offer_kind: z.string() });
const matchResponse = result.extend({
  modalities, ranking_version: z.literal("market-ranking-v1"), display_limit: count, display_truncated: z.boolean(),
  groups: z.array(z.object({
    compared_fields: strings, modalities: z.array(signal), signal_group: z.string(), pricing_status: z.string(),
    items: z.array(z.object({
      listing_id: productIdSchema, rank_in_group: count.nullable(), title: z.string(), comparison_type: subtype,
      evidence_mode: mode, observed_at: instant, observation_age_days: count, freshness: z.string(), source,
      asking_offer: quote.nullable(), price_comparable: z.boolean(), price_exclusion: z.string().nullish(), ranking_score: score.nullable(),
      explanation: z.object({
        comparable_field_count: count, minimum_comparable_fields: count,
        effective_weights: z.partialRecord(signal, score), modality_values: z.partialRecord(signal, score),
        excluded_signals: z.array(reason), attributes: z.array(z.object({
          field: z.string(), outcome: z.string(), artisan_values: strings, candidate_values: strings,
        })),
      }),
    })),
  })),
});
export const quartiles = ["minimum", "q1", "median", "q3", "maximum"] as const;
const summary = z.object({
  status: z.string(), evidence_mode: mode, currency, offer_basis: basis, sample_count: count, minimum_sample_count: count,
  quantile_method: z.literal("linear_n_minus_one"), price_basis: z.literal("item_asking_price"),
  shipping_included: z.literal(false), rounding_policy: z.literal("half_even_currency_minor_unit"),
  complete: z.boolean(), tax_basis: z.string(), condition: z.string().nullable(), minimum: decimal.nullable(),
  q1: decimal.nullable(), median: decimal.nullable(), q3: decimal.nullable(), maximum: decimal.nullable(),
  first_observed_at: instant.nullable(), last_observed_at: instant.nullable(),
  sources, reasons: z.array(reason), limitations: strings,
});
const pricingResponse = result.extend({
  pricing_version: z.literal("market-pricing-v1"), asking_price_summary: summary,
  cost_guidance: z.object({
    origin: z.literal("owner_cost_inputs"), status: z.string(), currency: currency.nullable(), offer_basis: basis.nullable(),
    cost_total: decimal.nullable(), percentage_fee_rate: decimal.nullable(), break_even_price: decimal.nullable(),
    target_kind: z.enum(["markup_on_cost", "margin_on_price"]).nullable(), target_price: decimal.nullable(),
    target_rate: decimal.nullable(), rounding_policy: z.literal("ceiling_currency_minor_unit"),
    production_basis: z.string().nullable(), assumptions: strings, missing_components: strings, reasons: z.array(reason),
  }),
  positioning: z.object({
    evidence_mode: mode,
    status: z.string(), position: z.enum(["below_q1", "q1_to_q3", "above_q3"]).nullable(),
    cost_floor_vs_q3: z.string().nullable(), cost_floor_comparison_reason: z.string().nullable(), reasons: z.array(reason),
  }),
});
const gapEvidence = z.object({
  market, currency, evidence_mode: mode, scope: z.enum(["category", "subtype"]), coverage, sources,
});
const gapResponse = result.extend({
  gap_version: z.literal("market-gap-v1"), comparison_market: market.nullable(), comparison_currency: currency.nullable(),
  signals: z.array(z.object({
    finding_id: z.string(), rule_code: z.string(), status: z.enum(["supported", "unavailable", "review"]),
    kind: z.enum(["evidence", "inferred_opportunity", "insufficient_evidence"]),
    origin: z.enum(["market_evidence", "catalogue"]), evidence_mode: mode.nullable(),
    comparison_type: subtype.nullable(), field: z.string().nullable(),
    attribute: z.object({ field: z.string(), comparison: z.enum(["individual_value", "exact_combination"]), values: strings }).nullable(),
    known_value_coverage: decimal.nullable(),
    metrics: z.array(z.object({ code: z.string(), value: z.union([count, decimal]).nullable(), denominator: count.nullable() })),
    evidence: gapEvidence.nullable(), comparison_evidence: gapEvidence.nullable(),
    explanation_code: z.string(), action_code: z.string().nullable(), unavailable_reason: z.string().nullable(), limitations: strings,
  })),
});
export const operations = {
  availability: { method: "GET", request: scopeSchema, response: availabilityResponse },
  matches: { method: "POST", request: matchRequest, response: matchResponse.refine((data) =>
    data.groups.every((group) => group.items.every((item) => item.evidence_mode === data.evidence_mode))) },
  pricing: { method: "POST", request: pricingRequest, response: pricingResponse.refine((data) =>
    data.asking_price_summary.evidence_mode === data.evidence_mode && data.positioning.evidence_mode === data.evidence_mode &&
    data.asking_price_summary.currency === data.currency && data.asking_price_summary.offer_basis === data.offer_basis) },
  gaps: { method: "POST", request: gapRequest, response: gapResponse.refine((data) => data.signals.every((signal) =>
    (signal.origin === "catalogue" ? signal.evidence_mode === null && !signal.evidence && !signal.comparison_evidence
      : signal.evidence_mode === data.evidence_mode) &&
    (!signal.evidence || signal.evidence.evidence_mode === data.evidence_mode) &&
    (!signal.comparison_evidence || signal.comparison_evidence.evidence_mode === data.evidence_mode))) },
} as const;

export type Operation = keyof typeof operations;
export type Input<K extends Operation> = z.infer<(typeof operations)[K]["request"]>;
export type Output<K extends Operation> = z.infer<(typeof operations)[K]["response"]>;
export type Scope = Input<"availability">;
export type Currency = z.infer<typeof currency>;
export type Market = z.infer<typeof market>;
export type Costs = z.infer<typeof costInputs>;
export type OwnerPrice = z.infer<typeof ownerPrice>;

export function matchesScope(result: Output<Operation>, id: string, scope: Scope) {
  return result.product_id === id && result.product_revision === scope.expected_revision &&
    result.evidence_mode === scope.evidence_mode && result.target_market === scope.target_market &&
    result.currency === scope.currency && result.offer_basis === scope.offer_basis &&
    (!scope.comparison_type || result.comparison_type === scope.comparison_type) &&
    (!("gap_version" in result) || (result.comparison_market === (("comparison_market" in scope && scope.comparison_market) || null) &&
      result.comparison_currency === (("comparison_currency" in scope && scope.comparison_currency) || null)));
}

export function scopeQuery(scope: Scope) {
  const query = new URLSearchParams();
  for (const [field, value] of Object.entries(scope)) {
    if (value !== undefined) query.set(field, String(value));
  }
  return query;
}
