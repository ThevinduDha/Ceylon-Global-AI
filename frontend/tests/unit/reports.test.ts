import { expect, it } from "vitest";
import { csvCell, reportSchema } from "@/features/reports/contract";
import { enquiryMailto } from "@/features/portfolio/enquiry-mailto";
import { targetProfit } from "@/features/market-intelligence/pricing-report";
import { reportDate } from "@/features/reports/localization";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

it("escapes spreadsheet formula prefixes, quotes, commas and line breaks", () => {
  expect(csvCell(' =SUM(1,2)')).toBe('"\' =SUM(1,2)"');
  expect(csvCell('Example, "quoted"\nline')).toBe('"Example, ""quoted""\nline"');
  expect(csvCell(-2)).toBe('"-2"');
  expect(csvCell("@SUM(A1)")).toBe('"\'@SUM(A1)"');
});

it("encodes an editable mailto subject and multilingual body", () => {
  const mailto = enquiryMailto("public+sales@example.com", "Product & scarf", "வணக்கம்\nhttps://example.com/showcase/x#piece-y");
  const [address, query] = mailto.split("?");
  expect(decodeURIComponent(address)).toBe("mailto:public+sales@example.com");
  expect(new URLSearchParams(query).get("subject")).toBe("Product & scarf");
  expect(new URLSearchParams(query).get("body")).toBe("வணக்கம்\nhttps://example.com/showcase/x#piece-y");
});

it("derives profit from the actual returned target, costs and proportional fee", () => {
  expect(targetProfit("125.00", "100.00", "0.1")).toBe("12.50");
  expect(targetProfit("125.01", "100.001", "0.12345678")).toBe("9.5756679322");
  expect(targetProfit(null, "100", "0")).toBeNull();
});

it("rejects a report with an invalid product reference or inconsistent table", () => {
  const report = { kind: "data-quality", locale: "en", title: "Fixture", subtitle: "Fixture", metrics: [], sections: [], notes: [] };
  expect(reportSchema.safeParse(report).success).toBe(true);
  expect(reportSchema.safeParse({ ...report, kind: "pricing" }).success).toBe(false);
  expect(reportSchema.safeParse({ ...report, sections: [{ title: "Fixture", headers: ["A", "B"], rows: [["A"]] }] }).success).toBe(false);
  const section = { title: "Fixture", headers: ["A", "B"], rows: [["A", "B"]] };
  expect(reportSchema.safeParse({ ...report, sections: [{ ...section, widths: [40, 60], statusColumn: 1, statusTones: ["success"] }] }).success).toBe(true);
  expect(reportSchema.safeParse({ ...report, sections: [{ ...section, widths: [40, 40] }] }).success).toBe(false);
  expect(reportSchema.safeParse({ ...report, sections: [{ ...section, statusColumn: 2, statusTones: ["success"] }] }).success).toBe(false);
  expect(reportSchema.safeParse({ ...report, sections: [{ ...section, numberedRows: 2 }] }).success).toBe(false);
});

it("formats the same instant in UTC using each localized calendar, even without browser Sinhala ICU", () => {
  const timestamp = "2026-12-18T11:30:45+05:30";
  expect(reportDate(timestamp, en)).toBe("18 Dec 2026 · 06:00:45 UTC");
  expect(reportDate(timestamp, si)).toBe("18 දෙසැ 2026 · 06:00:45 UTC");
  expect(reportDate(timestamp, ta)).toBe("18 டிச. 2026 · 06:00:45 UTC");
  expect(reportDate("2026-12-18", si, false)).toBe("18 දෙසැ 2026");
});
