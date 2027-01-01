import { ArrowRight, BadgeCheck, CircleAlert, FilePenLine, Images, Package, Pencil, Plus, Target } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";

import { LotusBloom } from "@/components/shared/lotus-bloom";
import { MetricCard } from "@/components/shared/metric-card";
import { buttonVariants } from "@/components/ui/button";
import type { Business } from "@/features/business/onboarding-contract";
import { productImageHref, type ProductDetail, type ProductPage } from "@/features/products/product-contract";
import { ProductStatus } from "@/features/products/product-list";
import { ProductPhoto } from "@/features/products/product-media";
import { productJourney } from "@/features/workspace/product-journey";
import type { Market } from "@/features/market-intelligence/contract";
import { ArtisanActions, ArtisanInsights } from "./artisan-insights";
import type { ArtisanSummary } from "./actor-contract";

const taskLink = "motion-control flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-sm text-sm/relaxed font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

type Activity = {
  catalogue?: ProductPage;
  portfolio: "draft" | "uninitialized" | "published" | "listed" | "unavailable";
  selected?: ProductDetail;
  selectionIssue?: "missing" | "unavailable";
  destination?: unknown;
};

function WorkspaceSummary({ portfolio, summary }: Pick<Activity, "portfolio"> & { summary?: ArtisanSummary }) {
  const t = useTranslations("Dashboard");
  const a = useTranslations("ActorDashboard");
  const workspace = useTranslations("Workspace");
  const format = useFormatter();
  const count = (status?: "active" | "archived") => summary?.catalogue
    .reduce((sum, row) => !status || row.status === status ? sum + row.count : sum, 0);
  const counts = [
    { label: a("totalProducts"), Icon: Package, count: count() },
    { label: t("activeProducts"), Icon: BadgeCheck, count: count("active"), tone: "emerald" },
    { label: a("archivedProducts"), Icon: FilePenLine, count: count("archived"), tone: "violet" },
  ] as const;

  return <div className="space-y-2">
    <dl className="dashboard-summary">
      {counts.map(({ label, Icon, count, ...style }) => <MetricCard key={label} label={label} icon={<Icon />} {...style}
        value={count === undefined ? a("unavailableShort") : format.number(count)} />)}
      <MetricCard className="dashboard-summary-portfolio" compact tone="cyan" icon={<Images />}
        label={<Link href="/portfolio" prefetch={false} className="rounded-sm underline-offset-4 hover:underline">
          {workspace("portfolio")}
        </Link>} value={portfolio === "listed" ? a("portfolioListed") : t(`portfolio.${portfolio}`)} />
    </dl>
  </div>;
}

function CatalogueSummary({ catalogue, selected, destination }: Activity) {
  const t = useTranslations("Dashboard");
  const workspace = useTranslations("Workspace");
  const products = useTranslations("Products");
  const empty = catalogue?.items.length === 0;

  return <section aria-labelledby="dashboard-catalogue" className="workspace-panel dashboard-panel">
    <h3 id="dashboard-catalogue" className="dashboard-panel-title">
      <Package aria-hidden="true" />{workspace("products")}
    </h3>
    {!catalogue ? <p role="status" className="flex items-start gap-2 text-sm/relaxed text-muted-foreground">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{t("catalogueUnavailable")}
    </p> : empty ? <p className="text-sm/relaxed text-muted-foreground">{t("emptyCatalogue")}</p> :
      <ul className="space-y-2">
        {catalogue.items.slice(0, 6).map((item) => <li key={item.id} className="dashboard-product-row flex items-center gap-2">
          <Link href={productJourney(item.id, destination).dashboard} prefetch={false}
            aria-current={selected?.id === item.id ? "page" : undefined} className={taskLink + " flex-1 py-1"}>
            <ProductPhoto src={item.primary_image ? productImageHref(item.id, item.primary_image.id) : undefined}
              alt="" unavailable="" className="dashboard-catalogue-thumb" sizes="48px" decorative fit="contain" />
            <span className="min-w-0 flex-1">
              <span className="block" dir="auto">{item.name}</span>
              <span className="block text-xs font-normal text-muted-foreground">{products(`categories.${item.category}`)}</span>
            </span>
            <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
          </Link>
          <ProductStatus status={item.status} />
        </li>)}
      </ul>
    }
    <Link href={empty ? "/products/new" : "/products"} prefetch={false}
      className={buttonVariants({ variant: catalogue ? "default" : "outline", className: "min-h-11 w-fit max-w-full whitespace-normal" })}>
      {t(empty ? "createProduct" : "openCatalogue")}<ArrowRight aria-hidden="true" />
    </Link>
  </section>;
}

