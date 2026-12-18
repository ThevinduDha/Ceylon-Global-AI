import { getTranslations } from "next-intl/server";
import { ChartNoAxesCombined, ClipboardCheck, ScanLine, Sparkles } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import { normalizeProductQuery, productListHref, productQueryString, type ProductSearchParams } from "@/features/products/product-contract";
import { ProductDetails, ProductReturnLink } from "@/features/products/product-detail";
import { ProductLifecycle } from "@/features/products/product-lifecycle";
import { ProductManagementIntl } from "@/features/products/product-management-intl";
import { ProductIssue, ProductWorkspace } from "@/features/products/product-workspace";
import { loadProduct, loadProductAccess } from "@/features/products/server/product-read";
import { WorkspacePageHeading } from "@/features/workspace/workspace-shell";
import { marketplaceData } from "@/features/marketplace/server";
import { ownOfferSchema } from "@/features/marketplace/contract";
import { OfferApproval } from "@/features/marketplace/actions";
import { productJourney } from "@/features/workspace/product-journey";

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
      const dashboard = await getTranslations("Dashboard");
      const workspace = await getTranslations("Workspace");
      const journey = productJourney(result.data.id, pageParams.destination);
      const archived = result.data.status === "archived";
      const offer = archived ? null : await marketplaceData("/me/artisan/marketplace/offers/" + productId, access.token, ownOfferSchema);
      const action = buttonVariants({ variant: "outline", className: "h-auto min-h-11 max-w-full whitespace-normal" });
      return <ProductWorkspace name={access.name}>
        <ProductDetails product={result.data} backHref={backHref} destination={pageParams.destination}
          actions={<>
            <ProductManagementIntl><ProductLifecycle key={result.data.revision} product={result.data} editorHref={journey.editor} /></ProductManagementIntl>
            {archived && <Link href={journey.studio} prefetch={false} className={action}><ScanLine aria-hidden="true" />{studio("title")}</Link>}
            {!archived && <>
              <nav aria-label={dashboard("productTools")} className="flex flex-wrap gap-2">
                <Link href={journey.studio} prefetch={false} className={action}><ScanLine aria-hidden="true" />{studio("title")}</Link>
                <Link href={journey.market} prefetch={false} className={action}><ChartNoAxesCombined aria-hidden="true" />{market("title")}</Link>
                <Link href={journey.consultant} prefetch={false} className={action}><Sparkles aria-hidden="true" />{consultant("productEntry")}</Link>
                <Link href={journey.readiness} prefetch={false} className={action}><ClipboardCheck aria-hidden="true" />{readiness("title")}</Link>
                {result.data.status === "active" && <Link href="/portfolio" prefetch={false} className={action}>{workspace("portfolio")}</Link>}
              </nav>
              <p className="text-sm text-muted-foreground">{dashboard(result.data.images.length ? "moduleLimits" : "photoNeeded")}</p>
              <Link href={journey.dashboard} prefetch={false} className={buttonVariants({ variant: "link", className: "min-h-11 px-0" })}>{dashboard("backToDashboard")}</Link>
            </>}
          </>} />
        {!archived && <OfferApproval product={result.data} initial={offer} />}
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
