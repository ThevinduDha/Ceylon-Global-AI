
"use client";

import { ChartNoAxesCombined, ChartSpline, Layers3, LayoutGrid, ScanSearch } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type KeyboardEvent } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { consultantHref } from "@/features/export-consultant/handoff";
import { productJourney } from "@/features/workspace/product-journey";
import { productImageHref, type ProductDetail, type ProductSummary } from "@/features/products/product-contract";
import { ProductStatus } from "@/features/products/product-list";
import { ProductPhoto } from "@/features/products/product-media";
import { currency, destinationQuery, market, markets, nativeCurrency, subtypes, type Costs, type Currency, type Market, type Output, type OwnerPrice, type Scope } from "./contract";
import { Findings, Matches, MatchLimit, Overview } from "./market-results";
import { AnalysisStatus, Field, control, heading, panel, useMarketLabels } from "./presentation";
import { AskingPriceForm, AskingPrices, CostForm } from "./pricing";
import { TradeContext } from "./trade-context";
import { useAnalysis } from "./use-analysis";

const views = [
  { id: "overview", icon: LayoutGrid }, { id: "matches", icon: Layers3 },
  { id: "pricing", icon: ChartNoAxesCombined }, { id: "insights", icon: ChartSpline },
] as const;
type View = (typeof views)[number]["id"];
type Position = { price?: OwnerPrice; newCondition: boolean };
const actionStyle = "h-auto min-h-11 max-w-full py-2 whitespace-normal";

