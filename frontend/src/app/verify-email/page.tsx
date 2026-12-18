import { AuthIntl } from "@/features/auth/components/auth-intl";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { LiveCodeAuth } from "@/features/auth/components/live-code-auth";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { stagingPasswordSignupEnabled } from "@/lib/staging/runtime";

export async function generateMetadata() {
  const t = await getTranslations("Auth.verify");
  return { title: t("title"), description: t("description") };
}

export default async function Page() {
  if (stagingPasswordSignupEnabled()) redirect("/login");
  const t = await getTranslations("Auth.verify");
  return <AuthIntl><AuthShell eyebrow={t("eyebrow")} title={t("title")} description={t("description")}><LiveCodeAuth screen="verify" /></AuthShell></AuthIntl>;
}
