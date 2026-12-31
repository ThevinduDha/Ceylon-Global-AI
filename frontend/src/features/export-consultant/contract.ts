import { z } from "zod";

import { productIdSchema } from "@/features/products/product-contract";
import { revisionSchema } from "@/features/products/product-edit-contract";
import { locales } from "@/i18n/locales";

export const QUESTION_LIMIT = 2000;
export const CONSULTANT_BODY_LIMIT = 16 * 1024;
const uuid = z.string().regex(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
// The API accepts the officially assigned ISO 3166-1 codes and the EU pilot scope.
const jurisdictions = new Set((
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ " +
  "CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET EU FI FJ FK FM FO FR " +
  "GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP " +
  "KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT " +
  "MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW " +
  "SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ " +
  "UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW"
).split(" "));
export const jurisdiction = z.string().refine((value) => jurisdictions.has(value));

export function questionLength(question: string) {
  return Array.from(question).length;
}

export function questionIssue(question: string) {
  if (questionLength(question) > QUESTION_LIMIT) return "tooLong";
  const visible = question.replace(/[\u200c\u200d]/gu, "");
  if (/[\p{Cc}\p{Cf}\p{Cs}]/u.test(visible.replace(/[\t\r\n]/gu, ""))) return "invalidQuestion";
  if (!visible.trim()) return "emptyQuestion";
}

export const consultantQuery = z.strictObject({
  question: z.string().refine((value) => !questionIssue(value)),
  response_language: z.enum(locales).optional(),
  target_jurisdiction: jurisdiction.optional(),
  product_context: z.strictObject({ product_id: productIdSchema, expected_revision: revisionSchema }).optional(),
  history_save_id: uuid.pipe(z.uuidv4()).optional(),
});

export const clarificationCodes = [
  "TARGET_JURISDICTION_REQUIRED", "CONFIRM_TARGET_JURISDICTION", "PRODUCT_MATERIAL_REQUIRED", "PRODUCT_USE_REQUIRED",
  "SALES_CONTEXT_REQUIRED", "PRODUCT_FACTS_CONFLICT", "PRODUCT_CATEGORY_REQUIRED", "REGULATION_REFERENCE_REQUIRED",
] as const;
export const limitationCodes = ["COVERAGE_GAP", "APPLICABILITY_UNCERTAIN", "SEMANTIC_UNAVAILABLE", "LEXICAL_UNAVAILABLE"] as const;
export const messageCodes = {
  clarification_required: "CLARIFICATION_REQUIRED",
  insufficient_evidence: "INSUFFICIENT_EVIDENCE",
  out_of_scope: "OUT_OF_SCOPE",
} as const;

export const predefinedResponse = z.strictObject({
  request_id: uuid,
  status: z.enum(Object.keys(messageCodes) as (keyof typeof messageCodes)[]),
  mode: z.literal("predefined"),
  language: z.enum(locales),
  target_jurisdiction: jurisdiction.nullable(),
  product_context: z.strictObject({ product_id: productIdSchema, revision: revisionSchema }).nullable(),
  retrieval: z.strictObject({ mode: z.enum(["hybrid", "semantic", "lexical", "none"]), policy_version: z.enum(["export-retrieval-v1", "export-retrieval-v2"]) }),
  message_code: z.enum(Object.values(messageCodes)),
  claims: z.tuple([]),
  next_steps: z.tuple([]),
  citations: z.tuple([]),
  limitations: z.array(z.enum(limitationCodes)).max(8),
  clarification: z.array(z.enum(clarificationCodes)).max(3),
  model: z.null(),
}).refine((value) => value.message_code === messageCodes[value.status] &&
  Boolean(value.clarification.length) === (value.status === "clarification_required") &&
  new Set(value.clarification).size === value.clarification.length &&
  new Set(value.limitations).size === value.limitations.length);

export const article1Response = z.strictObject({
  request_id: uuid, mode: z.enum(["local_generation", "hosted_generation"]), status: z.literal("answered"),
  language: z.enum(locales), target_jurisdiction: z.literal("EU"), product_context: z.null(),
  retrieval: z.strictObject({ mode: z.literal("lexical"), policy_version: z.literal("export-retrieval-v2") }),
  claims: z.tuple([z.strictObject({ text: z.string().min(1).max(480), citation_ids: z.tuple([z.literal("E1")]) })]),
  citations: z.tuple([z.strictObject({
    id: z.literal("E1"), title: z.string().min(1).max(512), edition: z.literal("02011R1007-20180215"),
    provision: z.literal("Article 1"), url: z.literal("https://eur-lex.europa.eu/eli/reg/2011/1007/2018-02-15/eng"),
    attribution: z.literal("European Union"), license_url: z.literal("https://creativecommons.org/licenses/by/4.0/"),
  })]),
  model: z.enum(["Qwen3.5-2B-Q4_K_M", "gemini-3.5-flash-lite"]),
}).refine(value => (value.mode === "hosted_generation") === (value.model === "gemini-3.5-flash-lite"));
export const consultationResponse = z.union([predefinedResponse, article1Response]);

export const upstreamStatuses = {
  AUTH_REQUIRED: 401, FORBIDDEN: 403, RESOURCE_NOT_FOUND: 404, METHOD_NOT_ALLOWED: 405,
  PROFILE_REQUIRED: 409, ONBOARDING_REQUIRED: 409, PRODUCT_VERSION_CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413, UNSUPPORTED_MEDIA_TYPE: 415, VALIDATION_ERROR: 422, QUERY_TOO_LONG: 422,
  RATE_LIMITED: 429, SERVICE_UNAVAILABLE: 503, RETRIEVAL_UNAVAILABLE: 503, GENERATION_UNAVAILABLE: 503,
} as const;
export const publicStatuses = { ...upstreamStatuses, MALFORMED_RESPONSE: 502, NETWORK_ERROR: 503 } as const;
const upstreamCode = z.enum(Object.keys(upstreamStatuses) as (keyof typeof upstreamStatuses)[]);
export const upstreamError = z.strictObject({ error: z.strictObject({
  code: upstreamCode, message: z.string().min(1).max(240), request_id: uuid,
}) });
export const publicError = z.strictObject({ error: z.strictObject({
  code: z.enum(Object.keys(publicStatuses) as (keyof typeof publicStatuses)[]),
}) });

export type ConsultantQuery = z.infer<typeof consultantQuery>;
export type PredefinedResponse = z.infer<typeof predefinedResponse>;
export type Article1Response = z.infer<typeof article1Response>;
export type ConsultantError = keyof typeof publicStatuses;

export function matchesQuery(result: PredefinedResponse | Article1Response, query: ConsultantQuery) {
  return (!query.response_language || result.language === query.response_language) &&
    (!query.target_jurisdiction || result.target_jurisdiction === query.target_jurisdiction) &&
    (query.product_context ? result.product_context?.product_id === query.product_context.product_id &&
      result.product_context.revision === query.product_context.expected_revision : result.product_context === null);
}
