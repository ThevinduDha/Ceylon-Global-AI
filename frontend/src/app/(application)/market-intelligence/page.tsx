import { ArrowUpRight, ChartNoAxesCombined, Earth, Search } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Button, buttonVariants } from "@/components/ui/button";
import { normalizeProductQuery, productImageHref, productQueryString, type ProductSearchParams } from "@/features/products/product-contract";
import { ProductStatus } from "@/features/products/product-list";
import { ProductPhoto } from "@/features/products/product-media";
import { ProductIssue, ProductWorkspace } from "@/features/products/product-workspace";
import { loadProductAccess, loadProducts } from "@/features/products/server/product-read";
import { WorkspacePageHeading } from "@/features/workspace/workspace-shell";

const href = "/market-intelligence";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("MarketIntelligence");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function MarketProductsPage({ searchParams }: { searchParams: Promise<ProductSearchParams> }) {
  const access = await loadProductAccess();
  if (access.kind === "redirect") redirect(access.to);
  const t = await getTranslations("MarketIntelligence");
  const products = await getTranslations("Products");
  const { q, cursor, view } = await searchParams;
  const pricing = view === "pricing";
  const selectionHref = pricing ? href + "?view=pricing" : href;
  const query = normalizeProductQuery({ q, cursor });
  function pageHref(nextCursor?: string) {
    const params = new URLSearchParams(productQueryString({ ...query, cursor: nextCursor }));
    if (pricing) params.set("view", "pricing");
    return params.size ? href + "?" + params : href;
  }
  const result = access.kind === "ready" ? await loadProducts(access.token, query) : null;
  if (result?.kind === "redirect") redirect(result.to);
  return <ProductWorkspace active={pricing ? "pricing" : "markets"} name={access.kind === "ready" ? access.name : undefined}>
    <WorkspacePageHeading icon={pricing ? <ChartNoAxesCombined /> : <Earth />}
      title={pricing ? (await getTranslations("Workspace"))("pricing") : t("title")} description={t("selectProduct")} />
    {result?.kind === "ready" ? <section aria-label={t("productLabel")} className="workspace-panel max-w-4xl space-y-4 p-4 sm:p-6">
      <form action={href} className="flex flex-wrap items-end gap-3">
        {pricing && <input type="hidden" name="view" value="pricing" />}
        <label className="grid min-w-0 flex-1 gap-1.5 text-sm font-medium">
          {t("searchProducts")}
          <input name="q" type="search" defaultValue={query.q} maxLength={100}
            className="min-h-11 w-full rounded-md border border-input bg-field px-3 focus-visible:outline-2 focus-visible:outline-ring" />
        </label>
        <Button type="submit" className="min-h-11"><Search aria-hidden="true" />{t("search")}</Button>
      </form>
      {result.data.items.length ? <ul className="space-y-2">
        {result.data.items.map((item) => <li key={item.id}>
          <Link href={"/products/" + item.id + "/market-intelligence" + (pricing ? "?view=pricing" : "")} prefetch={false}
            className="workflow-list-link">
            <ProductPhoto src={item.primary_image ? productImageHref(item.id, item.primary_image.id) : undefined}
              alt="" unavailable="" sizes="48px" decorative fit="contain" className="dashboard-catalogue-thumb" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold wrap-anywhere">{item.name}</p>
              <p className="text-sm text-muted-foreground">{products("categories." + item.category)}</p>
            </div>
            <ProductStatus status={item.status} /><ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
          </Link>
        </li>)}
      </ul> : <p role="status" className="rounded-md border bg-card p-4">{t("noProducts")}</p>}
      <div className="flex flex-wrap gap-2">
        {query.cursor && <Link href={pageHref()}
          className={buttonVariants({ variant: "outline", className: "min-h-11" })}>{products("firstPage")}</Link>}
        {result.data.next_cursor && <Link href={pageHref(result.data.next_cursor)}
          className={buttonVariants({ variant: "outline", className: "min-h-11" })}>{t("moreProducts")}</Link>}
      </div>
    </section> : <ProductIssue kind={result?.kind === "invalid" ? "invalid" : "unavailable"} href={selectionHref} />}
  </ProductWorkspace>;
}
