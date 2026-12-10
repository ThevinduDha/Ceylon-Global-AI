import type { Output, Scope } from "../../src/features/market-intelligence/contract";
import { date, productId } from "./product-studio";

export const scope: Scope = {
  expected_revision: 3, evidence_mode: "observed", target_market: "USA", currency: "USD", offer_basis: "each",
};

const source = { source_code: "browser-fixture", attribution: "Controlled fictional source", permission_revision: "test-v1" };
const noEvidence = { code: "no_authorized_evidence" };

export function availability(input: Scope, id = productId): Output<"availability"> {
  const demo = input.evidence_mode === "synthetic_demo";
  return {
    product_id: id, product_revision: input.expected_revision, category: "accessory", evidence_mode: input.evidence_mode,
    target_market: input.target_market, currency: input.currency, offer_basis: input.offer_basis,
    comparison_type: input.comparison_type ?? "batik_scarf",
    comparison_type_origin: input.comparison_type ? "owner_selected" : "current_confirmation",
    status: demo ? "ok" : "insufficient_evidence", reasons: demo ? [] : [noEvidence],
    limitations: demo ? ["synthetic_demonstration_only"] : ["asking_prices_only"],
    config_version: "fixture-policy", taxonomy_version: "fixture-taxonomy",
    coverage: { eligible_listing_count: demo ? 6 : 0, priced_comparable_count: demo ? 5 : 0, source_count: demo ? 1 : 0,
      first_observed_at: demo ? date : null, last_observed_at: demo ? date : null, observations_as_of: date,
      reference_date: "2026-12-10", rights_checked_at: date, window_days: 90, complete: true, exclusions: {} },
    sources: demo ? [{ ...source, observation_count: 6 }] : [], missing_product_criteria: [],
    modalities: { structured: demo ? { status: "available" } : { status: "unavailable", reason: "no_eligible_observations" },
      text: { status: "unavailable", reason: "text_embedding_missing" },
      visual: { status: "unavailable", reason: "visual_embedding_missing" } },
    asking_price_cohort: demo ? { status: "available" } : { status: "unavailable", reason: "insufficient_comparables" },
    price_groups: [],
  };
}

export function matches(input: Scope, id = productId): Output<"matches"> {
  const base = availability(input, id);
  return { ...base, ranking_version: "market-ranking-v1", display_limit: 10, display_truncated: false,
    groups: input.evidence_mode === "observed" ? [] : [{
      compared_fields: ["materials", "colours"], modalities: ["structured"], signal_group: "structured_only", pricing_status: "quoted",
      items: [{
        listing_id: "576a6fb5-c2fc-40dc-bedc-f4ee27fca83e", rank_in_group: 1, title: "Fictional woven scarf",
        comparison_type: "batik_scarf", evidence_mode: input.evidence_mode, observed_at: date,
        observation_age_days: 0, freshness: "recent", source,
        asking_offer: { amount: "30.00", currency: input.currency, offer_basis: "each", tax_included: null, offer_kind: "fixed" },
        price_comparable: true, ranking_score: 0.625,
        explanation: { comparable_field_count: 2, minimum_comparable_fields: 2, effective_weights: { structured: 1 },
          modality_values: { structured: 0.625 },
          excluded_signals: [{ code: "visual_embedding_missing" }, { code: "future_fixture_reason" }],
          attributes: [{ field: "materials", outcome: "matched", artisan_values: ["cotton"], candidate_values: ["cotton"] }] },
      }],
    }],
  };
}

export function pricing(input: Scope, id = productId): Output<"pricing"> {
  const base = availability(input, id);
  const demo = input.evidence_mode === "synthetic_demo";
  return { ...base, pricing_version: "market-pricing-v1",
    asking_price_summary: {
      status: base.status, evidence_mode: input.evidence_mode, sample_count: base.coverage.priced_comparable_count,
      complete: true, minimum_sample_count: 5, currency: input.currency, offer_basis: "each",
      quantile_method: "linear_n_minus_one", price_basis: "item_asking_price", shipping_included: false,
      rounding_policy: "half_even_currency_minor_unit", tax_basis: "unspecified", condition: "unspecified",
      first_observed_at: base.coverage.first_observed_at, last_observed_at: base.coverage.last_observed_at,
      sources: demo ? [{ ...source, observation_count: 5 }] : [], minimum: demo ? "20.00" : null, q1: demo ? "22.50" : null, median: demo ? "30.00" : null,
      q3: demo ? "40.75" : null, maximum: demo ? "41.00" : null, reasons: base.reasons, limitations: base.limitations,
    },
    cost_guidance: { origin: "owner_cost_inputs", status: "not_requested", currency: null, offer_basis: null,
      cost_total: null, percentage_fee_rate: null, break_even_price: null, target_kind: null, target_price: null,
      target_rate: null, rounding_policy: "ceiling_currency_minor_unit", production_basis: null, assumptions: [], missing_components: [], reasons: [] },
    positioning: { status: "not_requested", evidence_mode: input.evidence_mode, position: null, cost_floor_vs_q3: null,
      cost_floor_comparison_reason: null, reasons: [] },
  };
}

export function gaps(input: Scope & { comparison_market?: Output<"gaps">["comparison_market"];
  comparison_currency?: Output<"gaps">["comparison_currency"] }, id = productId): Output<"gaps"> {
  const base = availability(input, id);
  return { ...base, gap_version: "market-gap-v1", comparison_market: input.comparison_market ?? null,
    comparison_currency: input.comparison_currency ?? null, signals: [{
      finding_id: "test-catalogue", rule_code: "missing_catalogue_attributes", kind: "insufficient_evidence",
      status: "review", origin: "catalogue", evidence_mode: null, comparison_type: base.comparison_type, field: "pattern",
      attribute: null, known_value_coverage: null, metrics: [], evidence: null, comparison_evidence: null,
      explanation_code: "optional_attribute_comparison_input_missing", action_code: "confirm_pattern_if_known",
      unavailable_reason: null, limitations: ["optional_catalogue_input"],
    }, ...(input.evidence_mode === "synthetic_demo" ? [{
      finding_id: "test-attribute", rule_code: "attribute_differentiation", kind: "evidence" as const,
      status: "supported" as const, origin: "market_evidence" as const, evidence_mode: input.evidence_mode,
      comparison_type: base.comparison_type, field: "materials",
      attribute: { field: "materials", comparison: "individual_value" as const, values: ["cotton"] },
      known_value_coverage: "0.833333", metrics: [{ code: "attribute_frequency", value: "0", denominator: 5 }],
      evidence: { market: input.target_market, currency: input.currency, evidence_mode: input.evidence_mode, scope: "subtype" as const,
        coverage: base.coverage, sources: base.sources },
      comparison_evidence: null, explanation_code: "attribute_uncommon_in_sample", action_code: null,
      unavailable_reason: null, limitations: ["demand_unmeasured"],
    }] : [])],
  };
}
