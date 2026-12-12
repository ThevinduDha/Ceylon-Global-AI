import { getTranslations } from "next-intl/server";
import { ChartNoAxesCombined, ClipboardCheck, ScanLine, Sparkles } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import { consultantHref } from "@/features/export-consultant/handoff";
import { destinationQuery, marketDestination } from "@/features/market-intelligence/contract";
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
  const pageParams = await searchParams;
  const query = normalizeProductQuery(pageParams);
  const backHref = productListHref(query);
  if (access.kind === "ready") {
    const result = await loadProduct(access.token, productId);
    if (result.kind === "redirect") redirect(result.to);
    if (result.kind === "missing" || result.kind === "invalid") notFound();
    if (result.kind === "ready") {
      const studio = await getTranslations("ProductStudio");
      const market = await getTranslations("MarketIntelligence");
      const consultant = await getTranslations("ExportConsultant");
      const readiness = await getTranslations("ExportReadiness");
      return <ProductWorkspace name={access.name}>
        <ProductDetails product={result.data} backHref={backHref}
          actions={<>
            <ProductManagementIntl><ProductLifecycle key={result.data.revision} product={result.data} /></ProductManagementIntl>
            <Link href={"/products/" + result.data.id + "/studio"} prefetch={false}
              className={buttonVariants({ variant: "outline", className: "min-h-11 max-w-full whitespace-normal" })}>
              <ScanLine aria-hidden="true" />{studio("title")}
            </Link>
            {result.data.status !== "archived" && <Link href={"/products/" + result.data.id + "/market-intelligence" + destinationQuery(marketDestination(pageParams.destination))} prefetch={false}
              className={buttonVariants({ variant: "outline", className: "min-h-11 max-w-full whitespace-normal" })}>
              <ChartNoAxesCombined aria-hidden="true" />{market("title")}
            </Link>}
            {result.data.status !== "archived" && <Link href={consultantHref(result.data.id, marketDestination(pageParams.destination))} prefetch={false}
              className={buttonVariants({ variant: "outline", className: "min-h-11 max-w-full whitespace-normal" })}>
              <Sparkles aria-hidden="true" />{consultant("productEntry")}
            </Link>}
            {result.data.status !== "archived" && <Link href={"/products/" + result.data.id + "/export-readiness"} prefetch={false}
              className={buttonVariants({ variant: "outline", className: "min-h-11 max-w-full whitespace-normal" })}>
              <ClipboardCheck aria-hidden="true" />{readiness("title")}
            </Link>}
          </>} />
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
