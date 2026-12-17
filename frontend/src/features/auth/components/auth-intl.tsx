import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";

export async function AuthIntl({ children }: { children: ReactNode }) {
  const { Auth, Validation, Account, Navigation, Appearance } = await getMessages();
  return <NextIntlClientProvider messages={{ Auth, Validation, Account, Navigation, Appearance }}>{children}</NextIntlClientProvider>;
}
