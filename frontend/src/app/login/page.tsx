import { AuthIntl } from "@/features/auth/components/auth-intl";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { LoginEntry } from "@/features/auth/components/login-entry";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("Auth.login");
  return { title: t("title"), description: t("description") };
}

export default async function Page() {
  const t = await getTranslations("Auth.login");
  return <AuthIntl><AuthShell eyebrow={t("eyebrow")} title={t("title")} description={t("description")}><LoginEntry /></AuthShell></AuthIntl>;
}
