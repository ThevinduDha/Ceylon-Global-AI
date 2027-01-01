import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { ProductReturnLink } from "@/features/products/product-detail";
import { ProductEditor } from "@/features/products/product-editor";
import { ProductManagementIntl } from "@/features/products/product-management-intl";
import { ProductIssue, ProductWorkspace } from "@/features/products/product-workspace";
import { loadProduct, loadProductAccess } from "@/features/products/server/product-read";
import { WorkspacePageHeading } from "@/features/workspace/workspace-shell";
import { productJourney } from "@/features/workspace/product-journey";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("ProductEditor");
  return { title: t("edit"), robots: { index: false, follow: false } };
}

export default async function EditProductPage({ params, searchParams }: PageProps<"/products/[productId]/edit">) {
  const access = await loadProductAccess();
  if (access.kind === "redirect") redirect(access.to);
  const { productId } = await params;
  const t = await getTranslations("ProductEditor");
  const href = "/products/" + encodeURIComponent(productId);
  const result = access.kind === "ready" ? await loadProduct(access.token, productId) : undefined;
  if (result?.kind === "redirect") redirect(result.to);
  if (result?.kind === "missing" || result?.kind === "invalid") notFound();
  const product = result?.kind === "ready" ? result.data : undefined;
  const { destination, from } = await searchParams;
  const journey = product && productJourney(product.id, destination);
  if (product?.status === "archived" && journey) redirect(journey.detail);
  const readiness = await getTranslations("ExportReadiness");
  const studio = await getTranslations("ProductStudio");
  const returnToReadiness = journey && from === "readiness";
  return <ProductWorkspace name={access.kind === "ready" ? access.name : undefined}>
    <div className="space-y-2 sm:space-y-3">
      <ProductReturnLink href={journey?.detail ?? "/products"} label={journey ? studio("backToProduct") : undefined} />
      <WorkspacePageHeading title={t("edit")} description={product?.name}
        titleClassName="atelier-display text-[1.75rem]/tight font-semibold md:text-4xl/tight" />
    </div>
    {product ? <ProductManagementIntl><ProductEditor key={product.id} product={product} primaryCrafts={access.kind === "ready" ? access.primaryCrafts : undefined}
      returnHref={returnToReadiness ? journey.readiness : journey?.detail}
      returnLabel={returnToReadiness ? readiness("returnToAssessment") : undefined} /></ProductManagementIntl>
      : <ProductIssue kind="unavailable" href={href + "/edit"} />}
  </ProductWorkspace>;
}
