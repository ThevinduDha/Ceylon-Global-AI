"use client";

import { Package, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { locales, type Locale } from "@/i18n/locales";

import { targets, type Target } from "./handoff";
import type { ConsultantProduct, ProductContextResult } from "./product-context";
import { refreshConsultantProduct, searchConsultantProducts } from "./server/product-actions";

export type ResponseLanguage = Locale | "";
export const consultantField = "min-h-11 w-full min-w-0 rounded-md border border-input bg-field px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function ConsultationContext({ context, attached, blocked, change, locale, setLocale, target, setTarget, suggestedTarget }: {
  context: ProductContextResult; blocked: boolean; change: (context: ProductContextResult) => void;
  attached: boolean; locale: ResponseLanguage; setLocale: (locale: ResponseLanguage) => void;
  target: Target; setTarget: (target: Target) => void; suggestedTarget: Target;
}) {
  const t = useTranslations("ExportConsultant");
  const products = useTranslations("Products");
  const [picker, setPicker] = useState(false);
  const [term, setTerm] = useState("");
  const [search, setSearch] = useState<Awaited<ReturnType<typeof searchConsultantProducts>>>();
  const [applied, setApplied] = useState("");
  const [laterPage, setLaterPage] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refresh, setRefresh] = useState<Awaited<ReturnType<typeof refreshConsultantProduct>>>();
  const [refreshing, setRefreshing] = useState(false);
  const searchSequence = useRef(0);
  const refreshSequence = useRef(0);
  const searchInput = useRef<HTMLInputElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const selected = context.kind === "ready" ? context.product : undefined;

  async function find(q: string, cursor?: string) {
    const sequence = ++searchSequence.current;
    setLoading(true);
    setApplied(q);
    setLaterPage(Boolean(cursor));
    try {
      const result = await searchConsultantProducts({ q, cursor });
      if (sequence === searchSequence.current) setSearch(result);
    } catch {
      if (sequence === searchSequence.current) setSearch({ kind: "unavailable" });
    } finally {
      if (sequence === searchSequence.current) setLoading(false);
    }
  }

  function togglePicker() {
    setPicker(!picker);
    if (picker) {
      searchSequence.current++;
      setLoading(false);
    } else {
      void find(term);
      requestAnimationFrame(() => searchInput.current?.focus());
    }
  }

  function select(product?: ConsultantProduct) {
    searchSequence.current++;
    refreshSequence.current++;
    setPicker(false);
    setLoading(false);
    setRefresh(undefined);
    setRefreshing(false);
    change(product ? { kind: "ready", product } : { kind: "none" });
    requestAnimationFrame(() => chooseButton.current?.focus());
  }

  function searchProducts(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void find(term);
  }

  async function loadRevision(id: string) {
    const sequence = ++refreshSequence.current;
    setRefreshing(true);
    setRefresh(undefined);
    try {
      const result = await refreshConsultantProduct(id);
      if (sequence === refreshSequence.current) setRefresh(result);
    } catch {
      if (sequence === refreshSequence.current) setRefresh({ kind: "unavailable" });
    } finally {
      if (sequence === refreshSequence.current) setRefreshing(false);
    }
  }

  return <section className="workspace-panel intelligence-panel intelligence-context min-w-0 p-4 sm:p-5" aria-labelledby="consultation-context">
    <h2 id="consultation-context" tabIndex={-1} className="atelier-display text-xl/snug focus-visible:outline-2 focus-visible:outline-ring">{t("context.title")}</h2>
    <p className="mt-1 text-sm/relaxed text-muted-foreground">{t("context.description")}</p>
    <div className="mt-4 space-y-3 border-y border-border py-4">
      <div className="flex gap-2.5">
        <Package aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="text-sm font-semibold wrap-anywhere" dir="auto">{selected?.name ?? t("context.noProduct")}</p>
          {selected && <p className="mt-1 text-xs/relaxed text-muted-foreground">{products(`categories.${selected.category}`)} · {t("context.revision", { revision: selected.revision })}</p>}
        </div>
      </div>
      {context.kind !== "none" && context.kind !== "ready" && <p role="status" className="text-sm/relaxed text-muted-foreground">{t(`context.${context.kind}`)}</p>}
      {blocked && selected && <div className="space-y-2 rounded-md border border-accent bg-muted/50 p-3">
        <p className="text-sm/relaxed">{t("context.reconfirm")}</p>
        <Button type="button" variant="outline" className="min-h-11 whitespace-normal" onClick={() => void loadRevision(selected.id)} disabled={refreshing}>
          {t(refreshing ? "context.refreshing" : "context.refresh")}
        </Button>
        {refresh?.kind === "ready" && <div role="status" className="space-y-2">
          <p className="text-sm wrap-anywhere" dir="auto">{refresh.product.name} · {t("context.revision", { revision: refresh.product.revision })}</p>
          <Button type="button" className="min-h-11 whitespace-normal" onClick={() => select(refresh.product)}>{t("context.confirm")}</Button>
        </div>}
        {refresh && refresh.kind !== "ready" && refresh.kind !== "none" && <p role="status" className="text-sm/relaxed">{t(`context.${refresh.kind}`)}</p>}
      </div>}
      <div className="flex flex-wrap gap-2">
        {selected && !attached && <Button type="button" className="min-h-11 whitespace-normal" onClick={() => select(selected)}>{t("context.attach")}</Button>}
        <Button ref={chooseButton} type="button" variant="outline" aria-expanded={picker} aria-controls="consultant-product-picker"
          className="min-h-11 whitespace-normal" onClick={togglePicker}>{t(picker ? "context.close" : selected ? "context.change" : "context.choose")}</Button>
        {context.kind !== "none" && <Button type="button" variant="ghost" className="min-h-11 whitespace-normal" onClick={() => select()}>{t("context.remove")}</Button>}
      </div>
      <div id="consultant-product-picker" hidden={!picker} className="space-y-3">
        <form onSubmit={searchProducts} className="space-y-2" role="search" aria-label={t("context.search")}>
          <label className="grid gap-1.5 text-sm font-medium">{t("context.search")}
            <input ref={searchInput} type="search" maxLength={100} className={consultantField} value={term} onChange={(event) => setTerm(event.target.value)} />
          </label>
          <Button type="submit" variant="outline" className="min-h-11 whitespace-normal"><Search aria-hidden="true" />{t("context.find")}</Button>
        </form>
        {loading ? <p role="status" className="text-sm text-muted-foreground">{t("context.searching")}</p> : search?.kind === "ready" ? <>
          {search.items.length ? <ul className="max-h-56 divide-y overflow-y-auto rounded-md border">
            {search.items.map((item) => <li key={item.id}>
              <button type="button" className="min-h-11 w-full px-3 py-2 text-start text-sm wrap-anywhere hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                onClick={() => select(item)} disabled={blocked && item.id === selected?.id}>
                <span className="block font-medium" dir="auto">{item.name}</span>
                <span className="block text-xs text-muted-foreground">{products(`categories.${item.category}`)} · {t("context.revision", { revision: item.revision })}</span>
              </button>
            </li>)}
          </ul> : <p role="status" className="text-sm text-muted-foreground">{t("context.empty")}</p>}
          <div className="flex flex-wrap gap-2">
            {search.nextCursor && <Button type="button" variant="ghost" className="min-h-11 whitespace-normal" onClick={() => void find(applied, search.nextCursor ?? undefined)}>{t("context.more")}</Button>}
            {laterPage && <Button type="button" variant="ghost" className="min-h-11 whitespace-normal" onClick={() => void find(applied)}>{t("context.first")}</Button>}
          </div>
        </> : search && <p role="status" className="text-sm text-muted-foreground">{t(`context.${search.kind}`)}</p>}
      </div>
    </div>
    <div className="mt-4 grid gap-4">
      <div className="grid gap-1.5 text-sm font-medium">
        <label htmlFor="consultation-target">{t("context.target")}</label>
        <select id="consultation-target" value={target} onChange={(event) => setTarget(event.target.value as Target)} className={consultantField}>
          <option value="">{t("context.unspecified")}</option>
          {targets.map((code) => <option key={code} value={code}>{t(`context.targets.${code}`)}</option>)}
        </select>
      </div>
      {suggestedTarget && !target && <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" onClick={() => {
        setTarget(suggestedTarget);
        document.getElementById("consultation-target")?.focus();
      }}>
        {t("context.useDestination", { destination: t(`context.targets.${suggestedTarget}`) })}
      </Button>}
      <div className="grid gap-1.5 text-sm font-medium">
        <label htmlFor="consultation-language">{t("context.language")}</label>
        <select id="consultation-language" value={locale} onChange={(event) => setLocale(event.target.value as ResponseLanguage)} className={consultantField}>
          <option value="">{t("context.detect")}</option>
          {locales.map((code) => <option key={code} value={code}>{t(`context.languages.${code}`)}</option>)}
        </select>
      </div>
    </div>
  </section>;
}
