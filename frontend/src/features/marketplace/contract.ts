import { z } from "zod";
import { publicImageSchema, showcaseSlugSchema } from "@/features/portfolio/portfolio-contract";
import { crafts } from "@/features/products/product-contract";
import { materials, sellingUnits } from "@/features/products/product-edit-contract";

export const currencySchema = z.enum(["LKR", "USD"]);
export const offerSchema = z.object({
  selling_unit: z.enum(sellingUnits).nullable().optional(), volume: z.string().nullable().optional(), volume_unit: z.enum(["ml", "l"]).nullable().optional(),
  gallery_id: z.uuid(), asset_id: z.uuid(), slug: showcaseSlugSchema, revision: z.number().int().positive(),
  price: z.string().regex(/^\d+(\.\d{1,2})?$/), currency: currencySchema,
  availability: z.enum(["in_stock", "made_to_order"]), minimum_quantity: z.number().int().positive(),
  lead_time_days: z.number().int().nullable(), materials: z.array(z.enum(materials)),
  length: z.string().nullable(), width: z.string().nullable(), height: z.string().nullable(),
  dimension_unit: z.string().nullable(), weight: z.string().nullable(), weight_unit: z.string().nullable(),
  craft_type: z.enum(crafts),
});
export const orderSchema = z.object({
  reference: z.uuid(), snapshot: z.object({ selling_unit: z.enum(sellingUnits).nullable().optional(), volume: z.string().nullable().optional(), volume_unit: z.enum(["ml", "l"]).nullable().optional(), name: z.string(), business_name: z.string(), slug: showcaseSlugSchema,
    image: publicImageSchema, description: z.string().nullable() }),
  unit_price: z.string(), total: z.string(), currency: currencySchema, quantity: z.number().int().positive(),
  payment_status: z.enum(["pending", "verified", "cancelled", "failed", "chargeback"]),
  order_status: z.enum(["placed", "processing", "fulfilled", "cancelled"]),
  sandbox: z.literal(true), created_at: z.iso.datetime({ offset: true }), updated_at: z.iso.datetime({ offset: true }),
  payment_mode: z.enum(["provider", "simulation"]).default("provider"),
  provider_reference: z.string().nullable(),
});
export const ordersSchema = z.object({ orders: z.array(orderSchema), provider_enabled: z.boolean().optional(), simulation_enabled: z.boolean().default(false) });
export const checkoutSchema = z.object({ order: orderSchema, checkout: z.object({
  url: z.literal("https://sandbox.payhere.lk/pay/checkout"), fields: z.record(z.string(), z.string()),
}).nullable() });
export const monitorSchema = z.object({
  counts: z.record(z.string(), z.number().int().nonnegative()),
  totals: z.record(z.string(), z.string()), recent: z.array(orderSchema), provider_enabled: z.boolean(),
  simulation_enabled: z.boolean().default(false),
});
export type Offer = z.infer<typeof offerSchema>;
export type Order = z.infer<typeof orderSchema>;
export const ownOfferSchema = z.object({ approved: z.boolean(), available_quantity: z.number().int().nonnegative().nullable() });
export type OwnOffer = z.infer<typeof ownOfferSchema>;
function minorUnits(amount: string) {
  const [whole, fraction = ""] = amount.split(".");
  return BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
}
function decimalAmount(cents: bigint) {
  return (cents / BigInt(100)).toString() + "." + (cents % BigInt(100)).toString().padStart(2, "0");
}
export const money = (amount: string, currency: string) => currency + " " + decimalAmount(minorUnits(amount));
export const quantityTotal = (price: string, quantity: number) => decimalAmount(minorUnits(price) * BigInt(quantity));
