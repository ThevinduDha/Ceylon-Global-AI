import { AuthIntl } from "@/features/auth/components/auth-intl";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { LiveCodeAuth } from "@/features/auth/components/live-code-auth";
import { getTranslations } from "next-intl/server";
import { passwordSignupEnabled } from "@/lib/staging/runtime";

export async function generateMetadata() {
  const t = await getTranslations("Auth.register");
  return { title: t("title"), description: t(passwordSignupEnabled() ? "stagingDescription" : "description") };
}

export default async function Page() {
  const t = await getTranslations("Auth.register");
  return <AuthIntl><AuthShell eyebrow={t("eyebrow")} title={t("title")} description={t(passwordSignupEnabled() ? "stagingDescription" : "description")}><LiveCodeAuth screen="register" /></AuthShell></AuthIntl>;
}
