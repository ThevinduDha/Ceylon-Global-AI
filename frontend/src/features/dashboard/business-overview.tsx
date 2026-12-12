import { ArrowRight, BadgeCheck, Images, ListChecks, Package, Target } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import type { Business } from "@/features/business/onboarding-contract";
import { productImageHref, type ProductDetail, type ProductPage } from "@/features/products/product-contract";
import { ProductStatus } from "@/features/products/product-list";
import { ProductPhoto } from "@/features/products/product-media";
import { productJourney } from "@/features/workspace/product-journey";

const taskLink = "inline-flex min-h-11 w-fit max-w-full items-center font-medium text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring";
type Activity = {
  catalogue?: ProductPage;
  portfolio: "draft" | "uninitialized" | "published" | "unavailable";
  selected?: ProductDetail;
  selectionIssue?: "missing" | "unavailable";
  destination?: unknown;
};

function WorkspaceActivity({ catalogue, portfolio, selected, selectionIssue, destination }: Activity) {
  const t = useTranslations("Dashboard");
  const workspace = useTranslations("Workspace");
  const products = useTranslations("Products");
  const links = selected && productJourney(selected.id, destination);
  const missing = selected ? [
    !selected.description && "description", !selected.materials.length && "materials",
    !selected.production_technique && "technique", !selected.images.length && "photos",
  ].filter((key) => key !== false) : [];
  const active = catalogue?.items.filter((item) => item.status === "active").length ?? 0;
  const draft = catalogue?.items.filter((item) => item.status === "draft").length ?? 0;

  return <section aria-labelledby="workspace-next" className="space-y-4">
    <h2 id="workspace-next" className="text-xl font-semibold">{t("next")}</h2>
    <div className="grid items-start gap-4 md:grid-cols-2">
      <div className="workspace-panel space-y-3 p-4 sm:p-5">
        <h3 className="flex items-center gap-2 font-semibold"><Package className="size-4 shrink-0 text-primary" aria-hidden="true" />{workspace("products")}</h3>
        {!catalogue ? <p role="status" className="text-sm text-muted-foreground">{t("catalogueUnavailable")}</p>
          : catalogue.items.length ? <>
            <p className="rounded-md bg-secondary px-3 py-2 text-sm font-medium tabular-nums text-secondary-foreground">{t(catalogue.next_cursor ? "pageCounts" : "counts", { active, draft })}</p>
            <ul className="divide-y">
              {catalogue.items.slice(0, 6).map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-3 py-1">
                <Link href={productJourney(item.id, destination).dashboard} prefetch={false} aria-current={selected?.id === item.id ? "page" : undefined}
                  className={taskLink + " wrap-anywhere"}><span dir="auto">{item.name}</span></Link>
                <ProductStatus status={item.status} />
              </li>)}
            </ul>
          </> : <p className="text-sm text-muted-foreground">{t("emptyCatalogue")}</p>}
        <Link href={catalogue && !catalogue.items.length ? "/products/new" : "/products"} prefetch={false} className={taskLink}>
          {t(catalogue && !catalogue.items.length ? "createProduct" : "openCatalogue")}
        </Link>
        <div className="border-t pt-2">
          <Link href="/portfolio" prefetch={false} className={taskLink + " gap-2"}>
            <Images className="size-4 shrink-0" aria-hidden="true" />{workspace("portfolio")}
          </Link>
          <p className="text-sm text-muted-foreground">{t(`portfolio.${portfolio}`)}</p>
        </div>
      </div>
      <div className="workspace-panel space-y-3 p-4 sm:p-5">
        <h3 className="font-semibold">{t("selectedProduct")}</h3>
        {selectionIssue && <p role="status" className="text-sm text-muted-foreground">{t(selectionIssue === "missing" ? "selectionMissing" : "selectionUnavailable")}</p>}
        {selected && links ? <>
          <Link href={links.detail} prefetch={false} className="flex min-h-11 items-center gap-3 rounded-md bg-secondary p-3 text-secondary-foreground focus-visible:outline-2 focus-visible:outline-ring">
            {selected.primary_image && <ProductPhoto src={productImageHref(selected.id, selected.primary_image.id)} alt="" unavailable={products("imageUnavailable")}
              className="size-14 shrink-0 rounded-sm" sizes="56px" decorative eager />}
            <div className="min-w-0">
              <span className="font-medium underline underline-offset-4" dir="auto">{selected.name}</span>
              <p className="text-xs">{products(`categories.${selected.category}`)}</p>
            </div>
          </Link>
          <p className="text-sm text-muted-foreground">{t(missing.length ? "missingFields" : "recordedFields")}</p>
          {missing.length > 0 && <ul className="list-disc ps-5 text-sm">{missing.map((key) => <li key={key}>{t(`fields.${key}`)}</li>)}</ul>}
          <ul aria-label={t("productTools")} className="grid gap-x-4 border-t pt-1 text-sm min-[520px]:grid-cols-2">
            {[[links.editor, t("editProduct")], [links.studio, t("capabilities.productUnderstanding")], [links.market, workspace("markets")],
              [links.pricing, t("capabilities.pricing")], [links.consultant, workspace("consultant")], [links.readiness, workspace("readiness")]].map(([href, label]) => <li key={href}>
              <Link href={href} prefetch={false} className={taskLink + " gap-1.5"}>{label}<ArrowRight className="size-3.5 shrink-0" aria-hidden="true" /></Link>
            </li>)}
          </ul>
          <p className="border-t pt-3 text-sm/relaxed text-muted-foreground">{t("readinessContext")}</p>
        </> : <>
          <p className="text-sm text-muted-foreground">{t("selectProduct")}</p>
          <div className="flex flex-wrap gap-x-4 text-sm">
            <Link href="/market-intelligence" prefetch={false} className={taskLink}>{workspace("markets")}</Link>
            <Link href="/export-consultant" prefetch={false} className={taskLink}>{workspace("consultant")}</Link>
            <Link href="/export-readiness" prefetch={false} className={taskLink}>{workspace("readiness")}</Link>
          </div>
        </>}
      </div>
    </div>
  </section>;
}

