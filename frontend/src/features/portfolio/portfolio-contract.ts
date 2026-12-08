import { z } from "zod";
import { categories, crafts, productIdSchema } from "@/features/products/product-contract";
import { revisionSchema } from "@/features/products/product-edit-contract";

export const portfolioLimit = 12;
const itemSchema = z.strictObject({ product_id: productIdSchema, image_id: productIdSchema.nullable() });

function copy(limit: number, multiline = false) {
  return z.string().nullable().transform((value, ctx) => {
    if (value === null) return null;
    const normalized = value.normalize("NFC").replace(/\r\n?/g, "\n");
    const checked = multiline ? normalized.replace(/[\n\t]/g, "") : normalized;
    const trimmed = normalized.replace(/^[\p{White_Space}]+|[\p{White_Space}]+$/gu, "");
    if (/[\p{Cc}\p{Cs}]/u.test(checked) || (!multiline && /[\u2028\u2029]/u.test(checked)) || Array.from(trimmed).length > limit) {
      ctx.addIssue({ code: "custom", message: "VALIDATION_ERROR" });
      return z.NEVER;
    }
    return trimmed || null;
  });
}

export const inputSchema = z.strictObject({
  title: copy(120), introduction: copy(1500, true), cover_image_id: productIdSchema.nullable(),
  items: z.array(itemSchema).max(portfolioLimit),
}).refine(({ items, cover_image_id }) =>
  new Set(items.map(({ product_id }) => product_id)).size === items.length &&
  (cover_image_id === null || items.some(({ image_id }) => image_id === cover_image_id)));

export const updateSchema = z.strictObject({ portfolio: inputSchema, expected_revision: revisionSchema });
export const showcaseSlugSchema = z.string().length(24).regex(/^artisan-[0-9a-f]{16}$/);
export const approvalTokenSchema = z.string().length(75).regex(/^[A-Za-z0-9_-]{75}$/);
export const portfolioRevisionSchema = z.strictObject({ expected_revision: revisionSchema });
export const publishSchema = portfolioRevisionSchema.extend({ approval_token: approvalTokenSchema });
export const portfolioSchema = inputSchema.safeExtend({
  id: productIdSchema, revision: revisionSchema, created_at: z.iso.datetime({ offset: true }),
  updated_at: z.iso.datetime({ offset: true }),
  publication: z.strictObject({
    slug: showcaseSlugSchema, published_at: z.iso.datetime({ offset: true }), has_unpublished_changes: z.boolean(),
  }).nullable(),
});

const imageSchema = z.strictObject({
  product_id: productIdSchema, image_id: productIdSchema, width: z.number().int().positive(),
  height: z.number().int().positive(), alt_text: z.string().nullable(),
});
export const previewSchema = z.strictObject({
  revision: revisionSchema,
  candidate: z.strictObject({
    title: z.string().nullable(), introduction: z.string().nullable(), business_name: z.string(),
    cover_image: imageSchema.nullable(),
    items: z.array(z.strictObject({
      name: z.string(), description: z.string().nullable(), category: z.enum(categories),
      craft_type: z.enum(crafts), image: imageSchema.nullable(),
    })).max(portfolioLimit),
  }),
  issues: z.array(z.strictObject({
    code: z.enum(["TITLE_REQUIRED", "INTRODUCTION_REQUIRED", "PRODUCT_REQUIRED", "ITEM_IMAGE_REQUIRED", "COVER_REQUIRED"]),
    product_id: productIdSchema.nullable().optional(),
  })),
  approval_token: approvalTokenSchema.nullable(), expires_at: z.iso.datetime({ offset: true }).nullable(),
}).refine(({ issues, approval_token, expires_at }) => issues.length
  ? approval_token === null && expires_at === null
  : approval_token !== null && expires_at !== null);

function boundedText(minimum: number, maximum: number) {
  return z.string().refine((value) => {
    const length = Array.from(value).length;
    return length >= minimum && length <= maximum;
  });
}

const publicImageSchema = z.strictObject({
  asset_id: z.uuidv4(), width: z.number().int().min(1).max(1920), height: z.number().int().min(1).max(1920),
  alt_text: boundedText(0, 160).nullable(),
});
export const publicPortfolioSchema = z.strictObject({
  slug: showcaseSlugSchema, title: boundedText(1, 120), introduction: boundedText(1, 1500),
  business_name: boundedText(1, 100), cover_image: publicImageSchema,
  items: z.array(z.strictObject({
    name: boundedText(1, 120), description: boundedText(0, 2000).nullable(),
    category: z.enum(categories), craft_type: z.enum(crafts), image: publicImageSchema,
  })).min(1).max(portfolioLimit),
}).refine(({ cover_image, items }) => {
  const images = new Map(items.map(({ image }) => [image.asset_id, image]));
  const cover = images.get(cover_image.asset_id);
  return images.size === items.length && cover && cover.width === cover_image.width &&
    cover.height === cover_image.height && cover.alt_text === cover_image.alt_text;
});

export type PublicPortfolio = z.infer<typeof publicPortfolioSchema>;
export type PublicImage = z.infer<typeof publicImageSchema>;
export type Portfolio = z.infer<typeof portfolioSchema>;
export type PortfolioInput = z.infer<typeof inputSchema>;
export type PortfolioPreview = z.infer<typeof previewSchema>;
export type PortfolioImage = z.infer<typeof imageSchema>;
export type PortfolioChoice = {
  id: string; name: string; category: (typeof categories)[number];
  images: { id: string; alt_text: string | null }[];
};

export function showcaseHref(slug: string) {
  return "/showcase/" + slug;
}

export function showcaseImageHref(slug: string, asset: string) {
  return "/api/public/portfolios/" + slug + "/images/" + asset;
}

export function portfolioInput(draft: Portfolio): PortfolioInput {
  return { title: draft.title, introduction: draft.introduction, cover_image_id: draft.cover_image_id, items: draft.items };
}

export function moveItem(input: PortfolioInput, from: number, to: number) {
  const items = [...input.items];
  const [item] = items.splice(from, 1);
  items.splice(to, 0, item);
  return { ...input, items };
}

export function chooseImage(input: PortfolioInput, product: string, image: string | null) {
  const previous = input.items.find((item) => item.product_id === product)?.image_id;
  const cover = input.cover_image_id === previous && previous !== image ? null : input.cover_image_id;
  return { ...input, cover_image_id: cover, items: input.items.map((item) =>
    item.product_id === product ? { ...item, image_id: image } : item) };
}

export function removeItem(input: PortfolioInput, product: string) {
  const next = chooseImage(input, product, null);
  return { ...next, items: next.items.filter((item) => item.product_id !== product) };
}
