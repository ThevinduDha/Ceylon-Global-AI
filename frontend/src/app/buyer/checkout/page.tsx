import { getTranslations } from "next-intl/server";
import { dashboardSession } from "@/features/dashboard/actor-data";
import { ActorDashboardShell, DashboardUnavailable } from "@/features/dashboard/actor-workspace";
import { loadOffer } from "@/features/marketplace/server";
import { Checkout } from "@/features/marketplace/actions";
import { OfferFacts } from "@/features/marketplace/offer-facts";
import { loadShowcase } from "@/features/portfolio/server/showcase-api";
import { showcaseImageHref } from "@/features/portfolio/portfolio-contract";
import { ProductPhoto } from "@/features/products/product-media";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ asset?: string }> }) {
  const session = await dashboardSession("buyer");
  const { asset } = await searchParams;
  const offer = asset ? await loadOffer(asset) : null;
  if (!offer) notFound();
  const showcase = await loadShowcase(offer.slug);
  if (showcase.kind !== "ready") notFound();
  const item = showcase.data.items.find(item => item.image.asset_id === offer.asset_id);
  if (!item) notFound();
  const t = await getTranslations("Marketplace");
  return <ActorDashboardShell role="buyer" active="discover" admitted={Boolean(session)} name={session?.displayName}>
    <h1 className="type-page">{t("checkout")}</h1>
    {session ? <div className="grid gap-5 lg:grid-cols-2">
      <article className="workspace-panel overflow-hidden">
        <ProductPhoto src={showcaseImageHref(offer.slug, item.image.asset_id)} alt={item.name} unavailable={t("error")} eager fit="contain" className="buyer-gallery-photo" sizes="(max-width: 1024px) 90vw, 45vw" />
        <div className="space-y-3 p-5"><h2 className="type-section">{item.name}</h2><p>{showcase.data.business_name}</p><OfferFacts offer={offer} /></div>
      </article>
      <Checkout offer={offer} />
    </div> : <DashboardUnavailable href={"/buyer/checkout?asset=" + offer.asset_id} />}
  </ActorDashboardShell>;
}
