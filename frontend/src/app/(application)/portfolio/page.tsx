import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { normalizeProductQuery, type ProductSearchParams } from "@/features/products/product-contract";
import { ProductIssue, ProductWorkspace } from "@/features/products/product-workspace";
import { loadProductAccess } from "@/features/products/server/product-read";
import { PortfolioEditor } from "@/features/portfolio/portfolio-editor";
import { loadChoices, loadPortfolio } from "@/features/portfolio/server/portfolio-api";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return { title: (await getTranslations("Portfolio"))("title"), robots: { index: false, follow: false } };
}

export default async function PortfolioPage({ searchParams }: { searchParams: Promise<ProductSearchParams> }) {
  const access = await loadProductAccess();
  if (access.kind === "redirect") redirect(access.to);
  if (access.kind !== "ready") return <ProductWorkspace active="portfolio"><ProductIssue kind="unavailable" href="/portfolio" /></ProductWorkspace>;
  const draft = await loadPortfolio(access.token);
  if (draft.kind === "redirect") redirect(draft.to);
  const query = normalizeProductQuery(await searchParams);
  const candidates = draft.kind === "ready" ? await loadChoices(access.token, draft.data.items.map((item) => item.product_id), {
    q: query.q, status: "active", sort: "recently_updated", cursor: query.cursor,
  }) : null;
  if (candidates?.kind === "redirect") redirect(candidates.to);
  if ((draft.kind !== "ready" && draft.kind !== "missing") || (candidates && candidates.kind !== "ready")) {
    return <ProductWorkspace active="portfolio" name={access.name}><ProductIssue kind="unavailable" href="/portfolio" /></ProductWorkspace>;
  }
  const { Portfolio, Products, Publication, ProductEditor, Enhancements } = await getMessages();
  return <ProductWorkspace active="portfolio" name={access.name}>
    <NextIntlClientProvider messages={{ Portfolio, Products, Publication, ProductEditor, Enhancements }}>
      <PortfolioEditor initial={draft.kind === "ready" ? draft.data : null} choices={candidates?.choices ?? {}}
        candidates={candidates?.candidates ?? []} next={candidates?.next ?? null} search={query.q} cursor={query.cursor} />
    </NextIntlClientProvider>
  </ProductWorkspace>;
}
