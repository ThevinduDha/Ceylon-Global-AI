import { assessmentSchema, availabilitySchema, criterionIds, type Assessment, type AssessmentInput, type Criterion } from "../../src/features/export-readiness/contract";
import { productId } from "./product-studio";

export const date = "2026-12-11T06:00:00Z";
export const requestId = "662c4a6c-80a9-4d20-a8ed-b3bf1cef12e2";
export const input = { expected_business_revision: 3, expected_product_revision: 5, target_jurisdiction: "EU" } satisfies AssessmentInput;
export const product = { id: productId, name: "Fictional batik scarf", revision: 5, category: "accessory" } as const;
export const alternate = { ...product, id: "49098f28-474d-4686-8544-61cc49779630", name: "Fictional woven bag", revision: 6 };

export function availability(id = productId, revision = 5) {
  return availabilitySchema.parse({
    product_id: id, product_revision: revision, business_revision: 3, readiness_scope: "pilot",
    market_options: [
      { jurisdiction: "EU", advertised_scope: "limited_eu_pilot" },
      { jurisdiction: "GB", advertised_scope: "outside_supported_scope" },
    ],
  });
}

const categories = [
  ["business", [8, 6, 6]], ["product", [8, 5, 8, 4]], ["fulfilment", [8, 5, 7]],
  ["finance", [6, 6, 3]], ["market", [4, 6]], ["documentation", [4, 3, 3]],
] as const;
const conditions: Partial<Record<Criterion["id"], [Criterion["state"], Criterion["reasons"][number]]>> = {
  PRD_ACTIVE: ["not_met", "RULE_NOT_MET"], PRD_DESCRIPTION: ["stale", "EVIDENCE_STALE"], PRD_MATERIAL: ["conflicting", "SOURCE_CONFLICT"],
  FUL_OFFER: ["unknown", "MISSING_FIELD"], FUL_MAKE_TIME: ["unknown", "PRECONDITION_MISSING"],
  FIN_COST: ["unknown", "MISSING_FIELD"], FIN_PRICE: ["unknown", "MISSING_FIELD"], FIN_COST_COVER: ["unknown", "PRECONDITION_MISSING"],
  DOC_PACK_PLAN: ["unknown", "FIELD_NOT_COLLECTED"], DOC_INVENTORY: ["unknown", "FIELD_NOT_COLLECTED"],
};

function sampleMeasure(rows: Criterion[]) {
  const sum = (keep: (row: Criterion) => boolean) => rows.filter(keep).reduce((value, row) => value + row.weight, 0);
  const applicable_weight = sum((row) => row.state !== "not_applicable");
  const met_weight = sum((row) => row.state === "met");
  const resolved_weight = sum((row) => row.state === "met" || row.state === "not_met");
  const held = 100 * resolved_weight < 70 * applicable_weight;
  return {
    applicable_weight, met_weight, resolved_weight, score_bp: held ? null : Math.round(10000 * met_weight / applicable_weight),
    coverage_bp: Math.round(10000 * resolved_weight / applicable_weight),
    status: held ? "withheld" : resolved_weight === applicable_weight ? "scored" : "provisional",
  };
}

export function assessment(query: AssessmentInput = input, id = productId, incomplete = false): Assessment {
  let pos = 0;
  const groups = categories.map(([dimension, weights]) => weights.map((weight): Criterion => {
    const id = criterionIds[pos++];
    const change = incomplete ? conditions[id] : id === "FUL_MAKE_TIME" ? ["not_applicable", "SCOPE_CONFIRMED_NOT_APPLICABLE"] as const
      : (id === "DOC_PACK_PLAN" || id === "DOC_INVENTORY") ? conditions[id] : undefined;
    const [state, reason] = change ?? ["met", "DOCUMENTED_INPUT"];
    return { id, dimension, weight, state, evidence: state === "met" || state === "not_applicable" ? "owner_reported" : "none",
      reasons: [reason], message_key: `export_readiness.criteria.${id}.${state}` };
  }));
  const criteria = groups.flat();
  const measure = sampleMeasure(criteria);
  const jurisdiction = query.target_jurisdiction;
  const marketStatus = jurisdiction === "EU" ? "withheld" : "outside_supported_scope";
  const market = jurisdiction ? { jurisdiction, status: marketStatus, as_of: date,
    reasons: jurisdiction === "EU" ? ["LIMITED_EU_SCOPE", "RIGHTS_UNCLEARED", "NO_APPROVED_RULES"] : ["SCOPE_UNSUPPORTED"], requirements: [] } : null;
  const offer = "readiness:FUL_OFFER:collect";
  return assessmentSchema.parse({
    product_id: id, business_revision: query.expected_business_revision, product_revision: query.expected_product_revision, assessed_at: date,
    policies: { readiness: "export-readiness-v1", market: "export-requirements-v1", actions: "export-actions-v1" },
    readiness: { status: measure.status, measure, dimensions: groups.map((rows) => ({ id: rows[0].dimension, measure: sampleMeasure(rows) })), criteria },
    market,
    actions: [
      ...(incomplete ? [
        { id: offer, source: { kind: "criterion", id: "FUL_OFFER" }, kind: "missing_information", priority: "next",
          related_sources: [], depends_on: [], message_key: "export_readiness.recommendations.FUL_OFFER.unknown", destination: "product_editor" },
        { id: "readiness:FUL_MAKE_TIME:collect", source: { kind: "criterion", id: "FUL_MAKE_TIME" }, kind: "missing_information", priority: "next",
          related_sources: [], depends_on: [offer], message_key: "export_readiness.recommendations.FUL_MAKE_TIME.unknown", destination: "product_editor" },
        { id: "readiness:FIN_COST:collect", source: { kind: "criterion", id: "FIN_COST" }, kind: "missing_information", priority: "next",
          related_sources: [{ kind: "criterion", id: "FIN_PRICE" }], depends_on: [], message_key: "export_readiness.actions.collect_price_and_cost", destination: "product_editor" },
      ] : []),
      ...(market ? [{ id: "market:verify-externally", source: { kind: "market_scope", id: jurisdiction }, kind: marketStatus === "withheld" ? "independent_verification" : "unsupported_market",
        priority: "later", related_sources: [], depends_on: [], message_key: `export_readiness.market_actions.${marketStatus}`, destination: null }] : []),
    ],
  });
}
