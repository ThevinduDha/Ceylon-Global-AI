import { z } from "zod";

import { fullNameSchema } from "@/features/auth/schemas/auth-schemas";

export const businessTypes = ["individual_maker", "artisan_group", "small_business"] as const;
export const businessStages = ["starting", "selling", "growing"] as const;
export const craftCodes = ["batik", "handmade_textiles", "wood_carving", "pottery_clay", "brass_metalwork", "lacework", "mask_making", "basketry_weaving", "gem_jewellery", "spices", "tea", "herbal_ayurvedic", "reed_rattan_bamboo", "other_craft"] as const;
export type BusinessCraft = (typeof craftCodes)[number];
export function selectedBusinessCrafts(business: { primary_craft: BusinessCraft; primary_crafts?: BusinessCraft[] }) {
  return business.primary_crafts?.length ? business.primary_crafts : [business.primary_craft];
}
export const channelCodes = [
  "direct_in_person", "markets_fairs", "retail_wholesale", "social_messaging", "online_store_marketplace",
] as const;
export const experienceCodes = ["none", "local_only", "international_only", "both"] as const;
export const objectiveCodes = [
  "build_portfolio", "grow_local_sales", "find_export_markets",
  "understand_export_requirements", "improve_pricing", "improve_product_offer",
] as const;
export const objectiveLimit = 3;

export const districtGroups = {
  western: ["colombo", "gampaha", "kalutara"],
  central: ["kandy", "matale", "nuwara_eliya"],
  southern: ["galle", "matara", "hambantota"],
  northern: ["jaffna", "kilinochchi", "mannar", "vavuniya", "mullaitivu"],
  eastern: ["batticaloa", "ampara", "trincomalee"],
  north_western: ["kurunegala", "puttalam"],
  north_central: ["anuradhapura", "polonnaruwa"],
  uva: ["badulla", "moneragala"],
  sabaragamuwa: ["ratnapura", "kegalle"],
} as const;

type Province = keyof typeof districtGroups;
type District = (typeof districtGroups)[Province][number];
export const provinceCodes = Object.keys(districtGroups) as Province[];
export const districtCodes = Object.values(districtGroups).flat();
export const provinceByDistrict = Object.fromEntries(
  provinceCodes.flatMap((province) => districtGroups[province].map((district) => [district, province])),
) as Record<District, Province>;

const salesChannels = z.array(z.enum(channelCodes)).max(5)
  .refine((values) => new Set(values).size === values.length)
  .transform((values) => [...values].sort());
const objectives = z.array(z.enum(objectiveCodes)).max(objectiveLimit)
  .refine((values) => new Set(values).size === values.length)
  .transform((values) => [...values].sort());
const marketExperience = z.enum(experienceCodes).nullable();

export const businessInputSchema = z.strictObject({
  name: fullNameSchema,
  business_type: z.enum(businessTypes),
  district_code: z.enum(districtCodes),
  business_stage: z.enum(businessStages),
  primary_craft: z.enum(craftCodes),
  primary_crafts: z.array(z.enum(craftCodes)).min(1).max(14)
    .refine(values => new Set(values).size === values.length).transform(values => [...values].sort()).optional(),
  other_craft_detail: fullNameSchema.nullable().optional(),
  sales_channels: salesChannels.default([]),
  market_experience: marketExperience.default(null),
  objectives: objectives.default([]),
});

const timestamp = z.iso.datetime({ offset: true });
export const businessRevisionSchema = z.number().int().min(1).max(2_147_483_647);
export const businessSchema = businessInputSchema.extend({
  id: z.uuid(),
  province_code: z.enum(provinceCodes),
  sales_channels: salesChannels,
  market_experience: marketExperience,
  objectives,
  onboarding_completed_at: timestamp,
  created_at: timestamp,
  updated_at: timestamp,
  revision: businessRevisionSchema,
}).refine(({ district_code, province_code }) => provinceByDistrict[district_code] === province_code);

export const accountSnapshotSchema = z.object({
  id: z.uuid(),
  profile: z.object({ id: z.uuid(), full_name: z.string() }).nullable(),
  onboarding_status: z.enum(["not_started", "complete"]),
  business: businessSchema.nullable(),
}).refine(({ id, profile, business, onboarding_status }) =>
  (!profile || profile.id === id) &&
  (business ? profile !== null && onboarding_status === "complete" : onboarding_status === "not_started"),
);

export const requiredFields = ["name", "business_type", "district_code", "business_stage", "primary_craft"] as const;
export const storedFields = [...requiredFields, "sales_channels", "market_experience", "objectives"] as const;

export type AccountSnapshot = z.output<typeof accountSnapshotSchema>;
export type BusinessInput = z.output<typeof businessInputSchema>;
export type BusinessFormValues = z.input<typeof businessInputSchema>;
export type Business = z.output<typeof businessSchema>;

export const errorCodeSchema = z.enum([
  "AUTH_REQUIRED", "FORBIDDEN", "PROFILE_REQUIRED", "ONBOARDING_ALREADY_COMPLETE",
  "VALIDATION_ERROR", "SERVICE_UNAVAILABLE", "INTERNAL_ERROR",
]);
export const submissionSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("complete") }),
  z.object({ status: z.literal("error"), code: errorCodeSchema, uncertain: z.boolean().optional() }),
]);
export type SubmissionResult = z.output<typeof submissionSchema>;


export function matchesBusinessInput(saved: BusinessInput, requested: BusinessInput) {
  return storedFields.every((field) => JSON.stringify(saved[field]) === JSON.stringify(requested[field])) &&
    JSON.stringify([...selectedBusinessCrafts(saved)].sort()) === JSON.stringify([...selectedBusinessCrafts(requested)].sort()) &&
    (saved.other_craft_detail ?? null) === (requested.other_craft_detail ?? null);
}
