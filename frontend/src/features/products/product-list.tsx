import { ArrowRight, ChevronDown, Package, ScanLine, Search, SlidersHorizontal, X } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  categories, crafts, hasProductFilters, productImageHref, productListHref, productQueryString,
  sorts, statusFilters, type ProductPage, type ProductQuery, type ProductSummary,
} from "./product-contract";
import { ProductPhoto } from "./product-media";

export function ProductStatus({ status }: { status: ProductSummary["status"] }) {
  const t = useTranslations("Products");
  const tone = { active: "bg-success-soft text-success", draft: "bg-warning-soft text-warning", archived: "bg-muted text-muted-foreground" };
  return <span className={`inline-flex max-w-full items-center gap-1.5 rounded-sm px-2 py-1 text-xs/relaxed font-semibold wrap-anywhere ${tone[status]}`}>
    <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
    {t(`status.${status}`)}
  </span>;
}

const selectClass = "min-h-11 w-full min-w-0 rounded-md border border-input bg-card px-2.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const actionClass = "min-h-11 max-w-full py-2 text-center whitespace-normal";

export function ProductFilters({ query }: { query: ProductQuery }) {
  const t = useTranslations("Products");
  const applied = [
    query.q && { label: query.q, next: { q: "" } },
    query.category && { label: t(`categories.${query.category}`), next: { category: undefined } },
    query.craft_type && { label: t(`crafts.${query.craft_type}`), next: { craft_type: undefined } },
    query.status !== "current" && { label: t(`status.${query.status}`), next: { status: "current" as const } },
  ];
  return (
    <form key={productQueryString(query)} action="/products" method="get" aria-label={t("filters")}
      className="workspace-panel atelier-filter-panel @container space-y-3 p-3 sm:p-4">
      <div className="grid min-w-0 items-end gap-2.5 @xs:grid-cols-2 @3xl:grid-cols-[minmax(7rem,1fr)_minmax(0,10rem)_minmax(0,11rem)_auto_auto]">
        <div className="min-w-0 @xs:col-span-2 @3xl:col-span-1">
          <Label htmlFor="product-search" className="mb-1.5 text-xs/relaxed text-muted-foreground">{t("search")}</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input type="search" name="q" id="product-search" defaultValue={query.q} maxLength={200}
              placeholder={t("searchPlaceholder")} className="min-h-11 min-w-0 rounded-md bg-card ps-9 dark:bg-card" />
          </div>
        </div>
        <div className="min-w-0">
          <Label htmlFor="product-status" className="mb-1.5 text-xs/relaxed text-muted-foreground">{t("lifecycle")}</Label>
          <select className={selectClass} id="product-status" name="status" defaultValue={query.status}>
            {statusFilters.map((value) => <option key={value} value={value}>{t(`status.${value}`)}</option>)}
          </select>
        </div>
        <div className="min-w-0">
          <Label htmlFor="product-sort" className="mb-1.5 text-xs/relaxed text-muted-foreground">{t("sortLabel")}</Label>
          <select className={selectClass} id="product-sort" name="sort" defaultValue={query.sort}>
            {sorts.map((value) => <option key={value} value={value}>{t(`sorts.${value}`)}</option>)}
          </select>
        </div>
      <details className="atelier-filters group relative min-w-0 @xs:open:col-span-2 @3xl:open:col-span-1">
        <summary className="flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-2.5 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <SlidersHorizontal className="size-4 shrink-0" aria-hidden="true" />{t("filterOptions")}
          <ChevronDown className="size-3.5 shrink-0 motion-safe:transition-transform motion-safe:duration-150 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="mt-2 grid gap-2.5 rounded-md border bg-card p-3 @lg:grid-cols-2 @3xl:absolute @3xl:end-0 @3xl:z-20 @3xl:w-96 @3xl:shadow-md">
        <div className="min-w-0 space-y-2">
          <Label htmlFor="product-category">{t("category")}</Label>
          <select className={selectClass} id="product-category" name="category" defaultValue={query.category ?? ""}>
            <option value="">{t("anyCategory")}</option>
            {categories.map((value) => <option key={value} value={value}>{t(`categories.${value}`)}</option>)}
          </select>
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="product-craft">{t("craftType")}</Label>
          <select className={selectClass} id="product-craft" name="craft_type" defaultValue={query.craft_type ?? ""}>
            <option value="">{t("anyCraft")}</option>
            {crafts.map((value) => <option key={value} value={value}>{t(`crafts.${value}`)}</option>)}
          </select>
        </div>
        </div>
      </details>
        <Button type="submit" className={actionClass}>{t("apply")}</Button>
      </div>
      {(applied.some(Boolean) || query.sort !== "recently_updated" || query.cursor) &&
        <div className="flex min-w-0 flex-wrap items-start gap-1.5" role="group" aria-label={t("appliedFilters")}>
          {applied.map((entry, index) => entry &&
            <Link key={index} prefetch={false} href={productListHref({ ...query, ...entry.next, cursor: undefined })}
              aria-label={t("removeFilter", { filter: entry.label })}
              className="flex min-h-11 max-w-full items-center gap-1.5 rounded-md bg-muted px-2.5 text-sm wrap-anywhere hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring">
              <span className="min-w-0">{entry.label}</span><X className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>)}
          <Link prefetch={false} href="/products" className={buttonVariants({ variant: "ghost", className: actionClass })}>{t("clear")}</Link>
        </div>}
    </form>
  );
}

