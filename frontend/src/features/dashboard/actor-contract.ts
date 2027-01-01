import { z } from "zod";

import { dimensionWeights } from "@/features/export-readiness/contract";
import { tradeContextSchema } from "@/features/market-intelligence/contract";
import { publicImageSchema, showcaseSlugSchema } from "@/features/portfolio/portfolio-contract";
import { offerSchema } from "@/features/marketplace/contract";
import { categories, crafts, statuses } from "@/features/products/product-contract";

const count = z.number().int().nonnegative();
const date = z.iso.datetime({ offset: true });
const page = z.number().int().min(2).max(50).nullable();
const points = z.number().int().min(0).max(10000).nullable();
export const galleryKind = z.enum(["product", "artisan"]);
export const galleryCategory = z.enum(categories);
export const targetKey = z.union([showcaseSlugSchema, z.uuidv4()]);

export const artisanSummary = z.strictObject({
  catalogue: z.array(z.strictObject({ category: galleryCategory, status: z.enum(statuses), count })).max(categories.length * statuses.length),
  studio: z.array(z.strictObject({ state: z.enum(["running", "succeeded", "failed"]), created_at: date })).max(10),
  readiness: z.array(z.strictObject({ id: z.enum(Object.keys(dimensionWeights) as (keyof typeof dimensionWeights)[]),
    status: z.enum(["scored", "provisional", "withheld", "not_applicable"]), score_bp: points, coverage_bp: points })).max(6).nullable(),
  trade: tradeContextSchema.nullable(),
});

const galleryItem = z.strictObject({
  kind: galleryKind, target: targetKey, slug: showcaseSlugSchema, name: z.string().min(1).max(120),
  craft_type: z.enum(crafts).nullish(), offer: offerSchema.nullish(),
  business_name: z.string().min(1).max(100), category: galleryCategory.nullable(), image: publicImageSchema, has_contact: z.boolean(), saved: z.boolean(),
}).refine((item) => item.kind === "artisan" ? item.target === item.slug && item.category === null
  : z.uuidv4().safeParse(item.target).success && item.category !== null);
export const galleryPage = z.strictObject({ items: z.array(galleryItem).max(12), next_page: page });
export const savedPage = z.strictObject({ items: z.array(z.strictObject({ kind: galleryKind, target: targetKey, item: galleryItem.nullable() })
  .refine(({ kind, target, item }) => !item || (item.kind === kind && item.target === target && item.saved))).max(12), next_page: page });

export const operatorSummary = z.strictObject({
  as_of: date,
  sources: z.array(z.strictObject({ code: z.string(), name: z.string(), kind: z.enum(["marketplace", "trade", "knowledge", "synthetic"]),
    permission: z.enum(["verified", "pending", "restricted"]), eligible: z.boolean(), last_completed: date.nullable() })).max(100),
  ingestion: z.array(z.strictObject({ source: z.string(), kind: z.enum(["inspection", "market", "trade", "knowledge", "validation"]),
    status: z.enum(["running", "succeeded", "partial", "failed"]), synthetic: z.boolean(), started_at: date, accepted: count,
    rejected: count, quarantined: count })).max(20),
  quality: z.array(z.strictObject({ outcome: z.enum(["accepted", "rejected", "quarantined", "warning"]), synthetic: z.boolean(), count })).max(8),
  market: z.array(z.strictObject({ synthetic: z.boolean(), observations: count, complete: count })).max(2),
  knowledge: z.array(z.strictObject({ jurisdiction: z.string(), language: z.string(), documents: count, chunks: count })).max(100),
  trade: z.strictObject({ rows: count, available: count, last_retrieved: date.nullable() }),
  vision: z.enum(["disabled", "cpu-v5", "legacy-cu126", "gemini"]),
  consultant: z.enum(["disabled", "deterministic", "local-qwen", "gemini"]),
  portfolio: z.enum(["disabled", "local-qwen", "gemini"]).default("disabled"), api: z.literal("responding"),
});

export type ArtisanSummary = z.infer<typeof artisanSummary>;
export type OperatorSummary = z.infer<typeof operatorSummary>;
export type GalleryItem = z.infer<typeof galleryItem>;
export type SavedItem = z.infer<typeof savedPage>["items"][number];
