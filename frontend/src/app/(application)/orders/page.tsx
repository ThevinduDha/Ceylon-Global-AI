import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { loadProductAccess } from "@/features/products/server/product-read";
import { ProductWorkspace } from "@/features/products/product-workspace";
import { Orders } from "@/features/marketplace/orders";
import { marketplaceData } from "@/features/marketplace/server";
import { ordersSchema } from "@/features/marketplace/contract";
import { DashboardUnavailable } from "@/features/dashboard/actor-workspace";

export const dynamic = "force-dynamic";
export default async function Page() {
  const access = await loadProductAccess();
  if (access.kind === "redirect") redirect(access.to);
  const t = await getTranslations("Marketplace");
  const data = access.kind === "ready" ? await marketplaceData("/me/artisan/marketplace/orders", access.token, ordersSchema) : null;
  return <ProductWorkspace active="receivedOrders" name={access.kind === "ready" ? access.name : undefined}>
    <h1 className="type-page">{t("receivedOrders")}</h1>
    {data ? <Orders orders={data.orders} artisan /> : <DashboardUnavailable href="/orders" />}
  </ProductWorkspace>;
}
