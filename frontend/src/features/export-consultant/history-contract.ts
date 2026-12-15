import { z } from "zod";

import { productIdSchema } from "@/features/products/product-contract";
import { locales } from "@/i18n/locales";

import { consultationResponse } from "./contract";

export const historySaveStatus = z.enum(["saved", "not_eligible", "unavailable"]);
export const historySaveHeader = "X-Consultation-History";

const historyItem = z.strictObject({
  id: productIdSchema,
  language: z.enum(locales),
  status: z.enum(["answered", "clarification_required", "insufficient_evidence", "out_of_scope"]),
  created_at: z.iso.datetime({ offset: true }),
  expires_at: z.iso.datetime({ offset: true }),
});
export const historyPage = z.strictObject({
  items: z.array(historyItem).max(20),
  next_cursor: productIdSchema.nullable(),
}).refine((value) => value.next_cursor === null || value.next_cursor === value.items.at(-1)?.id);

export const historyDetail = z.strictObject({
  item: historyItem,
  response: consultationResponse.nullable(),
}).refine(({ item, response }) => response === null ? item.status === "answered" :
  response.request_id === item.id && response.language === item.language &&
  response.status === item.status && response.product_context === null);

export type HistoryDetail = z.infer<typeof historyDetail>;
export type HistoryPage = z.infer<typeof historyPage>;
export type HistorySaveStatus = z.infer<typeof historySaveStatus>;
