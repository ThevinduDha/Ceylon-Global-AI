import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { ConsultationHistory } from "@/features/export-consultant/history";
import { resultMessages } from "@/features/export-consultant/result-copy";
import { ProductIssue, ProductWorkspace } from "@/features/products/product-workspace";
import { loadProductAccess } from "@/features/products/server/product-read";
import { WorkspacePageHeading } from "@/features/workspace/workspace-shell";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("ExportConsultant.history");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function ExportConsultantHistoryPage() {
  const access = await loadProductAccess();
  if (access.kind === "redirect") redirect(access.to);

  const t = await getTranslations("ExportConsultant.history");
  const { ExportConsultant, ProductEditor } = await getMessages();
  return <ProductWorkspace active="consultant" name={access.kind === "ready" ? access.name : undefined}>
    {access.kind === "ready" ? <NextIntlClientProvider messages={{ ExportConsultant, ProductEditor: { cancel: ProductEditor.cancel } }}>
      <ConsultationHistory messages={resultMessages} />
    </NextIntlClientProvider> : <>
      <WorkspacePageHeading title={t("title")} />
      <ProductIssue kind="unavailable" href="/export-consultant/history" />
    </>}
  </ProductWorkspace>;
}
