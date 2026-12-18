import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";

export async function AuthIntl({ children, dashboard }: { children: ReactNode; dashboard?: "artisan" | "actor" }) {
  const { Auth, Validation, Account, Navigation, Appearance, ActorDashboard, MarketIntelligence, Products, Enhancements, Accessibility, Marketplace } = await getMessages();
  return <NextIntlClientProvider messages={{ Auth, Validation, Account, Navigation, Appearance, Marketplace,
    ...(dashboard && { ActorDashboard, Enhancements, Accessibility }), ...(dashboard === "artisan" && { MarketIntelligence, Products }),
  }}>{children}</NextIntlClientProvider>;
}
