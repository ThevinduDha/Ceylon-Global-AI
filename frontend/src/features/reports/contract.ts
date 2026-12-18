import { z } from "zod";
import { productIdSchema } from "@/features/products/product-contract";

const text = z.string().max(2000);
const tone = z.enum(["success", "warning", "critical", "neutral", "info"]);
export type ReportTone = z.infer<typeof tone>;
export const reportSchema = z.object({
  kind: z.enum(["pricing", "readiness", "data-quality", "order-confirmation"]),
  locale: z.enum(["en", "si", "ta"]),
  title: text, subtitle: text,
  productId: productIdSchema.optional(),
  productRevision: z.number().int().positive().optional(),
  businessRevision: z.number().int().positive().optional(),
  fictionalEvidence: z.boolean().optional(),
  metrics: z.array(z.object({ label: text, value: text, tone: tone.optional() })).max(8),
  sections: z.array(z.object({
    title: text,
    headers: z.array(text).min(2).max(8),
    rows: z.array(z.array(text).max(8)).max(300),
    bars: z.array(z.object({ label: text, value: z.number().min(0).max(100) })).max(30).optional(),
    widths: z.array(z.number().positive().max(100)).max(8).optional(),
    statusColumn: z.number().int().min(0).max(7).optional(),
    statusTones: z.array(tone.nullable()).max(300).optional(),
    numberedRows: z.number().int().min(0).max(300).optional(),
  })).max(20),
  notes: z.array(text).max(30),
  actions: z.array(text).max(30).optional(),
}).refine((report) => ((report.kind === "data-quality" || report.kind === "order-confirmation") ? !report.productId && !report.productRevision : Boolean(report.productId && report.productRevision)) &&
  (report.kind !== "readiness" || Boolean(report.businessRevision)) &&
  report.sections.every((section) => section.rows.every((row) => row.length === section.headers.length) &&
    (!section.widths || (section.widths.length === section.headers.length && Math.abs(section.widths.reduce((sum, width) => sum + width, 0) - 100) < 0.01)) &&
    (section.statusColumn === undefined ? section.statusTones === undefined :
      section.statusColumn < section.headers.length && section.statusTones?.length === section.rows.length) &&
    (section.numberedRows === undefined || section.numberedRows <= section.rows.length)));

export type Report = z.infer<typeof reportSchema>;

export function downloadFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function csvCell(value: string | number) {
  const raw = String(value);
  const safe = typeof value === "string" && /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
}