function ProductFocus({ selected, selectionIssue, destination, catalogue }: Activity) {
  const t = useTranslations("Dashboard");
  const workspace = useTranslations("Workspace");
  const products = useTranslations("Products");
  const links = selected && productJourney(selected.id, destination);
  const missing = selected ? [
    !selected.description && "description", !selected.materials.length && "materials",
    !selected.production_technique && "technique", !selected.images.length && "photos",
  ].filter((key) => key !== false) : [];
  const generalTools = [
    ["/market-intelligence", workspace("markets")],
    ["/export-consultant", workspace("consultant")],
    ["/export-readiness", workspace("readiness")],
  ];
  const tools = selected && links ? [
    [links.studio, t("capabilities.productUnderstanding")], [links.market, workspace("markets")],
    [links.pricing, t("capabilities.pricing")], [links.consultant, workspace("consultant")], [links.readiness, workspace("readiness")],
  ] : generalTools;

  return <section aria-labelledby="dashboard-product" className="workspace-panel dashboard-panel">
    <h3 id="dashboard-product" className="dashboard-panel-title">{t("selectedProduct")}</h3>
    {selectionIssue && <p role="status" className="dashboard-counts text-sm/relaxed">{t(selectionIssue === "missing" ? "selectionMissing" : "selectionUnavailable")}</p>}
    {selected && links ? <>
      <div className="dashboard-product">
        <ProductPhoto key={selected.primary_image?.id}
          src={selected.primary_image ? productImageHref(selected.id, selected.primary_image.id) : undefined}
          alt={selected.primary_image?.alt_text ?? selected.name} unavailable={products("imageUnavailable")}
          className="dashboard-product-photo aspect-4/3" sizes="(min-width: 900px) 270px, 85vw" fit="contain" eager />
        <div className="min-w-0 space-y-2">
          <p className="text-xs/relaxed font-medium text-muted-foreground">{products(`categories.${selected.category}`)} · {products(`crafts.${selected.craft_type}`)}</p>
          <Link href={links.detail} prefetch={false} className={taskLink + " dashboard-product-name w-fit justify-start"}>
            <span dir="auto">{selected.name}</span><ArrowRight aria-hidden="true" className="size-4 shrink-0" />
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <ProductStatus status={selected.status} />
            <Link href={links.editor} prefetch={false} className={buttonVariants({ className: "min-h-11 max-w-full whitespace-normal", size: "sm" })}>
              <Pencil aria-hidden="true" />{t("editProduct")}
            </Link>
          </div>
        </div>
      </div>
      <div className="space-y-2 border-t pt-3 text-sm/relaxed text-muted-foreground">
        <p>{t(missing.length ? "missingFields" : "recordedFields")}</p>
        {missing.length > 0 && <ul className="flex flex-wrap gap-2">{missing.map((key) =>
          <li key={key} className="rounded-sm bg-warning-soft px-2 py-1 text-warning">{t(`fields.${key}`)}</li>)}</ul>}
      </div>
    </> : <p className="text-sm/relaxed text-muted-foreground">
      {t(catalogue?.items.length === 0 ? "noProductToSelect" : "selectProduct")}
    </p>}
    <ul aria-label={t("productTools")} className="dashboard-tools">
      {tools.map(([href, label]) => <li key={href} className="min-w-0">
        <Link href={href} prefetch={false} className={taskLink + " h-full px-2.5 py-1.5 hover:bg-secondary"}>
          <span>{label}</span><ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
        </Link>
      </li>)}
    </ul>
    {selected && <p className="text-sm/relaxed text-muted-foreground">{t("readinessContext")}</p>}
  </section>;
}

