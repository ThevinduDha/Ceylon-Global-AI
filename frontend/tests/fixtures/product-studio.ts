import type { ProductDetail } from "@/features/products/product-contract";
import type { Analysis, EmbeddingStatus } from "@/features/products/studio/studio-contract";

export const productId = "d700f0c5-13bb-456c-8b75-3827e802e389";
export const analysisId = "984e28d8-5740-49bb-8dbc-a02362807fb6";
export const attemptKey = "982cc838-a3b9-4686-a915-3ed460166840";
export const date = "2026-12-10T04:00:00Z";

const images = ["849b1fbb-be69-4616-872c-f0ef9f4eb710", "1b6f002d-bcc3-4bfd-872c-dfafc094d320"]
  .map((id, position) => ({ id, position, width: 480, height: 320, byte_size: 2048,
    content_type: "image/webp" as const, alt_text: "Study photo " + (position + 1), created_at: date }));
export const product: ProductDetail = {
  id: productId, name: "Fictional textile study", category: "accessory", craft_type: "batik", status: "draft",
  revision: 3, created_at: date, updated_at: date, primary_image: images[0], images,
  description: "Original catalogue description", materials: ["cotton"], colours: ["brown"], production_technique: null,
  length: null, width: null, height: null, dimension_unit: null, weight: null, weight_unit: null, selling_price: null,
  production_cost: null, currency: null, minimum_order_quantity: null, availability: null, lead_time_days: null,
};

const unknown = { value: null, basis: "unknown", reason_code: "insufficient_evidence" } as const;
const visible = { basis: "visible", reason_code: null } as const;
export const analysis: Analysis = {
  id: analysisId, product_id: productId, image_id: images[0].id, base_revision: 3, locale: "en", description_locale: null,
  state: "succeeded", review_state: "current", stale_reason: null, review_revision: 0, created_at: date,
  completed_at: date, confirmed_at: null, confirmed_revision: null, review_decisions: {}, confirmed_values: null,
  model: {
    provider: "local-openclip-hybrid", model_id: "clip", model_revision: "v1", prompt_version: "v1",
    schema_version: "v1", preprocessing_version: "v1",
  },
  suggestions: {
    category: { ...visible, value: "textile_fabric" }, colours: { ...visible, value: ["blue", "yellow"] },
    pattern: { ...visible, value: "Geometric" }, product_type: unknown, design_characteristics: unknown,
    visual_description: unknown, craft_type: unknown, production_technique: unknown, materials: unknown,
    image_quality: { status: "limited", flags: ["glare"] },
  },
  failure: null, allowed_actions: ["review", "confirm"],
};

export const missing: EmbeddingStatus = { status: "missing", product_revision: 3, embeddings: null };
export const current: EmbeddingStatus = {
  status: "current", product_revision: 4,
  embeddings: {
    product_id: productId, analysis_id: analysisId, image_id: images[0].id, product_revision: 4,
    profile: { id: "test", model_id: "clip", model_revision: "v1", weight_sha256: "digest", dimension: 512,
      preprocessing_version: "v1", text_version: "v1", runtime_version: "v1", normalization_version: "v1" },
    visual: { id: "32c6eb28-5c8a-46f7-b5d5-1e670f0b3ea2", created_at: date },
    text: { id: "dfdf4a6d-1f55-403d-a6b0-b63283573890", created_at: date },
  },
};
