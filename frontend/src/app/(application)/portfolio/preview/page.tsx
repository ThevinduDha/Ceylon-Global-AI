import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { PortfolioPreview } from "@/features/portfolio/portfolio-preview";
import { loadPortfolio, loadPortfolioPreview } from "@/features/portfolio/server/portfolio-api";
import { ProductIssue, ProductWorkspace } from "@/features/products/product-workspace";
import { loadProductAccess } from "@/features/products/server/product-read";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return { title: (await getTranslations("Portfolio"))("privatePreview"), robots: { index: false, follow: false } };
}

export default async function PreviewPage() {
  const access = await loadProductAccess();
  if (access.kind === "redirect") redirect(access.to);
  if (access.kind !== "ready") return <ProductWorkspace active="portfolio"><ProductIssue kind="unavailable" href="/portfolio/preview" /></ProductWorkspace>;
  const [result, draft] = await Promise.all([loadPortfolioPreview(access.token), loadPortfolio(access.token)]);
  if (result.kind === "redirect") redirect(result.to);
  if (result.kind === "missing") redirect("/portfolio");
  return <ProductWorkspace active="portfolio" name={access.name}>
    {result.kind === "ready" && draft.kind === "ready" && result.data.revision === draft.data.revision
      ? <PortfolioPreview preview={result.data} publication={draft.data.publication} />
      : <ProductIssue kind="unavailable" href="/portfolio/preview" />}
  </ProductWorkspace>;
}
