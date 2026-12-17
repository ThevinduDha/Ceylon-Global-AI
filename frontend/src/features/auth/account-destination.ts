import type { AccountSnapshot } from "@/features/business/onboarding-contract";

const artisanDestinations = ["/account", "/onboarding", "/dashboard"] as const;
const destinations = [...artisanDestinations, "/buyer/dashboard", "/operator/dashboard"] as const;
type AccountDestination = (typeof destinations)[number];

export function accountDestination(account: AccountSnapshot): (typeof artisanDestinations)[number] {
  if (!account.profile) return "/account";
  return account.onboarding_status === "complete" ? "/dashboard" : "/onboarding";
}

export function isAccountDestination(value: unknown): value is AccountDestination {
  return destinations.some((destination) => destination === value);
}
