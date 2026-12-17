import { z } from "zod";
import { jurisdiction } from "@/features/export-consultant/contract";
import { productIdSchema } from "@/features/products/product-contract";
import { revisionSchema } from "@/features/products/product-edit-contract";

export const BODY_LIMIT = 4096;
export const RESPONSE_LIMIT = 64 * 1024;
export const dimensionWeights = { business: 20, product: 25, fulfilment: 20, finance: 15, market: 10, documentation: 10 } as const;
const dimensionId = z.enum(["business", "product", "fulfilment", "finance", "market", "documentation"]);
export const criterionIds = ["BUS_PROFILE", "BUS_CHANNEL", "BUS_STAGE", "PRD_ACTIVE", "PRD_DESCRIPTION", "PRD_MATERIAL", "PRD_TECHNIQUE",
  "FUL_OFFER", "FUL_MOQ", "FUL_MAKE_TIME", "FIN_PRICE", "FIN_COST", "FIN_COST_COVER", "MKT_EXPERIENCE", "MKT_INTENT",
  "DOC_ITEM_MEASURES", "DOC_PACK_PLAN", "DOC_INVENTORY"] as const;
const criterionId = z.enum(criterionIds);
const criterionPolicy = [
  ["business", 8], ["business", 6], ["business", 6], ["product", 8], ["product", 5], ["product", 8], ["product", 4],
  ["fulfilment", 8], ["fulfilment", 5], ["fulfilment", 7], ["finance", 6], ["finance", 6], ["finance", 3],
  ["market", 4], ["market", 6], ["documentation", 4], ["documentation", 3], ["documentation", 3],
] as const;
const responseIds = { product_id: productIdSchema, business_revision: revisionSchema, product_revision: revisionSchema };
const euMarkets = new Set(["EU", "DE", "FR"]);
const unique = (values: readonly unknown[]) => new Set(values).size === values.length;
const sorted = (values: string[]) => values.every((value, index) => index === 0 || values[index - 1] < value);
const utc = z.iso.datetime();

export const availabilitySchema = z.strictObject({
  ...responseIds, readiness_scope: z.enum(["pilot", "outside_supported_scope"]),
  market_options: z.array(z.strictObject({ jurisdiction, advertised_scope: z.enum(["limited_eu_pilot", "outside_supported_scope"]) })).max(10),
}).refine((value) => unique(value.market_options.map((row) => row.jurisdiction)) &&
  value.market_options.every((row) => (row.advertised_scope === "limited_eu_pilot") ===
    (value.readiness_scope === "pilot" && euMarkets.has(row.jurisdiction))));

export const assessmentRequest = z.strictObject({
  expected_business_revision: revisionSchema, expected_product_revision: revisionSchema, target_jurisdiction: jurisdiction.optional(),
});

const measureStatus = z.enum(["scored", "provisional", "withheld", "not_applicable"]);
const weight = z.number().int().min(0).max(100);
const basisPoints = z.number().int().min(0).max(10000).nullable();
const measure = z.strictObject({ status: measureStatus, applicable_weight: weight, met_weight: weight, resolved_weight: weight,
  score_bp: basisPoints, coverage_bp: basisPoints }).refine((row) => {
  const { applicable_weight: applicable, resolved_weight: resolved, met_weight: met, score_bp: score, coverage_bp: coverage, status } = row;
  if (met > resolved || resolved > applicable) return false;
  if (!applicable) return status === "not_applicable" && score === null && coverage === null;
  if (coverage === null || (score !== null && score > coverage)) return false;
  if (100 * resolved < 70 * applicable) return status === "withheld" && score === null;
  return score !== null && status === (resolved === applicable ? "scored" : "provisional");
});
const criterion = z.strictObject({
  id: criterionId, dimension: dimensionId, weight: weight.min(1),
  state: z.enum(["met", "not_met", "unknown", "not_applicable", "stale", "conflicting"]),
  evidence: z.enum(["system_verified", "owner_reported", "owner_confirmed", "independently_verified", "none"]),
  reasons: z.array(z.enum(["MISSING_FIELD", "PARTIAL_INPUT", "UNCONFIRMED_INPUT", "EVIDENCE_STALE", "SOURCE_CONFLICT",
    "PRECONDITION_MISSING", "FIELD_NOT_COLLECTED", "SCOPE_CONFIRMED_NOT_APPLICABLE", "RULE_NOT_MET", "DOCUMENTED_INPUT"])).max(4),
  message_key: z.string().max(160),
}).refine((row) => row.message_key === `export_readiness.criteria.${row.id}.${row.state}` && unique(row.reasons) &&
  (row.state !== "not_applicable" || (row.id === "FUL_MAKE_TIME" && row.evidence === "owner_reported" && row.reasons.includes("SCOPE_CONFIRMED_NOT_APPLICABLE"))));
