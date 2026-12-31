import { mkdir, writeFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { generatePdf } from "@/features/reports/pdf";
import { type Report } from "@/features/reports/contract";

const titles = { en: "Fictional craft report", si: "අත්කම් වාර්තාව", ta: "கைவினை அறிக்கை" };
for (const locale of ["en", "si", "ta"] as const) {
  for (const kind of ["pricing", "readiness", "data-quality", "order-confirmation"] as const) {
    it(`renders ${kind} in ${locale} with the bundled fonts`, async () => {
      const report: Report = { kind, locale, title: titles[locale], subtitle: "Synthetic verification fixture",
        metrics: [{ label: "Total", value: "LKR 2500.00" }],
        sections: [{ title: titles[locale], headers: ["Field", "Value"], rows: [["Reference", "Fictional peacock"], ["Quantity", "2"]] }],
        notes: ["No real payment, pricing or eligibility decision."], fictionalEvidence: true };
      const result = await generatePdf(report, { business: "Fictional workshop", product: "Fictional craft" });
      expect(result.bytes.subarray(0, 5).toString()).toBe("%PDF-");
      expect(result.bytes.length).toBeGreaterThan(15_000);
      const directory = "tests/products/test-results/pdf-reports";
      await mkdir(directory, { recursive: true });
      await writeFile(`${directory}/${kind}-${locale}.pdf`, result.bytes);
    });
  }
}