export function ProductCard({ product, search }: { product: ProductSummary; search: string }) {
  const t = useTranslations("Products");
  const studio = useTranslations("ActorDashboard");
  const image = product.primary_image;
  return (
    <article className="workspace-panel atelier-card group relative flex h-full flex-col overflow-hidden">
      <ProductPhoto key={image?.id} src={image ? productImageHref(product.id, image.id) : undefined}
        alt="" unavailable={t("imageUnavailable")} fit="contain"
        sizes="(min-width: 1600px) 21vw, (min-width: 1024px) 27vw, (min-width: 640px) 44vw, 100vw"
        className="atelier-card-photo border-b" />
      <div className="flex flex-1 flex-col items-start gap-2.5 p-4 sm:p-5">
        <p className="text-xs/relaxed font-medium text-muted-foreground">{t(`categories.${product.category}`)}</p>
        <h3 className="text-lg/relaxed font-semibold wrap-anywhere">
          <Link prefetch={false} href={"/products/" + product.id + search}
            className="rounded-sm underline-offset-4 after:absolute after:inset-0 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <span dir="auto">{product.name}</span>
          </Link>
        </h3>
        <div className="mt-auto flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t pt-2.5">
          <p className="text-sm text-muted-foreground">{t(`crafts.${product.craft_type}`)}</p>
          <ProductStatus status={product.status} />
        </div>
        {product.status !== "archived" && <Link href={`/products/${product.id}/studio`} prefetch={false}
          className={buttonVariants({ variant: "outline", className: "relative z-10 w-full justify-start" })}>
          <ScanLine aria-hidden="true" />{studio("studio")}
        </Link>}
      </div>
    </article>
  );
}

export function ProductResults({ data, query }: { data: ProductPage; query: ProductQuery }) {
  const t = useTranslations("Products");
  const editor = useTranslations("ProductEditor");
  if (!data.items.length) {
    const filtered = hasProductFilters(query) || Boolean(query.cursor);
    return <section id="product-collection"><EmptyState title={t(filtered ? "noMatches" : "empty")}
      description={t(filtered ? "noMatchesDescription" : "emptyDescription")}
      icon={filtered ? <Search /> : <Package />}
      action={<Link prefetch={false} href={filtered ? "/products" : "/products/new"}
        className={buttonVariants({ variant: "outline", className: actionClass })}>{filtered ? t("clear") : editor("add")}</Link>} /></section>;
  }
  return (
    <section aria-labelledby="product-collection" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="product-collection" className="sr-only">{t("collection")}</h2>
        <p className="text-sm text-muted-foreground">{t("pageCount", { count: data.items.length })}</p>
      </div>
      <ul className="atelier-grid grid gap-x-5 gap-y-7">
        {data.items.map((product) => (
          <li key={product.id} className="min-w-0"><ProductCard product={product} search={productQueryString(query)} /></li>
        ))}
      </ul>
      {(query.cursor || data.next_cursor) && <nav aria-label={t("pagination")} className="flex flex-wrap justify-end gap-2 border-t pt-4">
        {query.cursor && <Link prefetch={false} href={productListHref({ ...query, cursor: undefined })}
          className={buttonVariants({ variant: "outline", className: actionClass })}>{t("firstPage")}</Link>}
        {data.next_cursor && <Link prefetch={false} href={productListHref({ ...query, cursor: data.next_cursor })}
          className={buttonVariants({ variant: "outline", className: actionClass })}>
          {t("nextPage")}<ArrowRight aria-hidden="true" />
        </Link>}
      </nav>}
    </section>
  );
}

export function ProductCatalogueSkeleton() {
  const t = useTranslations("Products");
  return <section role="status" className="space-y-4">
    <p className="text-sm text-muted-foreground">{t("loading")}</p>
    <div aria-hidden="true" className="atelier-grid grid gap-x-5 gap-y-7">
      {[0, 1, 2].map((slot) => <div key={slot} className="workspace-panel overflow-hidden">
        <div className="atelier-photo atelier-card-photo border-b" />
        <div className="space-y-3 p-3.5">
          <div className="h-4 w-2/3 rounded-sm bg-muted" />
          <div className="h-3 w-1/3 rounded-sm bg-muted" />
        </div>
      </div>)}
    </div>
  </section>;
}
