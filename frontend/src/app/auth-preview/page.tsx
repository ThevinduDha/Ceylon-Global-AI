import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { AuthPreview } from "@/features/auth/components/auth-preview";
import { stagingPasswordSignupEnabled } from "@/lib/staging/runtime";

export async function generateMetadata() {
  const t = await getTranslations("Preview");
  return { title: t("title"), description: t("description"), robots: { index: false, follow: false } };
}

export default async function AuthPreviewPage() {
  if (stagingPasswordSignupEnabled()) redirect("/portals");
  const { Preview, Auth, Validation, Navigation, Appearance } = await getMessages();
  return <NextIntlClientProvider messages={{ Preview, Auth, Validation, Navigation, Appearance }}><AuthPreview /></NextIntlClientProvider>;
}
