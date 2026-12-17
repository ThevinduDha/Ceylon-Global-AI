import { AuthIntl } from "@/features/auth/components/auth-intl";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { LiveAuth } from "@/features/auth/components/live-auth";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("Auth.register");
  return { title: t("title"), description: t("description") };
}

export default async function Page() {
  const t = await getTranslations("Auth.register");
  return <AuthIntl><AuthShell eyebrow={t("eyebrow")} title={t("title")} description={t("description")}><LiveAuth screen="register" /></AuthShell></AuthIntl>;
}
