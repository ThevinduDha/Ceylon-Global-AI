import { getTranslations } from "next-intl/server";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { galleryPage, savedPage } from "@/features/dashboard/actor-contract";
import { dashboardData, dashboardSession } from "@/features/dashboard/actor-data";
import { ActorAccountPanel, ActorDashboardShell, buyerHome, DashboardBanner, DashboardUnavailable } from "@/features/dashboard/actor-workspace";
import { GalleryFilters, GalleryItems, galleryParams, GalleryPagination, galleryQuery, type BuyerQuery } from "@/features/dashboard/buyer-gallery";
import { DashboardLoading } from "@/features/dashboard/dashboard-loading";
import { Orders } from "@/features/marketplace/orders";
import { marketplaceData } from "@/features/marketplace/server";
import { ordersSchema } from "@/features/marketplace/contract";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

async function BuyerResults({ token, query, view, href }: {
  token: string; query: ReturnType<typeof galleryQuery>; view: "overview" | "discover" | "saved"; href: string;
}) {
  const result = view === "saved"
    ? await dashboardData(token, `/me/buyer/saved?page=${query.page}`, savedPage)
    : await dashboardData(token, `/me/buyer/gallery?${galleryParams(query)}`, galleryPage);
  if (!result) return <DashboardUnavailable href={href} />;
  const entries = result.items.map((item) => "item" in item ? item : { kind: item.kind, target: item.target, item });
  return <>
    <GalleryItems entries={entries} saved={view === "saved"} query={query} />
    <GalleryPagination query={query} saved={view === "saved"} next={result.next_page} />
  </>;
}

export default async function Page({ searchParams }: { searchParams: Promise<BuyerQuery> }) {
  const session = await dashboardSession("buyer");
  const params = await searchParams;
  const view = params.view === "saved" || params.view === "discover" || params.view === "account" ? params.view : "overview";
  if (params.view === "orders") {
    const t = await getTranslations("Marketplace");
    const data = session ? await marketplaceData("/me/buyer/marketplace/orders", session.token, ordersSchema) : null;
    return <ActorDashboardShell role="buyer" admitted={Boolean(session)} active="myOrders" name={session?.displayName}>
      <DashboardBanner title={t("myOrders")} />
      {data ? <Orders orders={data.orders} simulationEnabled={data.simulation_enabled} /> : <DashboardUnavailable href={buyerHome + "?view=orders"} />}
    </ActorDashboardShell>;
  }
  const t = await getTranslations("ActorDashboard");
  const portal = await getTranslations("Portals.buyer");
  const query = galleryQuery(params);
  const retryParams = view === "saved" ? new URLSearchParams({ page: String(query.page) }) : galleryParams(query);
  if (view !== "overview") retryParams.set("view", view);
  const href = `${buyerHome}?${retryParams}`;
  return <ActorDashboardShell role="buyer" active={view} admitted={Boolean(session)} name={session?.displayName}>
    {view === "account" && session ? <ActorAccountPanel name={session.displayName} href={buyerHome} /> : <>
      <DashboardBanner label={view === "overview" && session?.displayName ? t("buyerWelcome", { name: session.displayName }) : undefined}
        title={view === "saved" ? t("saved") : view === "discover" ? t("discover") : portal("name")}
        description={t(view === "saved" ? "savedDescription" : "buyerDescription")}>
        {session && (view === "saved"
          ? <Link href={`${buyerHome}?view=discover`} className={buttonVariants({ variant: "outline" })}>{t("discover")}</Link>
          : <Link href="/artisans" className={buttonVariants({ variant: "outline" })}>
              {t("publicDirectory")}<ArrowUpRight aria-hidden="true" />
            </Link>)}
      </DashboardBanner>
      {session && view !== "saved" && view !== "account" && <>
        <GalleryFilters query={query} />
      </>}
      {session && view !== "account" ? <Suspense key={`${view}:${galleryParams(query)}`} fallback={<DashboardLoading />}>
        <BuyerResults token={session.token} query={query} view={view} href={href} />
      </Suspense> : <DashboardUnavailable href={href} />}
    </>}
  </ActorDashboardShell>;
}
