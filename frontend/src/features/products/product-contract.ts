import { z } from "zod";

export const textileCategories = ["textile_fabric", "apparel", "accessory", "home_textile", "other_textile"] as const;
export const categories = [...textileCategories, "woodcraft", "ceramics_pottery", "jewellery", "basketry",
  "coconut_shell_craft", "traditional_handicraft", "other_handmade", "brass_metalwork", "lacework", "mask_making", "spices", "tea", "herbal_ayurvedic", "reed_rattan_bamboo"] as const;
export const textileCrafts = ["batik", "handloom", "other_handmade_textile"] as const;
export const crafts = [...textileCrafts, "wood_carving", "pottery", "ceramics", "jewellery_making",
  "basket_weaving", "coconut_shell_crafting", "traditional_handicraft", "other_handmade", "metalworking", "lace_making", "mask_making", "spice_processing", "tea_processing", "herbal_preparation", "reed_weaving"] as const;
export const statuses = ["draft", "active", "archived"] as const;
export const statusFilters = ["current", ...statuses, "all"] as const;
export const sorts = ["recently_updated", "newest", "oldest"] as const;

export const productIdSchema = z.string().regex(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/)
  .refine((value) => value !== "00000000-0000-0000-0000-000000000000");
const dateTime = z.iso.datetime({ offset: true });
const decimal = z.string().regex(/^(0|[1-9][0-9]{0,8})\.[0-9]{2}$/);
const cursor = z.string().min(1).max(1024).regex(/^[A-Za-z0-9_-]+$/);

const productImage = z.strictObject({
  id: productIdSchema,
  position: z.number().int().min(0).max(5),
  width: z.number().int().min(1).max(1920),
  height: z.number().int().min(1).max(1920),
  byte_size: z.number().int().min(1).max(2 * 1024 * 1024),
  content_type: z.literal("image/webp"),
  alt_text: z.string().nullable(),
  created_at: dateTime,
});

const productSummary = z.strictObject({
  id: productIdSchema,
  name: z.string().min(1),
  category: z.enum(categories),
  craft_type: z.enum(crafts),
  status: z.enum(statuses),
  revision: z.number().int().min(1).max(2147483647),
  created_at: dateTime,
  updated_at: dateTime,
  primary_image: productImage.refine((image) => image.position === 0).nullable(),
});

export const productPageSchema = z.strictObject({
  items: z.array(productSummary).max(50),
  next_cursor: cursor.nullable(),
});

export const productDetailSchema = productSummary.extend({
  description: z.string().nullable(),
  materials: z.array(z.enum(["cotton", "silk", "linen", "rayon", "wool", "synthetic_fibre", "other", "wood", "clay", "brass", "copper", "steel", "silver", "gold", "gemstone", "beads", "reed", "rattan", "bamboo", "cane", "palm_leaf", "spice", "tea_leaf", "herb", "oil"])).max(5),
  colours: z.array(z.enum(["black", "white", "grey", "brown", "red", "orange", "yellow", "green", "blue", "purple", "pink", "beige", "multicolour", "other"])).max(8),
  production_technique: z.enum(["wax_resist", "hand_weaving", "hand_dyeing", "block_printing", "embroidery", "other", "wood_carving", "hand_building", "kiln_firing", "metal_casting", "metal_forming", "lace_making", "mask_carving", "basket_weaving", "jewellery_setting", "spice_drying", "spice_grinding", "tea_processing", "herbal_preparation", "reed_weaving"]).nullable(),
  length: decimal.nullable(),
  width: decimal.nullable(),
  height: decimal.nullable(),
  dimension_unit: z.enum(["cm", "in"]).nullable(),
  weight: decimal.nullable(),
  weight_unit: z.enum(["g", "kg"]).nullable(),
  volume: decimal.nullable().optional(),
  volume_unit: z.enum(["ml", "l"]).nullable().optional(),
  selling_unit: z.enum(["piece", "pair", "set", "metre", "pack", "bottle", "gram", "kilogram"]).nullable().optional(),
  selling_price: decimal.nullable(),
  production_cost: decimal.nullable(),
  currency: z.enum(["LKR", "USD"]).nullable(),
  minimum_order_quantity: z.number().int().min(1).max(100000).nullable(),
  availability: z.enum(["in_stock", "made_to_order", "unavailable"]).nullable(),
  lead_time_days: z.number().int().min(0).max(365).nullable(),
  images: z.array(productImage).max(6),
}).refine((product) => {
  return product.images.every((image, position) => image.position === position) &&
    new Set(product.images.map((image) => image.id)).size === product.images.length &&
    (product.primary_image?.id ?? null) === (product.images[0]?.id ?? null) &&
    Boolean(product.dimension_unit) === [product.length, product.width, product.height].some((value) => value !== null) &&
    Boolean(product.weight_unit) === (product.weight !== null) &&
    Boolean(product.volume_unit) === (product.volume != null) &&
    Boolean(product.currency) === (product.selling_price !== null || product.production_cost !== null);
});

export type ProductImage = z.infer<typeof productImage>;
export type ProductSummary = z.infer<typeof productSummary>;
export type ProductPage = z.infer<typeof productPageSchema>;
export type ProductDetail = z.infer<typeof productDetailSchema>;

export function isTextileProduct(product: Pick<ProductDetail, "category" | "craft_type">) {
  return (textileCategories as readonly string[]).includes(product.category) &&
    (textileCrafts as readonly string[]).includes(product.craft_type);
}

export type ProductSearchParams = Record<string, string | string[] | undefined>;
export type ProductQuery = {
  q: string;
  category?: (typeof categories)[number];
  craft_type?: (typeof crafts)[number];
  status: (typeof statusFilters)[number];
  sort: (typeof sorts)[number];
  cursor?: string;
};

export function normalizeProductQuery(params: ProductSearchParams): ProductQuery {
  const raw = typeof params.q === "string" ? params.q.normalize("NFC").trim() : "";
  const query = /[\p{Cc}\p{Cs}\u2028\u2029]/u.test(raw) ? "" : Array.from(raw).slice(0, 100).join("");
  return {
    q: query,
    category: z.enum(categories).safeParse(params.category).data,
    craft_type: z.enum(crafts).safeParse(params.craft_type).data,
    status: z.enum(statusFilters).safeParse(params.status).data ?? "current",
    sort: z.enum(sorts).safeParse(params.sort).data ?? "recently_updated",
    cursor: cursor.safeParse(params.cursor).data,
  };
}

export function productQueryString(query: ProductQuery) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.category) params.set("category", query.category);
  if (query.craft_type) params.set("craft_type", query.craft_type);
  if (query.status !== "current") params.set("status", query.status);
  if (query.sort !== "recently_updated") params.set("sort", query.sort);
  if (query.cursor) params.set("cursor", query.cursor);
  const search = params.toString();
  return search ? "?" + search : "";
}

export function productListHref(query: ProductQuery) {
  return "/products" + productQueryString(query);
}

export function hasProductFilters(query: ProductQuery) {
  return Boolean(query.q || query.category || query.craft_type || query.status !== "current");
}

export function productImageHref(productId: string, imageId: string) {
  return "/api/products/" + productId + "/images/" + imageId;
}
