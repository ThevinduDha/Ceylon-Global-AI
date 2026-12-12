import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { ProductReturnLink } from "@/features/products/product-detail";
import { productIdSchema } from "@/features/products/product-contract";
import { ProductIssue, ProductWorkspace } from "@/features/products/product-workspace";
import { loadProduct, loadProductAccess, readPrivateProductApi } from "@/features/products/server/product-read";
import { ProductStudio } from "@/features/products/studio/product-studio";
import { analysisSchema, embeddingStatusSchema, type StudioError } from "@/features/products/studio/studio-contract";
import { WorkspacePageHeading } from "@/features/workspace/workspace-shell";
import { consultationDestination } from "@/features/export-consultant/handoff";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("ProductStudio");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function StudioPage({ params, searchParams }: {
  params: Promise<{ productId: string }>;
  searchParams: Promise<{ analysis?: string | string[]; destination?: string | string[] }>;
}) {
  const access = await loadProductAccess();
  if (access.kind === "redirect") redirect(access.to);
  const { productId } = await params;
  if (access.kind === "ready") {
    const product = await loadProduct(access.token, productId);
    if (product.kind === "redirect") redirect(product.to);
    if (product.kind === "missing" || product.kind === "invalid") notFound();
    if (product.kind === "ready") {
      const { analysis: requested, destination } = await searchParams;
      const parsed = productIdSchema.safeParse(requested);
      const base = "/me/products/" + product.data.id;
      const status = await readPrivateProductApi(access.token, base + "/ai-embeddings", embeddingStatusSchema);
      if (status.kind === "redirect") redirect(status.to);
      const embeddings = status.kind === "ready" && (!status.data.embeddings || status.data.embeddings.product_id === product.data.id)
        ? status.data : null;
      const analysisId = parsed.data ?? (requested === undefined ? embeddings?.embeddings?.analysis_id : undefined);
      const result = analysisId ? await readPrivateProductApi(access.token, base + "/ai-analyses/" + analysisId, analysisSchema) : null;
      if (result?.kind === "redirect") redirect(result.to);
      const analysis = result?.kind === "ready" && result.data.id === analysisId && result.data.product_id === product.data.id
        ? result.data : null;
      const issue: StudioError | undefined = !analysis && (requested !== undefined || analysisId)
        ? { error: { code: !parsed.success && requested !== undefined || result?.kind === "missing" ? "RESOURCE_NOT_FOUND" : "SERVICE_UNAVAILABLE" } }
        : undefined;
      const { ProductStudio: messages, ProductEditor, Products, ExportReadiness } = await getMessages();
      return <ProductWorkspace name={access.name}>
        <NextIntlClientProvider messages={{ ProductStudio: messages, ProductEditor, Products }}>
          <ProductStudio key={product.data.id} product={product.data} analysis={analysis} embeddings={embeddings}
            analysisId={issue?.error.code === "SERVICE_UNAVAILABLE" ? analysisId : undefined} issue={issue}
            destination={consultationDestination(destination)} readinessLabel={ExportReadiness.returnToAssessment} />
        </NextIntlClientProvider>
      </ProductWorkspace>;
    }
  }
  const t = await getTranslations("ProductStudio");
  return <ProductWorkspace name={access.kind === "ready" ? access.name : undefined}>
    <ProductReturnLink href="/products" />
    <WorkspacePageHeading title={t("title")} />
    <ProductIssue kind="unavailable" href={"/products/" + encodeURIComponent(productId) + "/studio"} />
  </ProductWorkspace>;
}
