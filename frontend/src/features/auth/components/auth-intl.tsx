import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";

export async function AuthIntl({ children, dashboard }: { children: ReactNode; dashboard?: "artisan" | "actor" }) {
  const { Auth, Validation, Account, Navigation, Appearance, ActorDashboard, MarketIntelligence, Products } = await getMessages();
  return <NextIntlClientProvider messages={{ Auth, Validation, Account, Navigation, Appearance,
    ...(dashboard && { ActorDashboard }), ...(dashboard === "artisan" && { MarketIntelligence, Products }),
  }}>{children}</NextIntlClientProvider>;
}
