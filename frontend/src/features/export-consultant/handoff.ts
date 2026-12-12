export const targets = ["EU", "LK", "GB", "US", "DE", "FR", "AU"] as const;
export type Target = "" | (typeof targets)[number];

const marketTargets = { USA: "US", GBR: "GB", DEU: "DE", FRA: "FR", AUS: "AU" } as const;

export function consultationDestination(value: unknown): Target {
  if (typeof value !== "string") return "";
  if (Object.hasOwn(marketTargets, value)) return marketTargets[value as keyof typeof marketTargets];
  return targets.find((target) => target === value) ?? "";
}

export function marketDestinationFor(target: Target) {
  return (Object.keys(marketTargets) as (keyof typeof marketTargets)[]).find((code) => marketTargets[code] === target);
}

export function consultantHref(productId: string, destination?: string) {
  const query = new URLSearchParams({ productId });
  const target = consultationDestination(destination);
  if (target) query.set("destination", target);
  return `/export-consultant?${query}`;
}
