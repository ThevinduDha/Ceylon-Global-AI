"use client";

import { Download } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { resolveLocale, type Locale } from "@/i18n/locales";
import { downloadFile } from "./contract";
import { loadReportMessages, type ReportBuilder } from "./localization";

const languages = [
  { code: "en", english: "English", native: "English" },
  { code: "si", english: "Sinhala", native: "සිංහල" },
  { code: "ta", english: "Tamil", native: "தமிழ்" },
] as const;

export function ReportButton({ title, buildReport }: { title: string; buildReport: ReportBuilder }) {
  const t = useTranslations("Enhancements");
  const websiteLocale = resolveLocale(useLocale());
  const [open, setOpen] = useState(false);
  const [locale, setLocale] = useState<Locale>(websiteLocale);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"downloaded" | "downloadError" | "reportStale" | "">("");
  const active = useRef(false);
  function changeOpen(value: boolean) {
    if (active.current) return;
    if (value) {
      setLocale(websiteLocale);
      setStatus("");
    }
    setOpen(value);
  }
  async function download() {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setStatus("");
    try {
      const report = buildReport(locale, await loadReportMessages(locale));
      const response = await fetch("/api/reports", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...report, locale }),
      });
      if (response.status === 409) {
        setStatus("reportStale");
        return;
      }
      if (!response.ok || response.headers.get("Content-Type") !== "application/pdf") throw new Error();
      const filename = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1];
      downloadFile(await response.blob(), filename ?? report.kind + "-" + locale + ".pdf");
      setStatus("downloaded");
      setOpen(false);
    } catch {
      setStatus("downloadError");
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  return <div className="space-y-1">
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger render={<Button type="button" disabled={busy} className="min-h-11 max-w-full whitespace-normal" />}>
        <Download aria-hidden="true" />{t("download")}
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="atelier-overlay rounded-lg border-t-2 border-t-accent sm:max-w-md">
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{t("reportLanguageHelp")}</DialogDescription></DialogHeader>
        <fieldset disabled={busy} className="min-w-0 space-y-2">
          <legend className="mb-2 text-sm font-semibold">{t("reportLanguage")}</legend>
          {languages.map(language => <label key={language.code}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border bg-field px-3 py-2 has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:outline-2 has-focus-visible:outline-ring">
            <input type="radio" name="report-language" value={language.code} checked={locale === language.code}
              onChange={() => setLocale(language.code)} className="size-4 shrink-0 accent-primary" />
            <span lang="en">{language.english} — </span><span lang={language.code}>{language.native}</span>
          </label>)}
        </fieldset>
        {busy && <p role="status" className="text-sm text-muted-foreground">{t("generatingReport")}</p>}
        {status && status !== "downloaded" && <p role="alert" className="text-sm text-destructive">{t(status)}</p>}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" disabled={busy} />}>{t("cancelReport")}</DialogClose>
          <Button type="button" loading={busy} disabled={busy} onClick={() => void download()}><Download aria-hidden="true" />{t("downloadPdf")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <p role="status" className="text-sm text-muted-foreground empty:hidden">{!open && status ? t(status) : ""}</p>
  </div>;
}
