
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { MarketWorkspace } from "@/features/market-intelligence/workspace";
import { marketDestination } from "@/features/market-intelligence/contract";
import { ProductReturnLink } from "@/features/products/product-detail";
import { normalizeProductQuery } from "@/features/products/product-contract";
import { ProductIssue, ProductWorkspace } from "@/features/products/product-workspace";
import { loadProduct, loadProductAccess, loadProducts } from "@/features/products/server/product-read";
import { WorkspacePageHeading } from "@/features/workspace/workspace-shell";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("MarketIntelligence");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function MarketPage({ params, searchParams }: PageProps<"/products/[productId]/market-intelligence">) {
  const access = await loadProductAccess();
  if (access.kind === "redirect") redirect(access.to);
  const { productId } = await params;
  const { destination: hint, view } = await searchParams;
  const active = view === "pricing" ? "pricing" : "markets";
  const href = "/products/" + encodeURIComponent(productId);
  const t = await getTranslations("MarketIntelligence");
  const product = access.kind === "ready" && await loadProduct(access.token, productId);
  if (product && product.kind === "redirect") redirect(product.to);
  if (product && (product.kind === "missing" || product.kind === "invalid")) notFound();
  if (access.kind === "ready" && product && product.kind === "ready" && product.data.status !== "archived") {
    const catalogue = await loadProducts(access.token, normalizeProductQuery({}));
    if (catalogue.kind === "redirect") redirect(catalogue.to);
    const { MarketIntelligence, Products, ExportReadiness, Workspace, Enhancements, Accessibility } = await getMessages();
    const destination = marketDestination(hint);
    return <ProductWorkspace name={access.name} active={active} studioHref={href + "/studio"}>
      <NextIntlClientProvider messages={{ MarketIntelligence, Products, Enhancements, Accessibility }}>
        <MarketWorkspace key={product.data.id} initialProduct={product.data} initialDestination={destination} consultantLabel={Workspace.consultant}
          pricingLabel={Workspace.pricing}
          initialView={view === "pricing" ? "pricing" : "overview"} readinessLabel={ExportReadiness.title}
          catalogue={catalogue.kind === "ready" ? catalogue.data.items : []} />
      </NextIntlClientProvider>
    </ProductWorkspace>;
  }
  return <ProductWorkspace name={access.kind === "ready" ? access.name : undefined} active={active}>
    <ProductReturnLink href="/products" />
    <WorkspacePageHeading title={t("title")} />
    {product && product.kind === "ready"
      ? <p role="status">{t("codes.PRODUCT_NOT_EDITABLE")}</p>
      : <ProductIssue kind="unavailable" href={href + "/market-intelligence"} />}
  </ProductWorkspace>;
}
