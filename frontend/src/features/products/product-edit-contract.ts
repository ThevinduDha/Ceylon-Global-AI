import { z } from "zod";

import { categories, crafts, productDetailSchema, productIdSchema, statuses, type ProductDetail } from "./product-contract";

export const materials = ["cotton", "silk", "linen", "rayon", "wool", "synthetic_fibre", "other", "wood", "clay", "brass", "copper", "steel", "silver", "gold", "gemstone", "beads", "reed", "rattan", "bamboo", "cane", "palm_leaf", "spice", "tea_leaf", "herb", "oil"] as const;
export const colours = ["black", "white", "grey", "brown", "red", "orange", "yellow", "green", "blue", "purple", "pink", "beige", "multicolour", "other"] as const;
export const techniques = ["wax_resist", "hand_weaving", "hand_dyeing", "block_printing", "embroidery", "other", "wood_carving", "hand_building", "kiln_firing", "metal_casting", "metal_forming", "lace_making", "mask_carving", "basket_weaving", "jewellery_setting", "spice_drying", "spice_grinding", "tea_processing", "herbal_preparation", "reed_weaving"] as const;
export const availability = ["in_stock", "made_to_order", "unavailable"] as const;
export const dimensionUnits = ["cm", "in"] as const;
export const weightUnits = ["g", "kg"] as const;
export const volumeUnits = ["ml", "l"] as const;
export const sellingUnits = ["piece", "pair", "set", "metre", "pack", "bottle", "gram", "kilogram"] as const;
export const currencies = ["LKR", "USD"] as const;
export const MAX_IMAGES = 6;
// Vercel Functions accept at most 4.5 MB per request. Leave room for multipart metadata.
export const VERCEL_UPLOAD_LIMIT = process.env.NEXT_PUBLIC_CEYLON_VERCEL_UPLOAD_LIMIT === "1";
export const SOURCE_LIMIT = (VERCEL_UPLOAD_LIMIT ? 4 : 8) * 1024 * 1024;
export const MULTIPART_LIMIT = (VERCEL_UPLOAD_LIMIT ? 4.25 : 9) * 1024 * 1024;

function text(limit: number, multiline = false) {
  return z.string().transform((value, ctx) => {
    const canonical = value.normalize("NFC").replace(/\r\n?/g, "\n");
    const checked = multiline ? canonical.replace(/[\n\t]/g, "") : canonical;
    const trimmed = canonical.replace(/^[\p{White_Space}]+|[\p{White_Space}]+$/gu, "");
    if (/[\p{Cc}\p{Cs}]/u.test(checked) || (!multiline && /[\u2028\u2029]/.test(checked))) {
      ctx.addIssue({ code: "custom", message: "invalidText" });
    } else if (Array.from(trimmed).length > limit) {
      ctx.addIssue({ code: "custom", message: limit === 120 ? "nameLimit" : limit === 160 ? "altLimit" : "descriptionLimit" });
    }
    return trimmed;
  });
}

const nullableText = (limit: number, multiline = false) =>
  text(limit, multiline).transform((value) => value || null).nullable().default(null);
export const alternativeTextSchema = nullableText(160);
export const revisionSchema = z.number().int().min(1).max(2_147_483_647);
export const mutationKeySchema = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

function decimal(physical: boolean) {
  return z.string().transform((value, ctx) => {
    if (!/^(?:0|[1-9][0-9]{0,8})(?:\.[0-9]{1,2})?$/.test(value)) {
      ctx.addIssue({ code: "custom", message: "decimalFormat" });
      return z.NEVER;
    }
    const [whole, digits = ""] = value.split(".");
    const fraction = digits.padEnd(2, "0");
    if (physical) {
      const hundredths = BigInt(whole + fraction);
      if (hundredths < BigInt(1) || hundredths > BigInt(10_000_000)) {
        ctx.addIssue({ code: "custom", message: "measurementRange" });
      }
    }
    return whole + "." + fraction;
  }).nullable().default(null);
}

export const productInputSchema = z.strictObject({
  name: text(120).refine(Boolean, { message: "required" }),
  category: z.enum(categories, { error: "required" }),
  craft_type: z.enum(crafts, { error: "required" }),
  description: nullableText(2000, true),
  materials: z.array(z.enum(materials)).max(5, { message: "materialLimit" })
    .refine((values) => new Set(values).size === values.length).transform((values) => [...values].sort()).default([]),
  colours: z.array(z.enum(colours)).max(8, { message: "colourLimit" })
    .refine((values) => new Set(values).size === values.length).transform((values) => [...values].sort()).default([]),
  production_technique: z.enum(techniques).nullable().default(null),
  length: decimal(true), width: decimal(true), height: decimal(true),
  dimension_unit: z.enum(dimensionUnits).nullable().default(null),
  weight: decimal(true),
  weight_unit: z.enum(weightUnits).nullable().default(null),
  volume: decimal(true).optional(),
  volume_unit: z.enum(volumeUnits).nullable().optional(),
  selling_unit: z.enum(sellingUnits).nullable().optional(),
  selling_price: decimal(false), production_cost: decimal(false),
  currency: z.enum(currencies).nullable().default(null),
  minimum_order_quantity: z.number().int().min(1, { message: "quantityRange" }).max(100_000, { message: "quantityRange" }).nullable().default(null),
  availability: z.enum(availability).nullable().default(null),
  lead_time_days: z.number().int().min(0, { message: "daysRange" }).max(365, { message: "daysRange" }).nullable().default(null),
}).superRefine((value, ctx) => {
  const pairs = [
    ["dimension_unit", [value.length, value.width, value.height]],
    ["weight_unit", [value.weight]],
    ["volume_unit", [value.volume ?? null]],
    ["currency", [value.selling_price, value.production_cost]],
  ] as const;
  for (const [field, amounts] of pairs) {
    if (Boolean(value[field]) !== amounts.some((amount) => amount !== null)) {
      ctx.addIssue({ code: "custom", path: [field], message: field === "currency" ? "currencyPair" : "unitPair" });
    }
  }
});