const readiness = z.strictObject({
  status: z.enum([...measureStatus.options, "outside_supported_scope"]), measure: measure.nullable(),
  dimensions: z.array(z.strictObject({ id: dimensionId, measure })).max(6),
  criteria: z.array(criterion).max(18),
}).refine((row) => {
  if (row.status === "outside_supported_scope") return row.measure === null && !row.dimensions.length && !row.criteria.length;
  return row.status === row.measure?.status && row.dimensions.length === 6 && row.criteria.length === 18 &&
    row.dimensions.every((dimension, i) => dimension.id === dimensionId.options[i] && dimension.measure.applicable_weight <= dimensionWeights[dimension.id]) &&
    row.criteria.every((item, i) => item.id === criterionIds[i] && item.dimension === criterionPolicy[i][0] && item.weight === criterionPolicy[i][1]);
});

const ruleKey = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/);
const edition = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/);
const requirementSource = z.strictObject({
  source_key: edition, edition, locator: z.string().min(1).max(80).nullable(),
  reference_url: z.url({ protocol: /^https$/ }).regex(/^https:\/\/[^\s]+$/).max(512).nullable(),
  official_id: edition.optional(),
});
const requirement = z.strictObject({
  id: ruleKey, jurisdiction, state: z.enum(["documented_satisfied", "documented_not_satisfied", "insufficient_evidence",
    "applicability_unknown", "not_applicable", "outside_supported_scope"]),
  needed_evidence: z.array(ruleKey).max(8), missing_evidence: z.array(ruleKey).max(8),
  reasons: z.array(z.enum(["APPLICABILITY_UNRESOLVED", "EVIDENCE_MISSING", "EVIDENCE_CONFLICT", "EVIDENCE_STALE"])).max(4),
  provenance: requirementSource.nullable(),
  rule_version: edition.optional(),
  applicable_from: z.iso.date().optional(),
  supporting_sources: z.array(requirementSource).max(7).optional(),
  message_key: z.string().max(160),
}).refine((row) => row.message_key === `export_readiness.requirements.${row.id}.${row.state}` &&
  (!row.supporting_sources?.length || row.provenance !== null) &&
  unique(row.needed_evidence) && unique(row.missing_evidence) && unique(row.reasons) &&
  row.missing_evidence.every((key) => row.needed_evidence.includes(key)) &&
  (!row.state.startsWith("documented_") || (!row.missing_evidence.length && !row.reasons.length)));
const market = z.strictObject({
  jurisdiction, status: z.enum(["limited_assessment", "insufficient_evidence", "withheld", "outside_supported_scope"]), as_of: utc,
  reasons: z.array(z.enum(["LIMITED_EU_SCOPE", "SCOPE_UNSUPPORTED", "PRODUCT_SCOPE_UNSUPPORTED", "RIGHTS_UNCLEARED",
    "NO_APPROVED_RULES", "APPLICABILITY_UNRESOLVED", "EVIDENCE_MISSING"])).max(4),
  requirements: z.array(requirement).max(16),
}).refine((row) => unique(row.reasons) && sorted(row.requirements.map((item) => item.id)) &&
  (!row.requirements.length || (euMarkets.has(row.jurisdiction) && row.requirements.every((item) => item.jurisdiction === "EU") &&
    (row.status === "limited_assessment" || row.status === "insufficient_evidence"))) &&
  (row.status === "limited_assessment") === row.requirements.some((item) => item.state.startsWith("documented_") || item.state === "not_applicable"));

const source = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("criterion"), id: criterionId }),
  z.strictObject({ kind: z.literal("requirement"), id: ruleKey }),
  z.strictObject({ kind: z.literal("market_scope"), id: jurisdiction }),
]);
const actionId = z.string().regex(/^(readiness:[A-Z_]+:(collect|refresh|reconcile|improve)|requirement:[a-z][a-z0-9_]{0,63}:(verify|obtain)|market:verify-externally)$/);
const action = z.strictObject({
  id: actionId, source, related_sources: z.array(source).max(17), depends_on: z.array(actionId).max(8),
  kind: z.enum(["missing_information", "operational_gap", "documented_requirement_gap", "independent_verification", "unsupported_market"]),
  priority: z.enum(["first", "next", "later"]), message_key: z.string().max(160),
  destination: z.enum(["business_settings", "product_editor", "product_studio", "market_intelligence", "export_consultant"]).nullable(),
}).refine((row) => unique(row.depends_on) && !row.depends_on.includes(row.id) &&
  sorted(row.related_sources.map((item) => item.id)) &&
  row.related_sources.every((item) => item.kind === "criterion" && row.source.kind === item.kind && item.id !== row.source.id));

