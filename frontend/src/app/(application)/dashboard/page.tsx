import { CircleAlert, RotateCcw } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import { accountDestination } from "@/features/auth/account-destination";
import { AuthIntl } from "@/features/auth/components/auth-intl";
import { AccountLogoutItem } from "@/features/auth/components/live-auth";
import { accountSession, accountSnapshot } from "@/features/auth/server/account";
import { BusinessOverview } from "@/features/dashboard/business-overview";
import { artisanSummary } from "@/features/dashboard/actor-contract";
import { marketDestination } from "@/features/market-intelligence/contract";
import { consultationDestination, marketDestinationFor } from "@/features/export-consultant/handoff";
import { loadPortfolio } from "@/features/portfolio/server/portfolio-api";
import { normalizeProductQuery, productIdSchema, type ProductSearchParams } from "@/features/products/product-contract";
import { loadProduct, loadProducts, readPrivateProductApi } from "@/features/products/server/product-read";
import { workspaceLinks } from "@/features/workspace/workspace-navigation";
import { WorkspacePageHeading, WorkspaceShell } from "@/features/workspace/workspace-shell";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("Workspace");
  return { title: t("overview"), robots: { index: false, follow: false } };
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<ProductSearchParams> }) {
  const session = await accountSession();
  const snapshot = session.status === 200 ? await accountSnapshot(session.token, session.id) : session;
  if (snapshot.status === 401 || snapshot.status === 403) redirect("/login");
  if (session.status === 200 && snapshot.status === 200) {
    const { account } = snapshot;
    const destination = accountDestination(account);
    if (destination !== "/dashboard") redirect(destination);
    if (account.profile && account.business) {
      const { productId, destination: target } = await searchParams;
      const requested = productIdSchema.safeParse(productId).data;
      const [catalogue, portfolio, detail] = await Promise.all([
        loadProducts(session.token, normalizeProductQuery({})),
        loadPortfolio(session.token),
        requested ? loadProduct(session.token, requested) : undefined,
      ]);
      if (catalogue.kind === "redirect") redirect(catalogue.to);
      if (portfolio.kind === "redirect") redirect(portfolio.to);
      if (detail?.kind === "redirect") redirect(detail.to);
      // Use the current catalogue's lead product only when the user has not requested one.
      const lead = productId === undefined && catalogue.kind === "ready"
        ? catalogue.data.items.find((item) => item.status === "active" && item.primary_image)
          ?? catalogue.data.items.find((item) => item.status === "active")
          ?? catalogue.data.items.find((item) => item.status === "draft")
        : undefined;
      const focus = lead ? await loadProduct(session.token, lead.id) : detail;
      if (focus?.kind === "redirect") redirect(focus.to);
      const selected = focus?.kind === "ready" && focus.data.status !== "archived" ? focus.data : undefined;
      const market = marketDestination(target) ?? marketDestinationFor(consultationDestination(target)) ?? "DEU";
      const analytics = new URLSearchParams({ market });
      if (selected) analytics.set("product", selected.id);
      const summary = await readPrivateProductApi(session.token, "/me/artisan/dashboard?" + analytics, artisanSummary);
      if (summary.kind === "redirect") redirect(summary.to);
      const name = account.profile.full_name;
      return (
        <AuthIntl dashboard="artisan">
          <WorkspaceShell active="overview" links={selected ? { ...workspaceLinks, studio: "/products/" + selected.id + "/studio" } : workspaceLinks}
            accountName={name} accountAction={<AccountLogoutItem />}>
            <BusinessOverview displayName={name} business={account.business} market={market} summary={summary.kind === "ready" ? summary.data : undefined}
              catalogue={catalogue.kind === "ready" ? catalogue.data : undefined}
              portfolio={portfolio.kind === "ready" ? portfolio.data.publication?.discoverable ? "listed" : portfolio.data.publication ? "published" : "draft"
                : portfolio.kind === "missing" ? "uninitialized" : "unavailable"}
              selected={selected} selectionIssue={productId !== undefined && !selected ? detail?.kind === "unavailable" ? "unavailable" : "missing" : undefined}
              destination={target} />
          </WorkspaceShell>
        </AuthIntl>
      );
    }
  }

  const t = await getTranslations("Dashboard");
  const workspace = await getTranslations("Workspace");
  const common = await getTranslations("Common");
  return (
    <WorkspaceShell active="overview" links={workspaceLinks}>
      <WorkspacePageHeading title={workspace("overview")} />
      <section aria-labelledby="dashboard-unavailable" className="max-w-xl space-y-4">
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-s-2 border-destructive/30 border-s-destructive bg-destructive-soft p-4 text-destructive sm:p-5">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <div className="min-w-0 space-y-1">
            <h2 id="dashboard-unavailable" className="font-semibold">{t("unavailable")}</h2>
            <p className="text-sm/relaxed">{t("retryDescription")}</p>
          </div>
        </div>
        <a href="/dashboard" className={buttonVariants({ variant: "outline", className: "min-h-11" })}>
          <RotateCcw aria-hidden="true" />{common("retry")}
        </a>
      </section>
    </WorkspaceShell>
  );
}
