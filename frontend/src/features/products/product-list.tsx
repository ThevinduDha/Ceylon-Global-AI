import { ArrowRight, Package, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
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
  return <Badge variant={status === "active" ? "secondary" : "outline"}
    className="h-auto min-h-5 max-w-full text-start whitespace-normal">
    {t(`status.${status}`)}
  </Badge>;
}

const selectClass = "motion-control min-h-11 w-full min-w-0 max-w-full rounded-lg border border-input bg-background px-2.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const actionClass = "min-h-11 max-w-full py-2 text-center whitespace-normal";

export function ProductFilters({ query }: { query: ProductQuery }) {
  const t = useTranslations("Products");
  return (
    <form key={productQueryString(query)} action="/products" method="get" aria-label={t("filters")}
      className="space-y-4 rounded-xl border bg-card p-4 shadow-panel sm:p-5">
      <div className="space-y-2">
        <Label htmlFor="product-search">{t("search")}</Label>
        <div className="flex min-w-0 items-center gap-2">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <Input type="search" name="q" id="product-search" defaultValue={query.q} maxLength={200}
            placeholder={t("searchPlaceholder")} className="min-h-11 min-w-0" />
        </div>
      </div>
      <div className="grid min-w-0 gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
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
        <div className="min-w-0 space-y-2">
          <Label htmlFor="product-status">{t("lifecycle")}</Label>
          <select className={selectClass} id="product-status" name="status" defaultValue={query.status}>
            {statusFilters.map((value) => <option key={value} value={value}>{t(`status.${value}`)}</option>)}
          </select>
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="product-sort">{t("sortLabel")}</Label>
          <select className={selectClass} id="product-sort" name="sort" defaultValue={query.sort}>
            {sorts.map((value) => <option key={value} value={value}>{t(`sorts.${value}`)}</option>)}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3">
        <Link prefetch={false} href="/products" className={buttonVariants({ variant: "ghost", className: actionClass })}>{t("clear")}</Link>
        <Button type="submit" className={actionClass}><Search aria-hidden="true" />{t("apply")}</Button>
      </div>
    </form>
  );
}

export function ProductCard({ product, search }: { product: ProductSummary; search: string }) {
  const t = useTranslations("Products");
  const image = product.primary_image;
  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-panel">
      <ProductPhoto key={image?.id} src={image ? productImageHref(product.id, image.id) : undefined}
        alt="" unavailable={t("imageUnavailable")} sizes="(min-width: 1280px) 26vw, (min-width: 640px) 44vw, 100vw"
        className="aspect-[4/3] border-b" />
      <div className="flex flex-1 flex-col items-start gap-3 p-4">
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">{t(`categories.${product.category}`)}</p>
          <ProductStatus status={product.status} />
        </div>
        <h3 className="text-base/relaxed font-semibold break-words">
          <Link prefetch={false} href={"/products/" + product.id + search}
            className="rounded-sm underline-offset-4 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            {product.name}
          </Link>
        </h3>
        <p className="mt-auto border-t pt-2 text-sm text-muted-foreground w-full">{t(`crafts.${product.craft_type}`)}</p>
      </div>
    </article>
  );
}

export function ProductResults({ data, query }: { data: ProductPage; query: ProductQuery }) {
  const t = useTranslations("Products");
  if (!data.items.length) {
    const filtered = hasProductFilters(query) || Boolean(query.cursor);
    return <EmptyState title={t(filtered ? "noMatches" : "empty")}
      description={t(filtered ? "noMatchesDescription" : "emptyDescription")}
      icon={filtered ? <Search /> : <Package />}
      action={filtered && <Link prefetch={false} href="/products" className={buttonVariants({ variant: "outline", className: actionClass })}>{t("clear")}</Link>} />;
  }
  return (
    <section aria-labelledby="product-collection" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="product-collection" className="text-lg font-semibold">{t("collection")}</h2>
        <p className="text-sm text-muted-foreground">{t("pageCount", { count: data.items.length })}</p>
      </div>
      <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,16rem),1fr))]">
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