export function BusinessOverview({ displayName, business, summary, market = "DEU", ...activity }: {
  displayName: string; business: Business; summary?: ArtisanSummary; market?: Market;
} & Activity) {
  const t = useTranslations("Dashboard");
  const labels = useTranslations("Onboarding");
  const facts = [
    [labels("fields.business_type"), labels(`options.${business.business_type}`)],
    [labels("fields.primary_craft"), (business.primary_crafts ?? [business.primary_craft]).map(craft => labels(`options.${craft}`)).join(", ")],
    [labels("fields.district_code"), labels(`districts.${business.district_code}`)],
    [t("province"), labels(`provinces.${business.province_code}`)],
    [labels("fields.business_stage"), labels(`options.${business.business_stage}`)],
    ...(business.market_experience ? [[labels("fields.market_experience"), labels(`options.${business.market_experience}`)]] : []),
  ];

  return (
    <div className="dashboard-overview">
      <header className="workspace-band dashboard-welcome">
        <LotusBloom size={192} className="dashboard-welcome-lotus" />
        <div className="min-w-0">
          <p className="dashboard-business-name text-sm font-medium" dir="auto">{business.name}</p>
          <h1 className="workspace-title">{t("welcome", { name: displayName })}</h1>
        </div>
        <div className="dashboard-welcome-actions">
          <Link href="/products/new" prefetch={false} className={buttonVariants()}><Plus aria-hidden="true" />{t("createProduct")}</Link>
          <p className="flex min-w-0 items-center gap-2 text-sm/relaxed">
            <BadgeCheck aria-hidden="true" className="size-4 shrink-0 text-[#e2c171]" />{labels("completeTitle")}
          </p>
        </div>
      </header>

      <WorkspaceSummary summary={summary} portfolio={activity.portfolio} />
      <ArtisanActions productId={activity.selected?.id ?? activity.catalogue?.items.find((item) => item.status !== "archived")?.id}
        destination={activity.destination} />
      <section aria-labelledby="workspace-next" className="dashboard-step space-y-3">
        <h2 id="workspace-next" className="dashboard-section-title">{t("next")}</h2>
        <div className="dashboard-grid">
          <CatalogueSummary {...activity} />
          <ProductFocus {...activity} />
        </div>
      </section>

      <ArtisanInsights summary={summary} destination={market} selected={activity.selected} />

      <div className="dashboard-grid dashboard-step dashboard-profile">
        <section aria-labelledby="business-overview" className="workspace-panel dashboard-panel">
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <h2 id="business-overview" className="dashboard-panel-title">{t("business")}</h2>
            <Link href="/settings/business" prefetch={false} className={taskLink + " w-fit justify-start"}>
              {t("editBusiness")}<ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
            </Link>
          </div>
          <dl className="dashboard-facts">
            {facts.map(([label, value]) => <div key={label}>
              <dt className="text-sm/relaxed text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-sm/relaxed font-medium">{value}</dd>
            </div>)}
            {business.sales_channels.length > 0 && <div className="col-span-full">
              <dt className="text-sm/relaxed text-muted-foreground">{labels("fields.sales_channels")}</dt>
              <dd className="mt-2">
                <ul className="flex flex-wrap gap-2">
                  {business.sales_channels.map((code) => <li key={code} className="rounded-sm bg-secondary px-2.5 py-1 text-sm text-secondary-foreground">
                    {labels(`options.${code}`)}
                  </li>)}
                </ul>
              </dd>
            </div>}
          </dl>
        </section>

        <section aria-labelledby="business-objectives" className="workspace-panel dashboard-panel">
          <h2 id="business-objectives" className="dashboard-panel-title">
            <Target aria-hidden="true" />{labels("fields.objectives")}
          </h2>
          {business.objectives.length ? (
            <ul className="divide-y border-t">
              {business.objectives.map((code) => <li key={code} className="flex items-start gap-2.5 py-3 text-sm/relaxed font-medium">
                <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />{labels(`options.${code}`)}
              </li>)}
            </ul>
          ) : <p className="text-sm/relaxed text-muted-foreground">{t("noObjectives")}</p>}
        </section>
      </div>
    </div>
  );
}
