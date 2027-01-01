import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { ProductReturnLink } from "@/features/products/product-detail";
import { ProductEditor } from "@/features/products/product-editor";
import { ProductManagementIntl } from "@/features/products/product-management-intl";
import { ProductIssue, ProductWorkspace } from "@/features/products/product-workspace";
import { loadProductAccess } from "@/features/products/server/product-read";
import { WorkspacePageHeading } from "@/features/workspace/workspace-shell";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("ProductEditor");
  return { title: t("add"), robots: { index: false, follow: false } };
}

export default async function NewProductPage() {
  const access = await loadProductAccess();
  if (access.kind === "redirect") redirect(access.to);
  const t = await getTranslations("ProductEditor");
  return <ProductWorkspace name={access.kind === "ready" ? access.name : undefined}>
    <div className="space-y-2 sm:space-y-3">
      <ProductReturnLink href="/products" />
      <WorkspacePageHeading title={t("add")} description={t("createHelp")}
        titleClassName="atelier-display text-[1.75rem]/tight font-semibold md:text-4xl/tight" />
    </div>
    {access.kind === "ready" ? <ProductManagementIntl><ProductEditor primaryCrafts={access.primaryCrafts} /></ProductManagementIntl>
      : <ProductIssue kind="unavailable" href="/products/new" />}
  </ProductWorkspace>;
}