export const assessmentSchema = z.strictObject({
  ...responseIds, assessed_at: utc, policies: z.strictObject({
    readiness: z.literal("export-readiness-v1"), market: z.literal("export-requirements-v1"), actions: z.literal("export-actions-v1"),
  }), readiness, market: market.nullable(), actions: z.array(action).max(40),
}).refine((result) => {
  if (result.market && result.market.as_of !== result.assessed_at) return false;
  if (result.readiness.status === "outside_supported_scope" && result.market &&
    (result.market.status !== "outside_supported_scope" || !result.market.reasons.includes("PRODUCT_SCOPE_UNSUPPORTED"))) return false;
  const criteria = new Map(result.readiness.criteria.map((row) => [row.id, row]));
  const requirements = new Map(result.market?.requirements.map((row) => [row.id, row]));
  const seen = new Map<string, number>();
  const contributors = new Set<string>();
  return result.actions.every((row) => {
    const { source, id, related_sources, message_key } = row;
    if (seen.has(id) || !row.depends_on.every((key, index, keys) => seen.has(key) && (!index || seen.get(keys[index - 1])! < seen.get(key)!))) return false;
    for (const item of [source, ...related_sources]) {
      const reference = `${item.kind}:${item.id}:${row.kind}`;
      if (contributors.has(reference)) return false;
      contributors.add(reference);
    }
    if (source.kind === "criterion") {
      const criterion = criteria.get(source.id);
      if (!criterion || criterion.state === "met" || criterion.state === "not_applicable" || !id.startsWith(`readiness:${source.id}:`)) return false;
      if (related_sources.length) {
        if (source.id !== "FIN_COST" || related_sources.length !== 1 || related_sources[0].id !== "FIN_PRICE" ||
          row.kind !== "missing_information" || criterion.state !== "unknown" || criteria.get("FIN_PRICE")?.state !== "unknown" ||
          message_key !== "export_readiness.actions.collect_price_and_cost") return false;
      } else if (message_key !== `export_readiness.recommendations.${source.id}.${criterion.state}`) return false;
    } else if (source.kind === "requirement") {
      const requirement = requirements.get(source.id);
      if (!requirement || !["documented_not_satisfied", "insufficient_evidence", "applicability_unknown"].includes(requirement.state) ||
        !id.startsWith(`requirement:${source.id}:`) || message_key !== `export_readiness.requirement_actions.${source.id}.${requirement.state}`) return false;
    } else {
      const market = result.market;
      if (!market || market.jurisdiction !== source.id || id !== "market:verify-externally" ||
        !(market.status === "withheld" || market.status === "outside_supported_scope" ||
          (market.status === "insufficient_evidence" && !market.requirements.length)) ||
        row.kind !== (market.status === "outside_supported_scope" ? "unsupported_market" : "independent_verification") ||
        message_key !== `export_readiness.market_actions.${market.status}`) return false;
    }
    seen.set(id, seen.size);
    return true;
  });
});

export const upstreamStatuses = {
  AUTH_REQUIRED: 401, FORBIDDEN: 403, RESOURCE_NOT_FOUND: 404, METHOD_NOT_ALLOWED: 405,
  PROFILE_REQUIRED: 409, ONBOARDING_REQUIRED: 409, BUSINESS_VERSION_CONFLICT: 409, PRODUCT_VERSION_CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413, UNSUPPORTED_MEDIA_TYPE: 415, VALIDATION_ERROR: 422, RATE_LIMITED: 429, SERVICE_UNAVAILABLE: 503,
} as const;
export const publicStatuses = { ...upstreamStatuses, MALFORMED_RESPONSE: 502, NETWORK_ERROR: 503 } as const;
export const upstreamError = z.strictObject({ error: z.strictObject({
  code: z.enum(upstreamStatusesKeys()), message: z.string().min(1).max(240), request_id: productIdSchema,
}) });
function upstreamStatusesKeys() { return Object.keys(upstreamStatuses) as (keyof typeof upstreamStatuses)[]; }
export const publicError = z.strictObject({ error: z.strictObject({ code: z.enum(Object.keys(publicStatuses) as ReadinessError[]) }) });

export type ReadinessError = keyof typeof publicStatuses;
export type Availability = z.infer<typeof availabilitySchema>;
export type AssessmentInput = z.infer<typeof assessmentRequest>;
export type Assessment = z.infer<typeof assessmentSchema>;
export type Action = z.infer<typeof action>;
export type Criterion = z.infer<typeof criterion>;
export type Measure = z.infer<typeof measure>;
export type Requirement = z.infer<typeof requirement>;

export function matchesAssessment(result: Assessment, id: string, input: AssessmentInput) {
  return result.product_id === id && result.business_revision === input.expected_business_revision &&
    result.product_revision === input.expected_product_revision && (result.market?.jurisdiction ?? undefined) === input.target_jurisdiction;
}
