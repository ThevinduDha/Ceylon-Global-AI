import { writeFile } from "node:fs/promises";
import { expect, type Page, type TestInfo } from "@playwright/test";
import en from "../src/i18n/messages/en.json";
import si from "../src/i18n/messages/si.json";
import ta from "../src/i18n/messages/ta.json";
import { reportSchema, type Report } from "../src/features/reports/contract";
import { localeCookie, locales, type Locale } from "../src/i18n/locales";
import { assessment, input } from "./fixtures/export-readiness";

const messages = { en, si, ta };
const names = { en: "English", si: "Sinhala", ta: "Tamil" };
const widths = { en: 375, si: 768, ta: 1440 };

function numericEvidence(report: Report) {
  const values = [...report.metrics.map(metric => metric.value), ...report.sections.flatMap(section => section.rows.flat()), ...report.notes, ...(report.actions ?? [])];
  return values.map(value => ({ numbers: value.match(/\d+(?:[.,]\d+)*/g) ?? [], currencies: value.match(/\b(?:LKR|GBP|USD|EUR|AUD|CAD)\b/g) ?? [] }));
}

export async function captureLightReportDialog(page: Page, info: TestInfo, kind: Report["kind"], websiteLocale: Locale) {
  const site = messages[websiteLocale].Enhancements;
  const launch = page.getByRole("button", { name: site.download, exact: true });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await launch.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.screenshot({ path: info.outputPath(`${kind}-dialog-light.png`), animations: "disabled" });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
}

