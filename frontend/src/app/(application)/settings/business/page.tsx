import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { loadAccount } from "@/features/auth/server/account";
import { BusinessEditor } from "@/features/business/business-editor";
import { businessSettings } from "@/features/business/business-settings-contract";
import { SettingsFrame, SettingsUnavailable } from "@/features/settings/settings-frame";
import { WorkspacePageHeading } from "@/features/workspace/workspace-shell";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("Settings");
  return { title: t("editor"), robots: { index: false, follow: false } };
}

export default async function BusinessSettingsPage() {
  const snapshot = await loadAccount();
  if (snapshot.status === 401 || snapshot.status === 403) redirect("/login");
  if (snapshot.status !== 200) return <SettingsUnavailable href="/settings/business" />;
  const { account } = snapshot;
  if (!account.profile) redirect("/account");
  if (!account.business) redirect("/onboarding");
  const t = await getTranslations("Settings");
  const { Settings, Onboarding } = await getMessages();
  return (
    <SettingsFrame name={account.profile.full_name}>
      <WorkspacePageHeading title={t("editor")} description={t("editorDescription")} />
      <NextIntlClientProvider messages={{ Settings, Onboarding }}>
        <BusinessEditor initial={businessSettings(account.business)} />
      </NextIntlClientProvider>
    </SettingsFrame>
  );
}