export type ProductInput = z.output<typeof productInputSchema>;
export const replacementSchema = z.strictObject({ product: productInputSchema, expected_revision: revisionSchema });
export const statusChangeSchema = z.strictObject({ status: z.enum(statuses), expected_revision: revisionSchema });
export const imageOrderSchema = z.strictObject({
  images: z.array(z.strictObject({ image_id: productIdSchema, alt_text: alternativeTextSchema.removeDefault() })).max(MAX_IMAGES)
    .refine((images) => new Set(images.map((image) => image.image_id)).size === images.length),
  expected_revision: revisionSchema,
});
export type ImageOrder = z.output<typeof imageOrderSchema>;
export const imageResponseSchema = z.strictObject({
  product: productDetailSchema, image_id: productIdSchema, portfolio_unpublished: z.boolean(),
});
export const productChangeSchema = z.strictObject({ product: productDetailSchema, portfolio_unpublished: z.boolean() });

const formFields = z.object({
  name: z.string(), category: z.string(), craft_type: z.string(), description: z.string(),
  materials: z.array(z.enum(materials)), colours: z.array(z.enum(colours)), production_technique: z.string(),
  length: z.string(), width: z.string(), height: z.string(), dimension_unit: z.string(),
  volume: z.string().optional(), volume_unit: z.string().optional(), selling_unit: z.string().optional(),
  weight: z.string(), weight_unit: z.string(), selling_price: z.string(), production_cost: z.string(),
  currency: z.string(), minimum_order_quantity: z.string(), availability: z.string(), lead_time_days: z.string(),
});

export type ProductFormValues = z.input<typeof formFields>;
export const productFormSchema = formFields.transform((value, ctx) => {
  const nullable = (entry: string) => entry === "" ? null : entry;
  const whole = (key: "minimum_order_quantity" | "lead_time_days") => {
    if (!value[key]) return null;
    if (!/^(?:0|[1-9][0-9]{0,5})$/.test(value[key])) {
      ctx.addIssue({ code: "custom", path: [key], message: "wholeNumber" });
      return null;
    }
    return Number(value[key]);
  };
  const parsed = productInputSchema.safeParse({
    ...value, volume: nullable(value.volume ?? ""), volume_unit: value.volume ? nullable(value.volume_unit ?? "") : null, selling_unit: nullable(value.selling_unit ?? ""), production_technique: nullable(value.production_technique),
    length: nullable(value.length), width: nullable(value.width), height: nullable(value.height),
    dimension_unit: value.length || value.width || value.height ? nullable(value.dimension_unit) : null,
    weight: nullable(value.weight), weight_unit: value.weight ? nullable(value.weight_unit) : null,
    selling_price: nullable(value.selling_price), production_cost: nullable(value.production_cost),
    currency: value.selling_price || value.production_cost ? nullable(value.currency) : null,
    minimum_order_quantity: whole("minimum_order_quantity"), availability: nullable(value.availability),
    lead_time_days: whole("lead_time_days"),
  });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) ctx.addIssue({ code: "custom", path: issue.path, message: issue.message });
    return z.NEVER;
  }
  return parsed.data;
});

export function productFormValues(product?: ProductDetail | ProductInput): ProductFormValues {
  return {
    name: product?.name ?? "", category: product?.category ?? "", craft_type: product?.craft_type ?? "",
    volume: product?.volume ?? "", volume_unit: product?.volume_unit ?? "", selling_unit: product?.selling_unit ?? "",
    description: product?.description ?? "", materials: [...(product?.materials ?? [])], colours: [...(product?.colours ?? [])],
    production_technique: product?.production_technique ?? "", length: product?.length ?? "", width: product?.width ?? "",
    height: product?.height ?? "", dimension_unit: product?.dimension_unit ?? "", weight: product?.weight ?? "",
    weight_unit: product?.weight_unit ?? "", selling_price: product?.selling_price ?? "", production_cost: product?.production_cost ?? "",
    currency: product?.currency ?? "", minimum_order_quantity: String(product?.minimum_order_quantity ?? ""),
    availability: product?.availability ?? "", lead_time_days: String(product?.lead_time_days ?? ""),
  };
}

export function productLifecycleActions(status: ProductDetail["status"]): ProductDetail["status"][] {
  if (status === "archived") return ["draft"];
  return status === "draft" ? ["active", "archived"] : ["archived"];
}

export const mutationErrors = [
  "AUTH_REQUIRED", "FORBIDDEN", "PROFILE_REQUIRED", "ONBOARDING_REQUIRED", "RESOURCE_NOT_FOUND",
  "VALIDATION_ERROR", "PAYLOAD_TOO_LARGE", "UNSUPPORTED_MEDIA_TYPE", "PRODUCT_VERSION_CONFLICT",
  "INVALID_PRODUCT_TRANSITION", "PRODUCT_NOT_EDITABLE", "IMAGE_LIMIT_REACHED", "IDEMPOTENCY_CONFLICT",
  "REQUEST_IN_PROGRESS", "REQUEST_NO_LONGER_APPLICABLE", "RATE_LIMITED", "SERVICE_UNAVAILABLE",
] as const;
export const mutationErrorSchema = z.enum(mutationErrors);
export type MutationError = z.infer<typeof mutationErrorSchema>;
