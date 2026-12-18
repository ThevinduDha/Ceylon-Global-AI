import { z } from "zod";
import { categories, crafts, productIdSchema } from "@/features/products/product-contract";
import { materials, revisionSchema } from "@/features/products/product-edit-contract";
import { locales } from "@/i18n/locales";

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

const hostname = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const reserved = new Set(["local", "internal", "localhost", "onion"]);
const nonProfile = new Set(["accounts", "direct", "explore", "help", "login", "p", "privacy",
  "reel", "reels", "share", "sharer", "stories", "terms", "watch"]);
const publicHost = (host: string) => host.length <= 253 && hostname.test(host) && !reserved.has(host.toLowerCase().split(".").at(-1) ?? "");

const emailSchema = z.string().trim().max(254).refine((value) => {
  const [local, domain, extra] = value.split("@");
  return extra === undefined && !!domain && local.length <= 64 && /^[A-Za-z0-9_+-]+(?:\.[A-Za-z0-9_+-]+)*$/.test(local) && publicHost(domain);
});

function linkSchema(platform?: "facebook.com" | "instagram.com") {
  return z.string().trim().max(400).refine((value) => {
    const parts = /^https:\/\/([A-Za-z0-9.-]+)(\/[A-Za-z0-9._~/-]*)?$/i.exec(value);
    if (!parts || !publicHost(parts[1])) return false;
    if (!platform) return true;
    const host = parts[1].toLowerCase();
    const path = parts[2] ?? "";
    return (host === platform || host === "www." + platform) &&
      /^\/[A-Za-z0-9_][A-Za-z0-9._-]{0,79}\/?$/.test(path) &&
      !nonProfile.has(path.slice(1).replace(/\/$/, "").toLowerCase());
  });
}

export const contactSchema = z.strictObject({
  email: emailSchema.nullish(), website: linkSchema().nullish(),
  facebook: linkSchema("facebook.com").nullish(), instagram: linkSchema("instagram.com").nullish(),
}).refine((contact) => Object.values(contact).some(Boolean));

export const descriptionRequest = z.strictObject({
  language: z.enum(locales), craft: z.enum(crafts), category: z.enum(categories).optional(),
  material: z.enum(materials).optional(), confirmed: z.literal(true),
});
export const descriptionResponse = z.strictObject({
  language: z.enum(locales),
  description: z.string().refine((value) => Array.from(value).length >= 1 && Array.from(value).length <= 480),
});

export const inputSchema = z.strictObject({
  title: copy(120), introduction: copy(1500, true), cover_image_id: productIdSchema.nullable(),
  items: z.array(itemSchema).max(portfolioLimit),
  contact: contactSchema.nullish(),
}).refine(({ items, cover_image_id }) =>
  new Set(items.map(({ product_id }) => product_id)).size === items.length &&
  (cover_image_id === null || items.some(({ image_id }) => image_id === cover_image_id)));

export const updateSchema = z.strictObject({ portfolio: inputSchema, expected_revision: revisionSchema });
export const showcaseSlugSchema = z.string().length(24).regex(/^artisan-[0-9a-f]{16}$/);
export const approvalTokenSchema = z.string().length(75).regex(/^[A-Za-z0-9_-]{75}$/);
export const portfolioRevisionSchema = z.strictObject({ expected_revision: revisionSchema });
export const publishSchema = portfolioRevisionSchema.extend({ approval_token: approvalTokenSchema });
export const discoverySchema = portfolioRevisionSchema.extend({ discoverable: z.boolean() });
export const portfolioSchema = inputSchema.safeExtend({
  id: productIdSchema, revision: revisionSchema, created_at: z.iso.datetime({ offset: true }),
  updated_at: z.iso.datetime({ offset: true }),
  publication: z.strictObject({
    slug: showcaseSlugSchema, published_at: z.iso.datetime({ offset: true }), has_unpublished_changes: z.boolean(),
    discoverable: z.boolean().optional(),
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
    contact: contactSchema.nullish(),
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

export const publicImageSchema = z.strictObject({
  asset_id: z.uuidv4(), width: z.number().int().min(1).max(1920), height: z.number().int().min(1).max(1920),
  alt_text: boundedText(0, 160).nullable(),
});
export const publicPortfolioSchema = z.strictObject({
  slug: showcaseSlugSchema, title: boundedText(1, 120), introduction: boundedText(1, 1500),
  business_name: boundedText(1, 100), cover_image: publicImageSchema,
  contact: contactSchema.nullish(),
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

export const directorySchema = z.strictObject({
  items: z.array(z.strictObject({
    slug: showcaseSlugSchema, business_name: boundedText(1, 100), introduction: boundedText(1, 240),
    cover_image: publicImageSchema,
    products: z.array(z.strictObject({ name: boundedText(1, 120), category: z.enum(categories) })).min(1).max(3),
    categories: z.array(z.enum(categories)).min(1).max(12),
    crafts: z.array(z.enum(crafts)).min(1).max(12),
  })).max(12),
  next_page: z.number().int().min(2).max(50).nullable(),
});

export type PublicPortfolio = z.infer<typeof publicPortfolioSchema>;
export type PublicImage = z.infer<typeof publicImageSchema>;
export type Portfolio = z.infer<typeof portfolioSchema>;
export type PortfolioInput = z.infer<typeof inputSchema>;
export type PortfolioContact = z.infer<typeof contactSchema>;
export type PortfolioPreview = z.infer<typeof previewSchema>;
export type PortfolioImage = z.infer<typeof imageSchema>;
export type PortfolioChoice = {
  id: string; name: string; category: (typeof categories)[number];
  images: { id: string; alt_text: string | null }[];
};

export function showcasePieceId(asset: string) {
  return "showcase-piece-" + asset;
}

export function showcaseHref(slug: string, asset?: string) {
  return "/showcase/" + slug + (asset ? "#" + showcasePieceId(asset) : "");
}

export function showcaseImageHref(slug: string, asset: string) {
  return "/api/public/portfolios/" + slug + "/images/" + asset;
}

export function portfolioInput(draft: Portfolio): PortfolioInput {
  return { title: draft.title, introduction: draft.introduction, cover_image_id: draft.cover_image_id, items: draft.items,
    ...(draft.contact && { contact: draft.contact }) };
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
