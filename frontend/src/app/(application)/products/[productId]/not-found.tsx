import { PackageSearch } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { EmptyState } from "@/components/shared/empty-state";
import { ProductReturnLink } from "@/features/products/product-detail";
import { ProductWorkspace } from "@/features/products/product-workspace";
import { WorkspacePageHeading } from "@/features/workspace/workspace-shell";

export default async function ProductNotFound() {
  const t = await getTranslations("Products");
  return (
    <ProductWorkspace>
      <WorkspacePageHeading title={t("detail")} />
      <EmptyState title={t("missing")} description={t("missingDescription")} icon={<PackageSearch />}
        action={<ProductReturnLink href="/products" />} />
    </ProductWorkspace>
  );
}
