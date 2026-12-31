import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { ProductReturnLink } from "@/features/products/product-detail";
import { productIdSchema } from "@/features/products/product-contract";
import { ProductIssue, ProductWorkspace } from "@/features/products/product-workspace";
import { loadProduct, loadProductAccess, readPrivateProductApi } from "@/features/products/server/product-read";
import { ProductStudio } from "@/features/products/studio/product-studio";
import { analysisConfigurationSchema, analysisRecoverySchema, analysisSchema, embeddingStatusSchema, type StudioError } from "@/features/products/studio/studio-contract";
import { matchesRecovery } from "@/features/products/studio/studio-workflow";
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
      const analysisId = parsed.data;
      const [status, exact, recovered, configuration] = await Promise.all([
        readPrivateProductApi(access.token, base + "/ai-embeddings", embeddingStatusSchema),
        analysisId ? readPrivateProductApi(access.token, base + "/ai-analyses/" + analysisId, analysisSchema) : null,
        requested === undefined ? readPrivateProductApi(access.token, base + "/ai-analyses", analysisRecoverySchema) : null,
        readPrivateProductApi(access.token, "/me/ai/product-configuration", analysisConfigurationSchema),
      ]);
      if (status.kind === "redirect") redirect(status.to);
      if (exact?.kind === "redirect") redirect(exact.to);
      if (recovered?.kind === "redirect") redirect(recovered.to);
      const embeddings = status.kind === "ready" && (!status.data.embeddings || status.data.embeddings.product_id === product.data.id)
        ? status.data : null;
      const candidate = recovered?.kind === "ready" ? recovered.data.latest_analysis : null;
      const analysis = exact?.kind === "ready" && exact.data.id === analysisId && exact.data.product_id === product.data.id
        ? exact.data : candidate && matchesRecovery(candidate, product.data) ? candidate : null;
      let issue: StudioError | undefined;
      if (requested !== undefined && !analysis) {
        issue = { error: { code: !parsed.success || exact?.kind === "missing" ? "RESOURCE_NOT_FOUND" : "SERVICE_UNAVAILABLE" } };
      } else if (recovered && recovered.kind !== "ready") {
        issue = { error: { code: "SERVICE_UNAVAILABLE" } };
      } else if (candidate && !analysis) {
        issue = { error: { code: "ANALYSIS_STALE" } };
      }
      const { ProductStudio: messages, ProductEditor, Products, ExportReadiness } = await getMessages();
      return <ProductWorkspace name={access.name} active="studio" studioHref={`/products/${product.data.id}/studio`}>
        <NextIntlClientProvider messages={{ ProductStudio: messages, ProductEditor, Products }}>
          <ProductStudio key={product.data.id} product={product.data} analysis={analysis} embeddings={embeddings}
            processing={configuration.kind === "ready" ? configuration.data : { enabled: false, notice_version: null, external: false }}
            analysisId={issue?.error.code === "SERVICE_UNAVAILABLE" ? analysisId : undefined} issue={issue}
            recoveryPending={Boolean(recovered && issue)}
            destination={consultationDestination(destination)} readinessLabel={ExportReadiness.returnToAssessment} />
        </NextIntlClientProvider>
      </ProductWorkspace>;
    }
  }
  const t = await getTranslations("ProductStudio");
  return <ProductWorkspace active="studio" name={access.kind === "ready" ? access.name : undefined}>
    <ProductReturnLink href="/products" />
    <WorkspacePageHeading title={t("title")} />
    <ProductIssue kind="unavailable" href={"/products/" + encodeURIComponent(productId) + "/studio"} />
  </ProductWorkspace>;
}
