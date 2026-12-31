import { z } from "zod";

export const analysisConfigurationSchema = z.object({ enabled: z.boolean(), notice_version: z.string().nullable(), external: z.boolean() });
export type AnalysisConfiguration = z.infer<typeof analysisConfigurationSchema>;

import { locales } from "@/i18n/locales";
import { categories, crafts, productDetailSchema, productIdSchema } from "../product-contract";
import { colours, materials, revisionSchema, techniques } from "../product-edit-contract";

const productTypes = ["Scarf", "Garment", "Bag", "Cushion cover", "Table textile", "Fabric"] as const;
const patterns = ["Striped", "Floral", "Geometric", "Abstract", "Solid", "Checked"] as const;
const designCharacteristics = ["Contrasting border", "Repeating motif", "Fringed edge", "Visible folds"] as const;
// These are literal backend vocabulary values, including their original language.
export const descriptions = {
  en: ["The textile has a visible repeated pattern.", "The textile has a visible contrasting border."],
  si: ["රෙදිපිළියේ නැවත නැවත දිස්වන රටාවක් ඇත.", "රෙදිපිළියේ වෙනස් පැහැයකින් යුත් දාරයක් ඇත."],
  ta: ["துணியில் மீண்டும் தோன்றும் வடிவம் உள்ளது.", "துணியில் மாறுபட்ட நிறத்திலான ஓரம் உள்ளது."],
} as const;

export const reviewOptions = {
  category: categories, colours, pattern: patterns, product_type: productTypes,
  design_characteristics: designCharacteristics, visual_description: Object.values(descriptions).flat(),
  craft_type: crafts, production_technique: techniques, materials,
};
export type ReviewField = keyof typeof reviewOptions;
export const reviewFields = Object.keys(reviewOptions) as ReviewField[];
export const choiceLimits = { colours: 8, materials: 5 } as const;

const unique = (values: string[]) => new Set(values).size === values.length;
const colourValues = z.array(z.enum(colours)).max(choiceLimits.colours).refine(unique);
const materialValues = z.array(z.enum(materials)).max(choiceLimits.materials).refine(unique);
const reviewValues = {
  category: z.enum(categories), colours: colourValues, pattern: z.enum(patterns),
  product_type: z.enum(productTypes), design_characteristics: z.enum(designCharacteristics),
  visual_description: z.enum(reviewOptions.visual_description), craft_type: z.enum(crafts),
  production_technique: z.enum(techniques), materials: materialValues,
};
const reviewField = z.enum(reviewFields);
const reviewValue = z.union([z.string(), z.array(z.string())]);
export type ReviewValue = z.infer<typeof reviewValue>;
const decisionSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("accept") }),
  z.strictObject({ action: z.literal("reject") }),
  z.strictObject({ action: z.literal("correct"), value: reviewValue }),
]);
export type Decision = z.infer<typeof decisionSchema>;
const decisionsSchema = z.partialRecord(reviewField, decisionSchema).refine(
  (decisions) => reviewFields.every((field) => {
    const decision = decisions[field];
    return decision?.action !== "correct" || reviewValues[field].safeParse(decision.value).success;
  }),
);
export type Decisions = z.infer<typeof decisionsSchema>;

const version = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,99}$/);
const dateTime = z.iso.datetime({ offset: true });
const locale = z.enum(locales);
const reviewRevision = z.number().int().min(0).max(2_147_483_647);
export const analysisRequestSchema = z.strictObject({
  image_id: productIdSchema, expected_revision: revisionSchema, locale,
  processing_notice_version: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/),
  external_processing_accepted: z.boolean(),
});
export const reviewRequestSchema = z.strictObject({
  expected_review_revision: reviewRevision, decisions: decisionsSchema,
});
export const confirmRequestSchema = z.strictObject({
  expected_revision: revisionSchema, expected_review_revision: reviewRevision,
});
export const embeddingRequestSchema = z.strictObject({ analysis_id: productIdSchema, expected_revision: revisionSchema });

const reason = z.enum(["not_visible", "unclear_image", "insufficient_evidence"]);
function suggestion<T extends z.ZodType<ReviewValue>>(value: T, tentativeOnly = false) {
  return z.discriminatedUnion("basis", [
    z.strictObject({ value: z.null(), basis: z.literal("unknown"), reason_code: reason }),
    z.strictObject({
      value: value.refine((entry) => !Array.isArray(entry) || entry.length > 0),
      basis: tentativeOnly ? z.literal("tentative") : z.enum(["visible", "tentative"]),
      reason_code: z.null(),
    }),
  ]);
}

const qualityFlag = z.enum(["blur", "low_light", "occlusion", "glare", "framing"]);
const suggestionsSchema = z.strictObject({
  category: suggestion(reviewValues.category), colours: suggestion(colourValues), pattern: suggestion(reviewValues.pattern),
  product_type: suggestion(reviewValues.product_type),
  design_characteristics: suggestion(reviewValues.design_characteristics),
  visual_description: suggestion(reviewValues.visual_description),
  craft_type: suggestion(reviewValues.craft_type, true),
  production_technique: suggestion(reviewValues.production_technique, true),
  materials: suggestion(materialValues, true),
  image_quality: z.strictObject({
    status: z.enum(["usable", "limited", "unusable"]),
    flags: z.array(qualityFlag).max(5).refine(unique),
  }),
}).refine((result) => result.image_quality.status !== "unusable" ||
  reviewFields.every((field) => result[field].basis === "unknown"));

