"use client";

import { ClipboardCheck, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { productJourney } from "@/features/workspace/product-journey";
import type { ConsultantProduct } from "@/features/export-consultant/product-context";
import { searchConsultantProducts } from "@/features/export-consultant/server/product-actions";
import type { ReadinessError } from "./contract";
import { disclosure, ReadinessResults, useReadinessFormat } from "./results";
import { useReadiness } from "./use-readiness";
import "@/features/workspace/intelligence.css";

const field = "min-h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function Issue({ code }: { code: ReadinessError }) {
  const t = useTranslations("ExportReadiness");
  const to = { AUTH_REQUIRED: "/login", FORBIDDEN: "/login", PROFILE_REQUIRED: "/account", ONBOARDING_REQUIRED: "/onboarding" } as const;
  const path = Object.hasOwn(to, code) ? to[code as keyof typeof to] : undefined;
  return <div role="alert" className="space-y-1 border-s-2 border-destructive ps-3 text-sm leading-relaxed">
    <p>{t(`errors.${code}`)}</p>
    {path && <Link prefetch={false} href={path} className="inline-flex min-h-11 items-center font-medium text-primary underline focus-visible:outline-2 focus-visible:outline-ring">{t("continue")}</Link>}
  </div>;
}

export function ReadinessWorkspace({ initialProduct, initialProducts, initialCursor, initialError, suggestedTarget, consultantLabel }: {
  initialProduct?: ConsultantProduct; initialProducts: ConsultantProduct[]; initialCursor: string | null; initialError?: ReadinessError;
  suggestedTarget: string; consultantLabel: string;
}) {
  const t = useTranslations("ExportReadiness");
  const { country } = useReadinessFormat();
  const [product, setProduct] = useState(initialProduct);
  const [products, setProducts] = useState(initialProducts);
  const [cursor, setCursor] = useState(initialCursor);
  const [query, setQuery] = useState("");
  const [applied, setApplied] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<ReadinessError>();
  const [entryError, setEntryError] = useState(initialError);
  const searchSequence = useRef(0);
  const readiness = useReadiness(product?.id);
  const { context, result } = readiness;
  const checked = context.kind === "ready" || context.kind === "review" ? context.data : undefined;
  const journey = product && context.kind === "ready" ? productJourney(product.id, readiness.target) : undefined;
  const eligible = checked?.readiness_scope === "pilot";
  const marketScope = checked?.market_options.find((row) => row.jurisdiction === readiness.target)?.advertised_scope;
  const suggested = product?.id === initialProduct?.id && checked?.market_options.some((row) => row.jurisdiction === suggestedTarget);
  const assessable = context.kind === "ready" && eligible && result.kind !== "pending";
  const options = product && !products.some((row) => row.id === product.id) ? [product, ...products] : products;

  useEffect(() => () => { searchSequence.current++; }, []);

  async function search(term: string, next?: string) {
    const sequence = ++searchSequence.current;
    setSearching(true);
    setSearchError(undefined);
    setEntryError(undefined);
    try {
      const data = await searchConsultantProducts({ q: term, cursor: next });
      if (sequence !== searchSequence.current) return;
      if (data.kind !== "ready") {
        setSearchError(data.kind === "session" ? "AUTH_REQUIRED" : "SERVICE_UNAVAILABLE");
        return;
      }
      setProducts(data.items);
      setCursor(data.nextCursor);
      setApplied(term);
    } catch {
      if (sequence === searchSequence.current) setSearchError("NETWORK_ERROR");
    } finally {
      if (sequence === searchSequence.current) setSearching(false);
    }
  }

  function choose(id: string) {
    if (id === product?.id) return;
    setEntryError(undefined);
    readiness.reset();
    setProduct(options.find((row) => row.id === id));
  }

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (assessable) void readiness.assess();
  }

  return <>
    <header className="workspace-heading intelligence-heading flex items-start gap-3 sm:gap-4">
      <div className="intelligence-heading-icon">
        <ClipboardCheck className="size-5" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <h1 className="workspace-title">{t("title")}</h1>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">{t("intro")}</p>
      </div>
    </header>
    <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(15rem,20rem)_minmax(0,1fr)] xl:gap-8">
      <section className="workspace-panel intelligence-panel intelligence-context space-y-4 p-4 sm:p-5" aria-labelledby="readiness-context">
        <h2 id="readiness-context" className="atelier-display text-xl">{t("context")}</h2>
        {entryError && <Issue code={entryError} />}
        <form className="space-y-4" onSubmit={start}>
          <label className="grid gap-1.5 text-sm font-semibold">{t("product")}
            <select value={product?.id ?? ""} onChange={(event) => choose(event.target.value)} className={field}>
              <option value="">{t("chooseProduct")}</option>
              {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select>
          </label>
          {options.length === 0 && !searching && !entryError && !searchError && <p role="status" className="text-sm text-muted-foreground">{t(applied ? "noMatches" : "noProducts")}</p>}
          <label className="grid gap-1.5 text-sm font-semibold">{t("destination")}
            <select id="readiness-destination" value={readiness.target} className={field} disabled={!eligible || context.kind !== "ready"}
              aria-describedby="readiness-market-scope" onChange={(event) => readiness.selectTarget(event.target.value)}>
              <option value="">{t("noDestination")}</option>
              {checked?.market_options.map((option) => <option key={option.jurisdiction} value={option.jurisdiction}>{country(option.jurisdiction)}</option>)}
            </select>
          </label>
          {suggested && !readiness.target && eligible && context.kind === "ready" && <Button type="button" variant="outline"
            className="h-auto min-h-11 whitespace-normal" onClick={() => {
              readiness.selectTarget(suggestedTarget);
              document.getElementById("readiness-destination")?.focus();
            }}>{t("useDestination", { destination: country(suggestedTarget) })}</Button>}
          <div id="readiness-market-scope" className="-mt-2 space-y-1 text-xs leading-relaxed text-muted-foreground">
            {marketScope && <p className="font-semibold">{t(`scope.${marketScope}`)}</p>}
            <p>{t("selectionLimit")}</p>
          </div>
          {product && (context.kind === "initial" || context.kind === "loading") && <p role="status" className="text-sm text-muted-foreground">{t("availabilityLoading")}</p>}
          {checked && <details className="workflow-disclosure">
            <summary>{t("assessmentDetails")}</summary>
            <dl className="grid grid-cols-2 gap-2 text-xs">
            <div><dt className="text-muted-foreground">{t("businessRevision")}</dt><dd className="mt-1 font-semibold tabular-nums">{checked.business_revision}</dd></div>
            <div><dt className="text-muted-foreground">{t("productRevision")}</dt><dd className="mt-1 font-semibold tabular-nums">{checked.product_revision}</dd></div>
            </dl>
          </details>}
          {checked && !eligible && <p role="status" className="text-sm">{t("unsupportedProduct")}</p>}
          {context.kind === "error" && <div className="space-y-2"><Issue code={context.code} />
            {!["AUTH_REQUIRED", "FORBIDDEN", "PROFILE_REQUIRED", "ONBOARDING_REQUIRED", "RESOURCE_NOT_FOUND"].includes(context.code) &&
              <Button type="button" variant="outline" className="min-h-11 whitespace-normal" onClick={readiness.refresh}>{t("refresh")}</Button>}
          </div>}
          {context.kind === "review" && eligible && <div className="space-y-2 border-s-2 border-accent ps-3">
            <p role="status" className="text-sm">{t("reviewRevision")}</p>
            <Button type="button" variant="outline" className="min-h-11 whitespace-normal" onClick={readiness.confirm}>{t("confirm")}</Button>
          </div>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="min-h-11 max-w-full whitespace-normal" loading={result.kind === "pending"} disabled={!assessable}>{t("assess")}</Button>
            {result.kind === "pending" && <Button type="button" variant="outline" className="min-h-11 whitespace-normal" onClick={readiness.cancel}>{t("cancel")}</Button>}
          </div>
        </form>
        {journey && <nav aria-label={t("productNavigation")} className="flex flex-wrap gap-x-4 border-t pt-2">
          <Link href={journey.detail} prefetch={false} className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline focus-visible:outline-2 focus-visible:outline-ring">{t("reviewProduct")}</Link>
          <Link href={journey.consultant} prefetch={false} className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline focus-visible:outline-2 focus-visible:outline-ring">{consultantLabel}</Link>
          <Link href={journey.dashboard} prefetch={false} className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline focus-visible:outline-2 focus-visible:outline-ring">{t("returnDashboard")}</Link>
        </nav>}
        <details className="group border-t pt-1">
          <summary className={disclosure}>{t("searchCatalogue")}<Search className="size-4 shrink-0" aria-hidden="true" /></summary>
          <form role="search" aria-label={t("searchCatalogue")} className="mt-2 space-y-2"
            onSubmit={(event) => { event.preventDefault(); void search(query); }}>
            <label className="grid gap-1.5 text-sm font-medium">{t("searchLabel")}
              <input type="search" maxLength={100} className={field} value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="outline" className="min-h-11 whitespace-normal">{t("search")}</Button>
              {cursor && <Button type="button" variant="ghost" className="min-h-11 whitespace-normal" onClick={() => void search(applied, cursor)}>{t("nextProducts")}</Button>}
            </div>
          </form>
          {searching && <p role="status" className="mt-2 text-sm text-muted-foreground">{t("searching")}</p>}
          {searchError && <Issue code={searchError} />}
          <Link href="/products" prefetch={false} className={buttonVariants({ variant: "link", className: "min-h-11 ps-0" })}>{t("catalogue")}</Link>
        </details>
      </section>
      <div className="min-w-0">
        {result.kind === "ready" ? <><p className="sr-only" role="status">{t("ready")}</p><ReadinessResults assessment={result.data} productName={product?.name} /></>
          : <section className="workspace-panel intelligence-panel space-y-3 p-4 sm:p-5" aria-labelledby="readiness-result-state">
            <h2 id="readiness-result-state" className="atelier-display text-xl">{t("summary")}</h2>
            {result.kind === "error" ? <Issue code={result.code} /> : <p role="status" className="max-w-prose text-sm leading-relaxed text-muted-foreground">
              {t(result.kind === "pending" ? "assessing" : result.kind === "cancelled" ? "cancelled" : "awaiting")}
            </p>}
            {result.kind === "pending" && <div className="h-2 max-w-sm rounded-sm bg-secondary motion-safe:animate-pulse" aria-hidden="true" />}
          </section>}
      </div>
    </div>
  </>;
}
