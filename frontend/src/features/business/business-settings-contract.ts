import { z } from "zod";
import { businessInputSchema, businessRevisionSchema, type Business } from "./onboarding-contract";

export const businessReplacementSchema = z.strictObject({
  business: businessInputSchema,
  expected_revision: businessRevisionSchema,
});

export const businessSettingsSchema = z.strictObject({
  business: businessInputSchema,
  revision: businessRevisionSchema,
});

export const businessSettingsErrorCode = z.enum([
  "AUTH_REQUIRED", "FORBIDDEN", "PROFILE_REQUIRED", "ONBOARDING_REQUIRED",
  "BUSINESS_VERSION_CONFLICT", "VALIDATION_ERROR", "SERVICE_UNAVAILABLE",
]);

export const businessSettingsResult = z.discriminatedUnion("status", [
  z.object({ status: z.literal("saved"), current: businessSettingsSchema }),
  z.object({ status: z.literal("error"), code: businessSettingsErrorCode, uncertain: z.boolean().optional() }),
]);

export type BusinessReplacement = z.output<typeof businessReplacementSchema>;
export type BusinessSettings = z.output<typeof businessSettingsSchema>;
export type BusinessSettingsResult = z.output<typeof businessSettingsResult>;

export function businessSettings(business: Business): BusinessSettings {
  const { name, business_type, district_code, business_stage, primary_craft, primary_crafts, other_craft_detail, sales_channels, market_experience, objectives, revision } = business;
  return {
    business: { name, business_type, district_code, business_stage, primary_craft, primary_crafts, other_craft_detail, sales_channels, market_experience, objectives },
    revision,
  };
}