export function MarketWorkspace({ initialProduct: product, initialDestination, catalogue, consultantLabel, readinessLabel, initialView, pricingLabel }: {
  initialProduct: ProductDetail; initialDestination?: Market; catalogue: ProductSummary[]; consultantLabel: string;
  readinessLabel: string; initialView: "overview" | "pricing"; pricingLabel?: string;
}) {
  const router = useRouter();
  const { t, code, number } = useMarketLabels();
  const products = useTranslations("Products");
  const [target, setTarget] = useState<Market>(initialDestination ?? "USA");
  const [destinationChosen, setDestinationChosen] = useState(Boolean(initialDestination));
  const [unit, setUnit] = useState<Currency>(nativeCurrency[initialDestination ?? "USA"]);
  const [mode, setMode] = useState<Scope["evidence_mode"]>("observed");
  const [type, setType] = useState<Scope["comparison_type"]>();
  const [view, setView] = useState<View>(initialView);
  const [staleRevision, setStaleRevision] = useState<number>();
  const [refreshing, startRefresh] = useTransition();
  const refresh = useCallback(() => startRefresh(() => router.refresh()), [router]);
  const markStale = useCallback(() => {
    setStaleRevision(product.revision);
    refresh();
  }, [product.revision, refresh]);
  const stale = staleRevision === product.revision;
  const revised = staleRevision !== undefined && !stale;
  const scope = useMemo<Scope>(() => ({
    expected_revision: product.revision, target_market: target, currency: unit,
    offer_basis: "each", evidence_mode: mode, comparison_type: type,
  }), [product.revision, target, unit, mode, type]);
  const productPath = "/products/" + product.id;
  const journey = productJourney(product.id, destinationChosen ? target : undefined);
  const choices = [product, ...catalogue.filter((item) => item.id !== product.id && item.status !== "archived")];
  const types = (Object.keys(subtypes) as NonNullable<Scope["comparison_type"]>[]).filter((key) => subtypes[key] === product.category);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const modeControl = useRef<HTMLSelectElement>(null);
  const [selectingProduct, startProductSelection] = useTransition();
  function navigateTab(event: KeyboardEvent, index: number) {
    const next = event.key === "Home" ? 0 : event.key === "End" ? views.length - 1 :
      event.key === "ArrowLeft" ? (index + views.length - 1) % views.length :
      event.key === "ArrowRight" ? (index + 1) % views.length : null;
    if (next === null) return;
    event.preventDefault();
    setView(views[next].id);
    tabRefs.current[next]?.focus();
  }
  function go(next: View) {
    setView(next);
    tabRefs.current[views.findIndex(({ id }) => id === next)]?.focus();
  }

  return <div className="space-y-5 sm:space-y-6">
    <header className="workspace-heading intelligence-heading space-y-1">
      <nav aria-label={t("breadcrumb")} className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Link href="/market-intelligence" prefetch={false} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{t("catalogue")}</Link>
        <span aria-hidden="true">/</span>
        <Link href={productPath + destinationQuery(destinationChosen ? target : undefined)} prefetch={false} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{product.name}</Link>
      </nav>
      <div className="space-y-2">
        <div className="flex min-w-0 items-center gap-3">
          <span className="intelligence-heading-icon"><ChartNoAxesCombined size={19} aria-hidden="true" /></span>
          <h1 className="workspace-title">{view === "pricing" ? pricingLabel ?? t("tabs.pricing") : t("title")}</h1>
        </div>
        <p className="max-w-prose text-sm/relaxed text-muted-foreground">{t("description")}</p>
        <nav aria-label={t("context")} className="flex flex-wrap gap-2">
          <Link href={consultantHref(product.id, destinationChosen ? target : undefined)} prefetch={false}
            className={buttonVariants({ variant: "outline", className: actionStyle + " intelligence-header-action" })}>{consultantLabel}</Link>
          <Link href={journey.readiness} prefetch={false}
            className={buttonVariants({ variant: "outline", className: actionStyle + " intelligence-header-action" })}>{readinessLabel}</Link>
        </nav>
      </div>
    </header>
    <section aria-label={t("context")} className="workspace-panel intelligence-panel intelligence-context grid items-start gap-4 p-3 sm:p-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="grid min-w-0 grid-cols-[4rem_minmax(0,1fr)] gap-3 rounded-md bg-secondary p-3 text-secondary-foreground sm:grid-cols-[5rem_minmax(0,1fr)]">
        <ProductPhoto key={product.primary_image?.id} decorative={!product.primary_image}
          src={product.primary_image ? productImageHref(product.id, product.primary_image.id) : undefined}
          alt={product.primary_image?.alt_text || product.name} unavailable="" sizes="80px"
          className="size-16 rounded-sm sm:size-20" />
        <div className="min-w-0 space-y-1.5">
          <h2 className={heading + " wrap-anywhere"}>{product.name}</h2>
          <p className="text-sm text-muted-foreground">{products("categories." + product.category)} · {products("crafts." + product.craft_type)}</p>
          <div className="flex flex-wrap items-center gap-2 text-sm"><ProductStatus status={product.status} />
            <span>{t("revision", { revision: number.format(product.revision) })}</span></div>
          {(product.colours.length > 0 || product.materials.length > 0 || product.production_technique) &&
            <p className="text-xs text-muted-foreground">{[
              ...product.colours.map((colour) => products("colours." + colour)),
              ...product.materials.map((material) => products("materials." + material)),
              product.production_technique && products("techniques." + product.production_technique),
            ].filter(Boolean).join(" · ")}</p>}
          <dl className="grid grid-cols-1 gap-x-4 gap-y-1 border-t pt-2 text-xs min-[420px]:grid-cols-2">
            {[
              [products("availabilityLabel"), product.availability && products("availability." + product.availability)],
              [products("minimumOrder"), product.minimum_order_quantity === null ? null : number.format(product.minimum_order_quantity)],
              [products("leadTime"), product.lead_time_days === null ? null : products("days", { count: product.lead_time_days })],
            ].filter(([, value]) => value !== null).map(([label, value]) => <div key={label}>
              <dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd>
            </div>)}
          </dl>
        </div>
      </div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <Field label={t("productLabel")}><select className={control} value={product.id} disabled={selectingProduct} onChange={(event) => {
          const selected = event.target.value;
          const next = productJourney(selected, destinationChosen ? target : undefined);
          startProductSelection(() => router.push(view === "pricing" ? next.pricing : next.market));
        }}>
          {choices.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select></Field>
        <Field label={t("marketLabel")}><select className={control + " bg-secondary font-semibold text-secondary-foreground"} value={target} onChange={(event) => {
          const selected = market.parse(event.target.value);
          setTarget(selected);
          setUnit(nativeCurrency[selected]);
          setDestinationChosen(true);
          const updatedJourney = productJourney(product.id, selected);
          window.history.replaceState(null, "", view === "pricing" ? updatedJourney.pricing : updatedJourney.market);
        }}>
          {markets.map((value) => <option key={value} value={value}>{t("markets." + value)} · {nativeCurrency[value]}</option>)}
        </select></Field>
        <details className="workflow-disclosure sm:col-span-2">
          <summary>{t("analysisOptions")}</summary>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <Field label={t("modeLabel")}><select ref={modeControl} className={control} value={mode} onChange={(event) => setMode(event.target.value === "synthetic_demo" ? "synthetic_demo" : "observed")}>
          <option value="observed">{t("modes.observed")}</option><option value="synthetic_demo">{t("modes.synthetic_demo")}</option>
        </select></Field>
        <Field label={t("subtypeLabel")}><select className={control} value={type ?? ""} disabled={!types.length}
          onChange={(event) => setType(types.find((key) => key === event.target.value))}>
          <option value="">{t(types.length ? "useConfirmation" : "taxonomyUnavailable")}</option>
          {types.map((key) => <option key={key} value={key}>{code(key)}</option>)}
        </select></Field>
        <Field label={t("currencyLabel")}><select className={control} value={unit} onChange={(event) => setUnit(currency.parse(event.target.value))}>
          {currency.options.map((value) => <option key={value}>{value}</option>)}
        </select></Field>
        <div className="flex flex-wrap items-center justify-between gap-x-3 text-xs text-muted-foreground">
          <span>{t("each")}</span>
          <Link href="/market-intelligence" prefetch={false} className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">{t("browseCatalogue")}</Link>
        </div>
          </div>
        </details>
      </div>
    </section>
    {selectingProduct && <p role="status" className="text-sm text-muted-foreground">{t("loadingProduct")}</p>}
    {mode === "synthetic_demo" && <p role="status" className="rounded-sm border-s-2 border-accent bg-secondary px-3 py-2 text-sm text-secondary-foreground">{t("fictionalNotice")}</p>}
    <div role="tablist" aria-label={t("analyticalViews")} className="workspace-panel intelligence-panel grid grid-cols-2 gap-1 p-1 sm:flex sm:flex-wrap">
      {views.map(({ id, icon: Icon }, index) => <button key={id} ref={(node) => { tabRefs.current[index] = node; }}
        type="button" role="tab" id={"market-tab-" + id} aria-selected={id === view} aria-controls={"market-panel-" + id}
        tabIndex={id === view ? 0 : -1} onClick={() => setView(id)} onKeyDown={(event) => navigateTab(event, index)}
        className="tab-control px-2 sm:px-3">
        <Icon aria-hidden="true" className="size-4 shrink-0" />{t("tabs." + id)}
      </button>)}
    </div>
    {stale ? views.map(({ id }) => <ViewPanel key={id} id={id} view={view}>
      {id === view && <div role="alert" className={panel + " space-y-3"}>
        <p>{code("PRODUCT_VERSION_CONFLICT")}</p><Button disabled={refreshing} onClick={refresh}>{t("reloadProduct")}</Button>
      </div>}
    </ViewPanel>) : <>
      {revised && <p role="status" className="text-sm text-muted-foreground">{t("productRefreshed")}</p>}
      <MarketAnalyses key={JSON.stringify(scope)} scope={scope} product={product} view={view}
        editHref={journey.editor} studioHref={journey.studio}
        stale={markStale} selectDemo={() => {
          const options = modeControl.current?.closest("details");
          if (options) options.open = true;
          modeControl.current?.focus();
          setMode("synthetic_demo");
        }} go={go} />
    </>}
  </div>;
}

function MarketAnalyses({ scope, product, view, editHref, studioHref, stale, selectDemo, go }: {
  scope: Scope; product: ProductDetail; view: View; editHref: string; studioHref: string;
  stale: () => void; selectDemo: () => void; go: (view: View) => void;
}) {
  const { t, code } = useMarketLabels();
  const availability = useAnalysis(product.id, "availability", stale);
  const loadAvailability = availability.run;
  useEffect(() => { void loadAvailability(scope); }, [loadAvailability, scope]);
  const [limit, setLimit] = useState(10);
  const [comparison, setComparison] = useState<Market | "">("");
  const [position, setPosition] = useState<Position>({ newCondition: false });
  const [askingResult, setAskingResult] = useState<{ key: string; data?: Output<"pricing"> }>();
  const optional = useMemo(() => ({
    owner_asking_price: position.price, comparison_condition: position.newCondition ? "new" as const : undefined,
  }), [position]);
  const askingKey = JSON.stringify(optional);
  return <>
    <ViewPanel id="overview" view={view}>
      {availability.data?.comparison_type && <p className="text-sm font-medium">{t("resolvedSubtype")} {code(availability.data.comparison_type)} · {code(availability.data.comparison_type_origin)}</p>}
      <AnalysisStatus {...availability} result={Boolean(availability.data)} retry={() => availability.run(scope)} />
      {availability.data && <Overview data={availability.data} editHref={editHref} studioHref={studioHref} selectDemo={selectDemo} go={go} />}
      {availability.data && scope.evidence_mode === "observed" &&
        <TradeContext destination={scope.target_market} observations={availability.data.trade_context?.observations} showChart={view === "overview"} />}
    </ViewPanel>
    <ViewPanel id="matches" view={view}>
      <div className="max-w-52"><MatchLimit limit={limit} onChange={setLimit} /></div>
      <MatchAnalysis key={limit} productId={product.id} scope={scope} limit={limit} stale={stale} />
    </ViewPanel>
    <ViewPanel id="pricing" view={view}>
      <CostAnalysis product={product} scope={scope} stale={stale} comparisonData={askingResult?.key === askingKey ? askingResult.data : undefined} comparison={
        <section className={panel + " space-y-4"}>
          <div><h3 className={heading}>{t("askingTitle")}</h3><p className="mt-1 text-sm text-muted-foreground">{t("askingHelp")}</p></div>
          <AskingPriceForm product={product} value={position.price} compareNew={position.newCondition} scope={scope}
            apply={(price, newCondition) => setPosition({ price, newCondition })} />
          <AskingAnalysis key={askingKey} productId={product.id} scope={scope} optional={optional} stale={stale}
            resultKey={askingKey} onResult={setAskingResult} />
        </section>
      } />
    </ViewPanel>
    <ViewPanel id="insights" view={view}>
      <div className={panel + " intelligence-context grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]"}>
      <p className="max-w-prose text-sm/relaxed text-muted-foreground">{t("insightsHelp")}</p>
      <Field label={t("comparisonMarket")}><select className={control} value={comparison}
        onChange={(event) => setComparison(market.safeParse(event.target.value).data ?? "")}>
        <option value="">{t("noComparison")}</option>
        {markets.filter((value) => value !== scope.target_market).map((value) =>
          <option key={value} value={value}>{t("markets." + value)} · {nativeCurrency[value]}</option>)}
      </select></Field></div>
      <GapAnalysis key={comparison + JSON.stringify(optional)} productId={product.id} scope={scope} optional={optional}
        comparison={comparison} stale={stale} editHref={editHref} studioHref={studioHref} />
    </ViewPanel>
  </>;
}

function ViewPanel({ id, view, children }: { id: View; view: View; children: React.ReactNode }) {
  const { t } = useMarketLabels();
  return <section id={"market-panel-" + id} role="tabpanel" aria-labelledby={"market-tab-" + id}
    hidden={id !== view} tabIndex={0}
    className="space-y-4 rounded-sm focus-visible:outline-2 focus-visible:outline-ring motion-safe:[&:not([hidden])]:animate-in motion-safe:[&:not([hidden])]:fade-in motion-safe:[&:not([hidden])]:duration-200">
    <h2 className={heading}>{t("tabs." + id)}</h2>
    {children}
  </section>;
}

function MatchAnalysis({ productId, scope, limit, stale }: { productId: string; scope: Scope; limit: number; stale: () => void }) {
  const { t } = useMarketLabels();
  const analysis = useAnalysis(productId, "matches", stale);
  const run = () => analysis.run({ ...scope, limit, signal_policy: "available" });
  return <>
    <Button className={actionStyle} onClick={run} loading={analysis.pending}>{!analysis.pending && <ScanSearch aria-hidden="true" />}{t("findMatches")}</Button>
    <AnalysisStatus {...analysis} result={Boolean(analysis.data)} retry={run} />
    {analysis.data && <Matches data={analysis.data} />}
  </>;
}

function CostAnalysis({ product, scope, stale, comparison, comparisonData }: { product: ProductDetail; scope: Scope; stale: () => void; comparison: React.ReactNode; comparisonData?: Output<"pricing"> }) {
  const analysis = useAnalysis(product.id, "pricing", stale);
  const previous = useRef<Costs | undefined>(undefined);
  return <CostForm product={product} calculation={analysis} comparison={comparison} comparisonData={comparisonData} calculate={(costs) => {
    previous.current = costs;
    void analysis.run({ ...scope, costs });
  }} retry={() => { if (previous.current) void analysis.run({ ...scope, costs: previous.current }); }} />;
}

type OptionalPosition = { owner_asking_price?: OwnerPrice; comparison_condition?: "new" };

function AskingAnalysis({ productId, scope, optional, stale, resultKey, onResult }: {
  productId: string; scope: Scope; optional: OptionalPosition; stale: () => void;
  resultKey: string; onResult: (result: { key: string; data?: Output<"pricing"> }) => void;
}) {
  const { t } = useMarketLabels();
  const analysis = useAnalysis(productId, "pricing", stale);
  useEffect(() => { onResult({ key: resultKey, data: analysis.data }); }, [resultKey, analysis.data, onResult]);
  const run = () => analysis.run({ ...scope, ...optional });
  return <>
    <Button variant="outline" className={actionStyle} onClick={run} loading={analysis.pending}>{t("checkPrices")}</Button>
    <AnalysisStatus {...analysis} result={Boolean(analysis.data)} retry={run} />
    {analysis.data && <AskingPrices data={analysis.data} />}
  </>;
}

function GapAnalysis({ productId, scope, optional, comparison, stale, editHref, studioHref }: {
  productId: string; scope: Scope; optional: OptionalPosition; comparison: Market | "";
  stale: () => void; editHref: string; studioHref: string;
}) {
  const { t } = useMarketLabels();
  const analysis = useAnalysis(productId, "gaps", stale);
  const run = () => analysis.run({
    ...scope, ...optional,
    ...(comparison && { comparison_market: comparison, comparison_currency: nativeCurrency[comparison] }),
  });
  return <>
    <Button className={actionStyle} onClick={run} loading={analysis.pending}>{t("checkInsights")}</Button>
    <AnalysisStatus {...analysis} result={Boolean(analysis.data)} retry={run} />
    {analysis.data && <Findings data={analysis.data} editHref={editHref} studioHref={studioHref} />}
  </>;
}
