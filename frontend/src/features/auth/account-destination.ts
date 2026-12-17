import type { AccountSnapshot } from "@/features/business/onboarding-contract";

const destinations = ["/account", "/onboarding", "/dashboard"] as const;
type AccountDestination = (typeof destinations)[number];

export function accountDestination(account: AccountSnapshot): AccountDestination {
  if (!account.profile) return "/account";
  return account.onboarding_status === "complete" ? "/dashboard" : "/onboarding";
}

export function isAccountDestination(value: unknown): value is AccountDestination {
  return destinations.some((destination) => destination === value);
}
