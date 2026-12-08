import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";

export async function ProductManagementIntl({ children }: { children: ReactNode }) {
  const { ProductEditor, Products, Common, Accessibility } = await getMessages();
  return <NextIntlClientProvider messages={{ ProductEditor, Products, Common, Accessibility }}>{children}</NextIntlClientProvider>;
}
