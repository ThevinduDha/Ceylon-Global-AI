import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { consultationDestination } from "@/features/export-consultant/handoff";
import { consultationProduct } from "@/features/export-consultant/product-context";
import { normalizeProductQuery } from "@/features/products/product-contract";
import { ProductIssue, ProductWorkspace } from "@/features/products/product-workspace";
import { loadProduct, loadProductAccess, loadProducts } from "@/features/products/server/product-read";
import { WorkspacePageHeading } from "@/features/workspace/workspace-shell";
import { ReadinessWorkspace } from "./workspace";

export async function readinessMetadata() {
  const t = await getTranslations("ExportReadiness");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export async function ReadinessPage({ productId, destination }: { productId?: string; destination?: unknown }) {
  const access = await loadProductAccess();
  if (access.kind === "redirect") redirect(access.to);
  const t = await getTranslations("ExportReadiness");
  if (access.kind !== "ready") return <ProductWorkspace active="readiness">
    <WorkspacePageHeading title={t("title")} />
    <ProductIssue kind="unavailable" href="/export-readiness" />
  </ProductWorkspace>;
  const [catalogue, selected] = await Promise.all([
    loadProducts(access.token, normalizeProductQuery({})),
    productId ? loadProduct(access.token, productId) : undefined,
  ]);
  if (catalogue.kind === "redirect") redirect(catalogue.to);
  if (selected?.kind === "redirect") redirect(selected.to);
  const product = selected?.kind === "ready" ? consultationProduct(selected.data) ?? undefined : undefined;
  const { ExportReadiness, ExportConsultant, Enhancements, Accessibility } = await getMessages();
  const suggestedTarget = consultationDestination(destination);
  return <ProductWorkspace active="readiness" name={access.name}>
    <NextIntlClientProvider messages={{ ExportReadiness, Enhancements, Accessibility }}>
      <ReadinessWorkspace key={`${product?.id ?? ""}:${suggestedTarget}`} initialProduct={product}
        suggestedTarget={suggestedTarget} consultantLabel={ExportConsultant.productEntry}
        initialProducts={catalogue.kind === "ready" ? catalogue.data.items.flatMap((item) => consultationProduct(item) ?? []) : []}
        initialCursor={catalogue.kind === "ready" ? catalogue.data.next_cursor : null}
        initialError={productId && !product ? selected?.kind === "unavailable" ? "SERVICE_UNAVAILABLE" : "RESOURCE_NOT_FOUND"
          : catalogue.kind !== "ready" ? "SERVICE_UNAVAILABLE" : undefined} />
    </NextIntlClientProvider>
  </ProductWorkspace>;
}
