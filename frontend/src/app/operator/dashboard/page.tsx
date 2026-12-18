import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { operatorSummary } from "@/features/dashboard/actor-contract";
import { dashboardData, dashboardSession } from "@/features/dashboard/actor-data";
import { ActorAccountPanel, ActorDashboardShell, DashboardBanner, DashboardUnavailable, operatorHome } from "@/features/dashboard/actor-workspace";
import { OperatorOverview } from "@/features/dashboard/operator-dashboard";
import { MarketplaceMonitor } from "@/features/marketplace/orders";
import { marketplaceData } from "@/features/marketplace/server";
import { monitorSchema } from "@/features/marketplace/contract";
import { DashboardLoading } from "@/features/dashboard/dashboard-loading";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

async function OperatorResults({ token, view }: { token: string; view: "overview" | "evidence" | "sources" }) {
  const data = await dashboardData(token, "/me/operator/dashboard", operatorSummary);
  const marketplace = view === "overview" ? await marketplaceData("/me/operator/marketplace", token, monitorSchema) : null;
  return data ? <><OperatorOverview data={data} view={view} />
    {view === "overview" && (marketplace ? <MarketplaceMonitor data={marketplace} /> : <DashboardUnavailable href={operatorHome} />)}</>
    : <DashboardUnavailable href={view === "overview" ? operatorHome : operatorHome + "?view=" + view} />;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  const session = await dashboardSession("operator");
  const { view } = await searchParams;
  const active = view === "evidence" || view === "sources" || view === "account" ? view : "overview";
  const t = await getTranslations("ActorDashboard");
  const portals = await getTranslations("Portals.operator");
  return <ActorDashboardShell role="operator" active={active} admitted={Boolean(session)} name={session?.displayName}>
    {active === "account" && session ? <ActorAccountPanel name={session.displayName} href={operatorHome} /> : <>
      <DashboardBanner title={active === "evidence" || active === "sources" ? t(active) : portals("name")} description={t("operatorDescription")}>
        {session && active === "overview" && <Link href={operatorHome + "?view=evidence"} className={buttonVariants({ variant: "outline" })}>
          {t("evidence")}
        </Link>}
      </DashboardBanner>
      {session && active !== "account" ? <Suspense key={active} fallback={<DashboardLoading />}>
        <OperatorResults token={session.token} view={active} />
      </Suspense> : <DashboardUnavailable href={active === "overview" ? operatorHome : `${operatorHome}?view=${active}`} />}
    </>}
  </ActorDashboardShell>;
}