const failureCodes = [
  "IMAGE_UNAVAILABLE", "IMAGE_INVALID", "ANALYSIS_TIMEOUT", "ANALYSIS_INTERRUPTED", "PROVIDER_RATE_LIMITED",
  "PROVIDER_UNAVAILABLE", "PROVIDER_REFUSED", "MODEL_OUTPUT_INVALID", "ANALYSIS_STALE",
] as const;
const confirmedValueSchema = z.strictObject({
  value: reviewValue, basis: z.literal("human_confirmed"), source: z.enum(["suggestion", "user_provided"]),
});
const confirmedValuesSchema = z.partialRecord(reviewField, confirmedValueSchema).refine(
  (values) => reviewFields.every((field) => !values[field] || reviewValues[field].safeParse(values[field].value).success),
);

export const analysisSchema = z.strictObject({
  id: productIdSchema, product_id: productIdSchema, image_id: productIdSchema,
  base_revision: revisionSchema, locale, description_locale: locale.nullable(),
  state: z.enum(["running", "succeeded", "failed"]),
  review_state: z.enum(["unavailable", "current", "confirmed", "stale"]),
  stale_reason: z.enum(["product_archived", "image_not_ready", "product_changed", "model_changed"]).nullable(),
  review_revision: reviewRevision,
  created_at: dateTime, completed_at: dateTime.nullable(), confirmed_at: dateTime.nullable(),
  confirmed_revision: revisionSchema.nullable(),
  model: z.strictObject({
    provider: version, model_id: version, model_revision: version, prompt_version: version,
    schema_version: version, preprocessing_version: version,
  }),
  suggestions: suggestionsSchema.optional(),
  review_decisions: decisionsSchema,
  confirmed_values: confirmedValuesSchema.nullable(),
  failure: z.strictObject({ code: z.enum(failureCodes), retryable: z.boolean() }).nullable(),
  allowed_actions: z.array(z.enum(["review", "confirm", "retry"])).max(3),
}).refine((result) => (result.state === "succeeded") === Boolean(result.suggestions) &&
  (result.state === "failed") === Boolean(result.failure));

export const analysisRecoverySchema = z.strictObject({
  latest_analysis: analysisSchema.nullable(),
}).refine(({ latest_analysis: analysis }) => analysis === null || analysis.state === "running" ||
  (analysis.state === "succeeded" && (analysis.review_state === "current" || analysis.review_state === "confirmed")));

export const confirmationSchema = z.strictObject({ analysis: analysisSchema, product: productDetailSchema });
const embeddingReference = z.strictObject({ id: productIdSchema, created_at: dateTime });
export const embeddingSetSchema = z.strictObject({
  product_id: productIdSchema, product_revision: revisionSchema, analysis_id: productIdSchema, image_id: productIdSchema,
  profile: z.strictObject({
    id: version, model_id: version, model_revision: version, weight_sha256: version, dimension: z.literal(512),
    preprocessing_version: version, text_version: version, runtime_version: version, normalization_version: version,
  }),
  visual: embeddingReference, text: embeddingReference,
});
export const embeddingStatusSchema = z.strictObject({
  status: z.enum(["current", "missing", "stale"]), product_revision: revisionSchema,
  embeddings: embeddingSetSchema.nullable(),
}).refine((result) => result.status === "current"
  ? result.embeddings?.product_revision === result.product_revision
  : result.embeddings === null);

export const studioErrorCode = z.enum([
  ...failureCodes, "AUTH_REQUIRED", "FORBIDDEN", "PROFILE_REQUIRED", "ONBOARDING_REQUIRED", "RESOURCE_NOT_FOUND",
  "PRODUCT_VERSION_CONFLICT", "REVIEW_VERSION_CONFLICT", "PRODUCT_NOT_EDITABLE", "ANALYSIS_NOT_REVIEWABLE",
  "IMAGE_NOT_READY", "PROCESSING_NOTICE_CHANGED", "IDEMPOTENCY_CONFLICT", "REQUEST_IN_PROGRESS", "ANALYSIS_OUTSIDE_PILOT",
  "EMBEDDING_TEXT_UNAVAILABLE", "EXTERNAL_PROCESSING_CONSENT_REQUIRED", "EMBEDDING_UNAVAILABLE",
  "SERVICE_UNAVAILABLE", "VALIDATION_ERROR", "PAYLOAD_TOO_LARGE", "UNSUPPORTED_MEDIA_TYPE", "RATE_LIMITED",
]);
export const studioErrorSchema = z.object({
  error: z.object({ code: studioErrorCode, analysis_id: productIdSchema.optional() }),
  uncertain: z.literal(true).optional(),
});
export type StudioError = z.infer<typeof studioErrorSchema>;
export type Analysis = z.infer<typeof analysisSchema>;
export type EmbeddingStatus = z.infer<typeof embeddingStatusSchema>;
export type AnalysisRequest = z.infer<typeof analysisRequestSchema>;
export type ConfirmationRequest = z.infer<typeof confirmRequestSchema>;
