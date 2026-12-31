import { isTextileProduct, type ProductDetail } from "../product-contract";
import type { Analysis, Decision, Decisions, EmbeddingStatus, ReviewField, ReviewValue, StudioError } from "./studio-contract";
import { reviewFields } from "./studio-contract";

export const catalogueFields = {
  category: "category", colours: "colours", craft_type: "craft_type", production_technique: "production_technique",
  materials: "materials", visual_description: "description",
} as const satisfies Partial<Record<ReviewField, keyof ProductDetail>>;

export function currentValue(product: ProductDetail, field: ReviewField): ReviewValue | null {
  const key = catalogueFields[field as keyof typeof catalogueFields];
  return key ? product[key] : null;
}

function canonicalValue(value: ReviewValue | null | undefined) {
  return Array.isArray(value) ? [...value].sort() : value;
}

function sameDecision(a: Decision | undefined, b: Decision | undefined) {
  if (a?.action !== b?.action) return false;
  if (a?.action === "correct" && b?.action === "correct") {
    return JSON.stringify(canonicalValue(a.value)) === JSON.stringify(canonicalValue(b.value));
  }
  return true;
}

export function sameReview(a: Decisions, b: Decisions) {
  return reviewFields.every((field) => sameDecision(a[field], b[field]));
}

export function mergeReview(base: Decisions, draft: Decisions, latest: Decisions): Decisions {
  const merged = { ...latest };
  for (const field of reviewFields) {
    if (sameDecision(base[field], draft[field])) continue;
    const revised = draft[field];
    if (revised) merged[field] = revised;
    else delete merged[field];
  }
  return merged;
}

export function confirmationRows(product: ProductDetail, analysis: Analysis) {
  return reviewFields.map((field) => {
    const decision = analysis.review_decisions[field];
    const before = currentValue(product, field);
    if (!decision) return { field, before, outcome: "unconfirmed" } as const;
    if (decision.action === "reject") return { field, before, outcome: "rejected" } as const;
    const after = decision.action === "correct" ? decision.value : analysis.suggestions?.[field].value;
    if (after == null) return { field, before, outcome: "unconfirmed" } as const;
    if (!(field in catalogueFields)) return { field, before, after, outcome: "recorded" } as const;
    const equal = JSON.stringify(canonicalValue(before)) === JSON.stringify(canonicalValue(after));
    return { field, before, after, outcome: equal ? "unchanged" : "changed" } as const;
  });
}

export function isCurrentReview(analysis: Analysis, product: ProductDetail) {
  return analysis.base_revision === product.revision && product.status !== "archived" &&
    analysis.review_state === "current" && product.images.some((image) => image.id === analysis.image_id);
}

export function matchesRecovery(analysis: Analysis, product: ProductDetail) {
  return analysis.product_id === product.id && product.status !== "archived" &&
    (analysis.confirmed_revision ?? analysis.base_revision) === product.revision &&
    product.images.some((image) => image.id === analysis.image_id);
}

export function analysisEligibility(product: ProductDetail, imageId: string | undefined, imageUnavailable: boolean) {
  if (product.status === "archived") return "archived";
  if (!isTextileProduct(product)) return "errors.outsidePilot";
  if (!product.images.length) return "noPhotos";
  if (!product.images.some((image) => image.id === imageId)) return "choosePhoto";
  if (imageUnavailable) return "photoUnavailable";
  return null;
}

const embeddedFields = ["category", "craft_type", "product_type", "pattern", "colours"] as const;
export function embeddingEligibility(product: ProductDetail, analysis: Analysis | null, status: EmbeddingStatus | null) {
  if (product.status === "archived") return "archived";
  if (!isTextileProduct(product)) return "errors.outsidePilot";
  if (status && status.product_revision !== product.revision) return "errors.productChanged";
  if (!analysis || analysis.review_state !== "confirmed" || analysis.confirmed_revision !== product.revision ||
    !product.images.some((image) => image.id === analysis.image_id)) {
    return "embeddingNeedsConfirmation";
  }
  if (["local-openclip-cpu-v5", "google-gemini"].includes(analysis.model.provider)) return "embeddingProfileUnverified";
  if (analysis.model.provider !== "local-openclip-hybrid") return "embeddingNeedsConfirmation";
  if (!embeddedFields.some((field) => analysis.confirmed_values?.[field]) ||
      (Array.isArray(analysis.confirmed_values?.colours?.value) && !analysis.confirmed_values.colours.value.length)) {
    return "errors.embeddingText";
  }
  return null;
}

export function studioErrorMessage({ error: { code }, uncertain }: StudioError) {
  if (uncertain) return "uncertain";
  switch (code) {
    case "AUTH_REQUIRED": return "auth";
    case "FORBIDDEN": return "forbidden";
    case "PROFILE_REQUIRED": case "ONBOARDING_REQUIRED": return "admission";
    case "RESOURCE_NOT_FOUND": return "missing";
    case "PRODUCT_VERSION_CONFLICT": case "ANALYSIS_STALE": return "productChanged";
    case "REVIEW_VERSION_CONFLICT": case "ANALYSIS_NOT_REVIEWABLE": return "reviewChanged";
    case "PRODUCT_NOT_EDITABLE": return "archived";
    case "ANALYSIS_OUTSIDE_PILOT": return "outsidePilot";
    case "IMAGE_NOT_READY": case "IMAGE_INVALID": case "PROVIDER_REFUSED": return "imageInvalid";
    case "IMAGE_UNAVAILABLE": return "imageUnavailable";
    case "PROCESSING_NOTICE_CHANGED": case "EXTERNAL_PROCESSING_CONSENT_REQUIRED": return "notice";
    case "IDEMPOTENCY_CONFLICT": return "replayConflict";
    case "REQUEST_IN_PROGRESS": case "RATE_LIMITED": case "PROVIDER_RATE_LIMITED": return "busy";
    case "ANALYSIS_TIMEOUT": case "ANALYSIS_INTERRUPTED": return "timeout";
    case "MODEL_OUTPUT_INVALID": return "invalidResult";
    case "EMBEDDING_TEXT_UNAVAILABLE": return "embeddingText";
    case "EMBEDDING_UNAVAILABLE": return "embeddingUnavailable";
    case "SERVICE_UNAVAILABLE": case "PROVIDER_UNAVAILABLE": return "unavailable";
    case "VALIDATION_ERROR": case "PAYLOAD_TOO_LARGE": case "UNSUPPORTED_MEDIA_TYPE": return "validation";
  }
}

export function requiresRefresh(issue: StudioError | null) {
  const code = issue?.error.code;
  return code === "PRODUCT_VERSION_CONFLICT" || code === "ANALYSIS_STALE" || code === "PRODUCT_NOT_EDITABLE" ||
    code === "IMAGE_NOT_READY" || code === "RESOURCE_NOT_FOUND";
}
