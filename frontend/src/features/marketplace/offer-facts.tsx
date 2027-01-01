import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { money, type Offer } from "./contract";

export async function OfferFacts({ offer }: { offer: Offer }) {
  const t = await getTranslations("Marketplace");
  const p = await getTranslations("Products");
  const dimensions = [offer.length, offer.width, offer.height].filter(Boolean).join(" × ");
  return <div className="space-y-2">
    <p className="text-2xl font-semibold text-foreground">{money(offer.price, offer.currency)}{offer.selling_unit && <span className="ms-2 text-sm font-normal">/ {t("sellingUnits." + offer.selling_unit)}</span>}</p>
    <dl className="grid gap-1 text-sm text-muted-foreground">
      <div>{t(offer.availability)}</div>
      {offer.materials.length > 0 && <div>{offer.materials.map(material => p("materials." + material)).join(", ")}</div>}
      <div>{t("minimum")} &middot; {offer.minimum_quantity}</div>
      {offer.lead_time_days !== null && <div>{t("leadTimeSummary", { count: offer.lead_time_days })}</div>}
      {offer.volume && <div>{offer.volume} {offer.volume_unit}</div>}
      {dimensions && <div>{dimensions} {offer.dimension_unit}</div>}
      {offer.weight && <div>{offer.weight} {offer.weight_unit}</div>}
    </dl>
  </div>;
}

export async function BuyLink({ offer }: { offer: Offer }) {
  const t = await getTranslations("Marketplace");
  return <a href={"/buyer/checkout?asset=" + offer.asset_id} className={buttonVariants()}>{t("buy")}</a>;
}
