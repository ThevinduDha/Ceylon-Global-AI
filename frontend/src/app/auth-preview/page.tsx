import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";

import { AuthPreview } from "@/features/auth/components/auth-preview";

export async function generateMetadata() {
  const t = await getTranslations("Preview");
  return { title: t("title"), description: t("description"), robots: { index: false, follow: false } };
}

export default async function AuthPreviewPage() {
  const { Preview, Auth, Validation, Navigation, Appearance } = await getMessages();
  return <NextIntlClientProvider messages={{ Preview, Auth, Validation, Navigation, Appearance }}><AuthPreview /></NextIntlClientProvider>;
}
