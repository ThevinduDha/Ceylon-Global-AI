import { getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { buttonVariants } from "@/components/ui/button";
import { normalizeProductQuery, productListHref, type ProductQuery, type ProductSearchParams } from "@/features/products/product-contract";
import { ProductCatalogueSkeleton, ProductFilters, ProductResults } from "@/features/products/product-list";
import { ProductIssue, ProductWorkspace } from "@/features/products/product-workspace";
import { loadProductAccess, loadProducts } from "@/features/products/server/product-read";
import { WorkspacePageHeading } from "@/features/workspace/workspace-shell";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("Products");
  return { title: t("title"), robots: { index: false, follow: false } };
}

async function Catalogue({ products, query }: { products: ReturnType<typeof loadProducts>; query: ProductQuery }) {
  const result = await products;
  if (result.kind === "redirect") redirect(result.to);
  if (result.kind === "ready") return <ProductResults data={result.data} query={query} />;
  return result.kind === "invalid"
    ? <ProductIssue kind="invalid" href={productListHref({ ...query, cursor: undefined })} />
    : <ProductIssue kind="unavailable" href={productListHref(query)} />;
}

export default async function ProductsPage({ searchParams }: { searchParams: Promise<ProductSearchParams> }) {
  const access = await loadProductAccess();
  if (access.kind === "redirect") redirect(access.to);
  const t = await getTranslations("Products");
  const query = normalizeProductQuery(await searchParams);
  const editor = await getTranslations("ProductEditor");

  return (
    <ProductWorkspace name={access.kind === "ready" ? access.name : undefined}>
      <WorkspacePageHeading title={t("title")} description={t("description")} actions={
        access.kind === "ready" && <Link href="/products/new" className={buttonVariants({ className: "min-h-11 max-w-full px-5 whitespace-normal" })}>
          <Plus aria-hidden="true" />{editor("add")}
        </Link>} />
      {access.kind === "ready" ? (
        <>
          <ProductFilters query={query} />
          <Suspense key={productListHref(query)} fallback={<ProductCatalogueSkeleton />}>
            <Catalogue products={loadProducts(access.token, query)} query={query} />
          </Suspense>
        </>
      ) : <ProductIssue kind="unavailable" href={productListHref(query)} />}
    </ProductWorkspace>
  );
}
