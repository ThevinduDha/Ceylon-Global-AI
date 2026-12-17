import { consultationDestination, consultantHref, marketDestinationFor } from "@/features/export-consultant/handoff";
import { destinationQuery } from "@/features/market-intelligence/contract";

export function productJourney(id: string, destination?: unknown) {
  const product = `/products/${id}`;
  const target = consultationDestination(destination);
  const market = marketDestinationFor(target);
  const targetQuery = target ? `?destination=${target}` : "";
  const dashboard = new URLSearchParams({ productId: id });
  if (target) dashboard.set("destination", target);
  const marketParams = new URLSearchParams(destinationQuery(market));
  marketParams.set("view", "pricing");
  return {
    dashboard: `/dashboard?${dashboard}`,
    detail: product + targetQuery,
    editor: `${product}/edit${targetQuery}`,
    studio: `${product}/studio${targetQuery}`,
    market: `${product}/market-intelligence${destinationQuery(market)}`,
    pricing: `${product}/market-intelligence?${marketParams}`,
    consultant: consultantHref(id, target),
    readiness: `${product}/export-readiness${targetQuery}`,
  };
}
