import { createTranslator } from "next-intl";
import type { Locale } from "@/i18n/locales";
import type { Report } from "./contract";

export type ReportMessages = typeof import("@/i18n/messages/en.json");

const catalogs = {
  en: () => import("@/i18n/messages/en.json"),
  si: () => import("@/i18n/messages/si.json"),
  ta: () => import("@/i18n/messages/ta.json"),
};

export async function loadReportMessages(locale: Locale): Promise<ReportMessages> {
  return (await catalogs[locale]()).default;
}

export type ReportBuilder = (locale: Locale, messages: ReportMessages) => Omit<Report, "locale">;

export function reportDate(value: string, messages: ReportMessages, includeTime = true) {
  // Use the same localized UTC calendar text in Chromium and on the server,
  // including browsers without Sinhala Intl.DateTimeFormat locale data.
  const [date, time] = new Date(value).toISOString().split("T");
  const [year, month, day] = date.split("-");
  const monthName = messages.Enhancements.reportMonths[month as keyof ReportMessages["Enhancements"]["reportMonths"]];
  return `${Number(day)} ${monthName} ${year}` + (includeTime ? ` · ${time.slice(0, 8)} UTC` : "");
}

export function reportLabels(locale: Locale, messages: ReportMessages) {
  return createTranslator({ locale, messages, namespace: "Enhancements" });
}
