import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { operatorSummary } from "@/features/dashboard/actor-contract";
import { dashboardData, dashboardSession } from "@/features/dashboard/actor-data";
import { ActorAccountPanel, ActorDashboardShell, DashboardBanner, DashboardUnavailable, operatorHome } from "@/features/dashboard/actor-workspace";
import { OperatorOverview } from "@/features/dashboard/operator-dashboard";
import { DashboardLoading } from "@/features/dashboard/dashboard-loading";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

async function OperatorResults({ token, evidence }: { token: string; evidence: boolean }) {
  const data = await dashboardData(token, "/me/operator/dashboard", operatorSummary);
  return data ? <OperatorOverview data={data} evidence={evidence} />
    : <DashboardUnavailable href={evidence ? operatorHome + "?view=evidence" : operatorHome} />;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  const session = await dashboardSession("operator");
  const { view } = await searchParams;
  const active = view === "evidence" || view === "account" ? view : "overview";
  const t = await getTranslations("ActorDashboard");
  const portals = await getTranslations("Portals.operator");
  return <ActorDashboardShell role="operator" active={active} admitted={Boolean(session)} name={session?.displayName}>
    {active === "account" && session ? <ActorAccountPanel name={session.displayName} href={operatorHome} /> : <>
      <DashboardBanner title={active === "evidence" ? t("evidence") : portals("name")} description={t("operatorDescription")} />
      {session ? <Suspense key={active} fallback={<DashboardLoading />}>
        <OperatorResults token={session.token} evidence={active === "evidence"} />
      </Suspense> : <DashboardUnavailable href={operatorHome} />}
    </>}
  </ActorDashboardShell>;
}