export function BusinessOverview({ displayName, business, ...activity }: { displayName: string; business: Business } & Activity) {
  const t = useTranslations("Dashboard");
  const labels = useTranslations("Onboarding");
  const facts = [
    [labels("fields.business_type"), labels(`options.${business.business_type}`)],
    [labels("fields.district_code"), labels(`districts.${business.district_code}`)],
    [t("province"), labels(`provinces.${business.province_code}`)],
    [labels("fields.business_stage"), labels(`options.${business.business_stage}`)],
    [labels("fields.primary_craft"), labels(`options.${business.primary_craft}`)],
  ];

  return (
    <div className="space-y-6 md:space-y-7">
      <header className="workspace-band flex flex-wrap items-center justify-between gap-4 border-s-[3px] border-accent px-4 py-5 sm:px-6 sm:py-6">
        <div className="min-w-0">
          <p className="mb-1 text-sm font-medium" dir="auto">{business.name}</p>
          <h1 className="workspace-title">{t("welcome", { name: displayName })}</h1>
        </div>
        <p className="inline-flex max-w-full items-start gap-2 rounded-md border border-accent/70 px-3 py-2 text-sm font-medium">
          <BadgeCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0">{labels("completeTitle")}</span>
        </p>
      </header>
      <WorkspaceActivity {...activity} />

      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="business-overview" className="workspace-panel p-4 sm:p-5">
          <h2 id="business-overview" className="text-lg font-semibold">{t("business")}</h2>
          <dl>
            <div className="border-b py-3.5">
              <dt className="text-sm text-muted-foreground">{labels("fields.name")}</dt>
              <dd className="mt-1 text-xl font-semibold">{business.name}</dd>
            </div>
            <div className="grid gap-x-6 sm:grid-cols-2">
              {facts.map(([label, value]) => (
                <div key={label} className="min-w-0 border-b py-3.5">
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="mt-1 font-medium">{value}</dd>
                </div>
              ))}
              {business.market_experience && (
                <div className="min-w-0 border-b py-3.5">
                  <dt className="text-sm text-muted-foreground">{labels("fields.market_experience")}</dt>
                  <dd className="mt-1 font-medium">{labels(`options.${business.market_experience}`)}</dd>
                </div>
              )}
            </div>
            {business.sales_channels.length > 0 && (
              <div className="pt-3.5">
                <dt className="text-sm text-muted-foreground">{labels("fields.sales_channels")}</dt>
                <dd className="mt-2">
                  <ul className="flex flex-wrap gap-2">
                    {business.sales_channels.map((code) => (
                      <li key={code} className="max-w-full rounded-md bg-muted px-2.5 py-1 text-sm font-medium">
                        {labels(`options.${code}`)}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
          </dl>
          <Link href="/settings/business" prefetch={false} className={taskLink}>{t("editBusiness")}</Link>
        </section>

        <section aria-labelledby="business-objectives" className="workspace-panel p-4 sm:p-5">
          <h2 id="business-objectives" className="flex items-start gap-2 text-lg font-semibold">
            <Target aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
            {labels("fields.objectives")}
          </h2>
          {business.objectives.length ? (
            <ul className="mt-3 divide-y">
              {business.objectives.map((code) => (
                <li key={code} className="flex items-start gap-2.5 py-3 text-sm font-medium">
                  <ListChecks aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                  {labels(`options.${code}`)}
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm/relaxed text-muted-foreground">{t("noObjectives")}</p>}
        </section>
      </div>

    </div>
  );
}
