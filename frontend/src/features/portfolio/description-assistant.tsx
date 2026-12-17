"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { categories, crafts } from "@/features/products/product-contract";
import { materials } from "@/features/products/product-edit-contract";
import { locales, resolveLocale } from "@/i18n/locales";

import { descriptionRequest, descriptionResponse } from "./portfolio-contract";

export function DescriptionAssistant({ disabled, onUse }: { disabled: boolean; onUse: (text: string) => void }) {
  const t = useTranslations("Portfolio.assistance");
  const products = useTranslations("Products");
  const locale = useLocale();
  const [language, setLanguage] = useState<string>(resolveLocale(locale));
  const [craft, setCraft] = useState("");
  const [category, setCategory] = useState("");
  const [material, setMaterial] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [draft, setDraft] = useState<{ language: string; description: string } | null>(null);
  const [state, setState] = useState<"idle" | "working" | "unavailable">("idle");
  const active = useRef<AbortController | null>(null);
  const busy = state === "working";
  const select = "atelier-field min-h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-sm";

  useEffect(() => () => active.current?.abort(), []);

  function reset() {
    setDraft(null);
    setState("idle");
  }

  function cancel() {
    active.current?.abort();
    active.current = null;
    setState("idle");
  }

  async function generate() {
    if (active.current) return;
    const facts = descriptionRequest.safeParse({
      language, craft, category: category || undefined, material: material || undefined, confirmed,
    });
    if (!facts.success) return;
    const controller = new AbortController();
    active.current = controller;
    setDraft(null);
    setState("working");
    try {
      const response = await fetch("/api/portfolio/description", {
        method: "POST", body: JSON.stringify(facts.data), headers: { "Content-Type": "application/json" },
        cache: "no-store", redirect: "error", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(35_000)]),
      });
      if (!response.ok) throw new Error();
      const result = descriptionResponse.parse(await response.json());
      if (result.language !== language) throw new Error();
      if (active.current === controller) {
        setDraft(result);
        setState("idle");
      }
    } catch {
      if (active.current === controller && !controller.signal.aborted) setState("unavailable");
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  return <details className="group rounded-md border bg-muted/35 px-3 open:pb-3">
    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-sm py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
      {t("title")}
      <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" />
    </summary>
    <p className="mb-3 text-sm text-muted-foreground">{t("help")}</p>
    <fieldset disabled={disabled || busy} className="space-y-3">
      <legend className="sr-only">{t("facts")}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">{t("language")}
          <select className={select} value={language} onChange={(event) => { setLanguage(event.target.value); reset(); }}>
            {locales.map((code) => <option key={code} value={code}>{t("languages." + code)}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">{t("craft")}
          <select className={select} value={craft} onChange={(event) => { setCraft(event.target.value); setConfirmed(false); reset(); }}>
            <option value="">{t("chooseCraft")}</option>
            {crafts.map((code) => <option key={code} value={code}>{products("crafts." + code)}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">{t("category")}
          <select className={select} value={category} onChange={(event) => { setCategory(event.target.value); setConfirmed(false); reset(); }}>
            <option value="">{t("omit")}</option>
            {categories.map((code) => <option key={code} value={code}>{products("categories." + code)}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">{t("material")}
          <select className={select} value={material} onChange={(event) => { setMaterial(event.target.value); setConfirmed(false); reset(); }}>
            <option value="">{t("omit")}</option>
            {materials.filter((code) => code !== "other").map((code) => <option key={code} value={code}>{products("materials." + code)}</option>)}
          </select>
        </label>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
        {t("confirm")}
      </label>
      <Button type="button" variant="outline" disabled={!craft || !confirmed} onClick={() => void generate()}>
        {t(draft ? "regenerate" : "generate")}
      </Button>
    </fieldset>
    {busy && <div className="mt-3 flex flex-wrap items-center gap-2">
      <p role="status" className="text-sm">{t("working")}</p>
      <Button type="button" variant="ghost" onClick={cancel}>{t("cancel")}</Button>
    </div>}
    {state === "unavailable" && <p role="alert" className="mt-3 text-sm text-destructive">{t("unavailable")}</p>}
    {draft && <section className="mt-3 space-y-2 border-t pt-3" aria-label={t("draft")}>
      <p role="status" className="text-sm font-medium">{t("draft")}</p>
      <p lang={draft.language} dir="auto" className="text-sm">{draft.description}</p>
      <Button type="button" variant="outline" disabled={disabled || !confirmed} onClick={() => onUse(draft.description)}>
        {t("use")}
      </Button>
    </section>}
  </details>;
}
