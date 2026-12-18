"use client";

import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { csvCell, downloadFile } from "./contract";

export function CsvButton({ records }: { records: (string | number)[][] }) {
  const t = useTranslations("Enhancements");
  return <Button variant="outline" type="button" onClick={() => {
    const content = records.map(row => row.map(csvCell).join(",")).join("\r\n");
    downloadFile(new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" }), "data-quality-" + new Date().toISOString().slice(0, 10) + ".csv");
  }}><Download aria-hidden="true" />{t("csv")}</Button>;
}
