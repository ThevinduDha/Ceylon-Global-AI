import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { normalizeProductQuery, productListHref, productQueryString, type ProductSearchParams } from "@/features/products/product-contract";
import { ProductDetails, ProductReturnLink } from "@/features/products/product-detail";
import { ProductLifecycle } from "@/features/products/product-lifecycle";
import { ProductManagementIntl } from "@/features/products/product-management-intl";
import { ProductIssue, ProductWorkspace } from "@/features/products/product-workspace";
import { loadProduct, loadProductAccess } from "@/features/products/server/product-read";
import { WorkspacePageHeading } from "@/features/workspace/workspace-shell";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("Products");
  return { title: t("detail"), robots: { index: false, follow: false } };
}

export default async function ProductPage({ params, searchParams }: {
  params: Promise<{ productId: string }>; searchParams: Promise<ProductSearchParams>;
}) {
  const access = await loadProductAccess();
  if (access.kind === "redirect") redirect(access.to);
  const { productId } = await params;
  const query = normalizeProductQuery(await searchParams);
  const backHref = productListHref(query);
  if (access.kind === "ready") {
    const result = await loadProduct(access.token, productId);
    if (result.kind === "redirect") redirect(result.to);
    if (result.kind === "missing" || result.kind === "invalid") notFound();
    if (result.kind === "ready") {
      return <ProductWorkspace name={access.name}>
        <ProductDetails product={result.data} backHref={backHref}
          actions={<ProductManagementIntl><ProductLifecycle key={result.data.revision} product={result.data} /></ProductManagementIntl>} />
      </ProductWorkspace>;
    }
  }
  const t = await getTranslations("Products");
  return (
    <ProductWorkspace name={access.kind === "ready" ? access.name : undefined}>
      <ProductReturnLink href={backHref} />
      <WorkspacePageHeading title={t("detail")} />
      <ProductIssue kind="unavailable" href={"/products/" + encodeURIComponent(productId) + productQueryString(query)} />
    </ProductWorkspace>
  );
}