export async function downloadReportLanguages(page: Page, info: TestInfo, kind: Report["kind"], websiteLocale: Locale) {
  const site = messages[websiteLocale].Enhancements;
  const titleKey = kind === "pricing" ? "pricing" : kind === "readiness" ? "readiness" : "quality";
  const launch = page.getByRole("button", { name: site.download, exact: true });
  const initialCookie = (await page.context().cookies()).find(cookie => cookie.name === localeCookie)?.value;
  const otherMutations: string[] = [];
  const record = (request: import("@playwright/test").Request) => {
    const url = new URL(request.url());
    if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method()) && url.pathname !== "/api/reports") otherMutations.push(url.pathname);
  };
  page.on("request", record);
  const reports: Report[] = [];
  try {
    for (const locale of locales) {
      await page.setViewportSize({ width: widths[locale], height: 900 });
      await launch.click();
      const dialog = page.getByRole("dialog", { name: site[titleKey] });
      await expect(dialog).toBeVisible();
      expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      await expect(dialog.getByRole("radio", { name: new RegExp("^" + names[websiteLocale]) })).toBeChecked();
      await dialog.getByRole("radio", { name: new RegExp("^" + names[locale]) }).check();
      await expect(page.locator("html")).toHaveAttribute("lang", websiteLocale);
      await page.screenshot({ path: info.outputPath(`${kind}-dialog-${locale}.png`), animations: "disabled" });
      const pending = page.waitForEvent("download");
      const posted = page.waitForRequest(request => request.url().endsWith("/api/reports") && request.method() === "POST");
      await dialog.getByRole("button", { name: site.downloadPdf, exact: true }).click();
      const report = reportSchema.parse((await posted).postDataJSON());
      expect(report.locale).toBe(locale);
      expect(report.title).toBe(messages[locale].Enhancements[titleKey]);
      expect(report.kind).toBe(kind);
      const download = await pending;
      expect(download.suggestedFilename()).toMatch(new RegExp(`^${kind}-${locale}-CGA-[0-9A-F-]{36}-\\d{4}-\\d{2}-\\d{2}\\.pdf$`));
      await download.saveAs(info.outputPath(`${kind}-${locale}.pdf`));
      await writeFile(info.outputPath(`${kind}-${locale}.json`), JSON.stringify(report, null, 2), "utf8");
      await expect(dialog).toBeHidden();
      await expect(page.getByText(site.downloaded, { exact: true })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", websiteLocale);
      expect((await page.context().cookies()).find(cookie => cookie.name === localeCookie)?.value).toBe(initialCookie);
      reports.push(report);
    }
    const [first] = reports;
    for (const report of reports.slice(1)) {
      expect(report.productId).toBe(first.productId);
      expect(report.productRevision).toBe(first.productRevision);
      expect(report.businessRevision).toBe(first.businessRevision);
      expect(report.fictionalEvidence).toBe(first.fictionalEvidence);
      expect(report.sections.map(section => ({
        rows: section.rows.length, values: section.bars?.map(bar => bar.value), statuses: section.statusTones, numbered: section.numberedRows,
      }))).toEqual(first.sections.map(section => ({
        rows: section.rows.length, values: section.bars?.map(bar => bar.value), statuses: section.statusTones, numbered: section.numberedRows,
      })));
      expect(report.metrics.map(metric => metric.tone)).toEqual(first.metrics.map(metric => metric.tone));
      expect(numericEvidence(report)).toEqual(numericEvidence(first));
    }
    for (const report of reports) {
      if (kind === "pricing") {
        expect(report.metrics.map(metric => metric.value.replace(/\s/g, ""))).toEqual(["LKR100.00", "LKR100.00", "LKR125.00"]);
        const overview = report.sections[0];
        expect(overview.rows.at(-1)?.[1].replace(/\s/g, "")).toBe("LKR25.00");
        expect(report.sections[2].rows.map(row => row[1].replace(/\s/g, ""))).toEqual(expect.arrayContaining(["GBP20.00", "GBP22.50", "GBP30.00", "GBP40.75", "GBP41.00"]));
        expect(report.notes).toContain(messages[report.locale].Enhancements.pricingLimit);
        expect(report.sections[2].rows[0][1]).toBe(messages[report.locale].MarketIntelligence.modes.synthetic_demo);
        expect(report.sections[2].rows[1][1]).toBe(messages[report.locale].MarketIntelligence.codes.ok);
        expect(report.fictionalEvidence).toBe(true);
      } else if (kind === "readiness") {
        const localized = messages[report.locale];
        expect(report.metrics[0].value).toBe(localized.ExportReadiness.readinessStatus.withheld);
        expect(report.metrics[1].value.replace(/\s/g, "")).toBe("51%");
        expect(report.metrics[2].value).toBe(localized.ExportReadiness.readinessStatus.withheld);
        expect(report.notes).toContain(localized.Enhancements.readinessLimit);
        const fixture = assessment(input, report.productId!, true);
        expect(report.sections[2].rows.map(row => row[1])).toEqual(fixture.readiness.criteria.map(row => localized.ExportReadiness.criterionState[row.state]));
        expect(report.sections[4].rows[0][1]).toBe(localized.ExportReadiness.marketStatus.withheld);
        expect(report.notes).toContain(localized.ExportReadiness.marketLimit);
      } else {
        expect(report.metrics.map(metric => metric.value)).toEqual(["1 / 1", "15", "7"]);
        expect(report.sections[0].rows.map(row => row.slice(1))).toEqual([["9", "6", "3"], ["21", "18", "3"]]);
        expect(report.notes).toContain(messages[report.locale].Enhancements.qualityLimit);
        expect(report.notes).toContain(messages[report.locale].ActorDashboard.historyScope);
        expect(report.sections[1].rows[0][1]).toBe(messages[report.locale].ActorDashboard.states.accepted);
        expect(report.sections[2].rows[0][2]).toBe(messages[report.locale].ActorDashboard.states.succeeded);
        expect(report.sections[3].rows[0][4]).toBe(messages[report.locale].Enhancements.unknown);
      }
    }
    expect(otherMutations).toEqual([]);
    await launch.click();
    const selected = page.getByRole("radio", { name: new RegExp("^" + names[websiteLocale]) });
    await expect(selected).toBeChecked();
    await selected.focus();
    await page.keyboard.press("ArrowDown");
    const nextLocale = locales[(locales.indexOf(websiteLocale) + 1) % locales.length];
    await expect(page.getByRole("radio", { name: new RegExp("^" + names[nextLocale]) })).toBeChecked();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(launch).toBeFocused();
    expect(otherMutations).toEqual([]);
  } finally {
    page.off("request", record);
  }
}
