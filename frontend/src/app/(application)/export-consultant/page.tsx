import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { consultationDestination } from "@/features/export-consultant/handoff";
import type { ProductContextResult } from "@/features/export-consultant/product-context";
import type { ResultMessages } from "@/features/export-consultant/result";
import { readConsultationProduct } from "@/features/export-consultant/server/products";
import { ExportConsultantWorkspace } from "@/features/export-consultant/workspace";
import type { ProductSearchParams } from "@/features/products/product-contract";
import { ProductIssue, ProductWorkspace } from "@/features/products/product-workspace";
import { loadProductAccess } from "@/features/products/server/product-read";
import { WorkspacePageHeading } from "@/features/workspace/workspace-shell";
import en from "@/i18n/messages/en.json";
import si from "@/i18n/messages/si.json";
import ta from "@/i18n/messages/ta.json";

export const dynamic = "force-dynamic";

function responseCopy({ ExportConsultant: { result, clarifications } }: ResultMessages["en"]) {
  return { ExportConsultant: { result, clarifications } };
}

const messages: ResultMessages = { en: responseCopy(en), si: responseCopy(si), ta: responseCopy(ta) };

export async function generateMetadata() {
  const t = await getTranslations("ExportConsultant");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function ExportConsultantPage({ searchParams }: { searchParams: Promise<ProductSearchParams> }) {
  const access = await loadProductAccess();
  if (access.kind === "redirect") redirect(access.to);
  if (access.kind === "unavailable") {
    const t = await getTranslations("ExportConsultant");
    return <ProductWorkspace active="consultant">
      <WorkspacePageHeading title={t("title")} />
      <ProductIssue kind="unavailable" href="/export-consultant" />
    </ProductWorkspace>;
  }
  const { productId, destination } = await searchParams;
  const suggestedTarget = consultationDestination(destination);
  let context: ProductContextResult = { kind: "none" };
  if (typeof productId === "string") context = await readConsultationProduct(access.token, productId);
  else if (productId !== undefined) context = { kind: "missing" };
  const { ExportConsultant, Products } = await getMessages();
  return <ProductWorkspace active="consultant" name={access.name}>
    <NextIntlClientProvider messages={{ ExportConsultant, Products: { categories: Products.categories } }}>
      <ExportConsultantWorkspace key={context.kind === "ready" ? `${context.product.id}:${context.product.revision}:${suggestedTarget}` : `${context.kind}:${suggestedTarget}`}
        initialContext={context} suggestedTarget={suggestedTarget} messages={messages} />
    </NextIntlClientProvider>
  </ProductWorkspace>;
}
