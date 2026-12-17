import { ArrowRight, BriefcaseBusiness, Settings, UserRound } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LanguageSwitcher } from "@/components/theme/language-switcher";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { buttonVariants } from "@/components/ui/button";
import { loadAccount } from "@/features/auth/server/account";
import { SettingsFrame, SettingsUnavailable } from "@/features/settings/settings-frame";
import { WorkspacePageHeading } from "@/features/workspace/workspace-shell";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("Settings");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function SettingsPage() {
  const snapshot = await loadAccount();
  if (snapshot.status === 401 || snapshot.status === 403) redirect("/login");
  if (snapshot.status !== 200) return <SettingsUnavailable href="/settings" />;
  const { account } = snapshot;
  if (!account.profile) redirect("/account");
  const t = await getTranslations("Settings");
  const businessLabels = await getTranslations("Onboarding");
  const auth = await getTranslations("Auth");
  const navigation = await getTranslations("Navigation");

  return (
    <SettingsFrame name={account.profile.full_name}>
      <WorkspacePageHeading icon={<Settings />} title={t("title")} description={t("description")} />
      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-labelledby="business-settings" className="workspace-panel space-y-4 p-4 sm:p-6">
          <h2 id="business-settings" className="flex items-center gap-3 text-lg font-semibold">
            <span className="gradient-icon" data-tone="emerald"><BriefcaseBusiness aria-hidden="true" className="size-5" /></span> {t("business")}
          </h2>
          <p className="text-sm text-muted-foreground">{t(account.business ? "businessDescription" : "incomplete")}</p>
          {account.business && <p className="font-medium">{account.business.name}</p>}
          <Link href={account.business ? "/settings/business" : "/onboarding"} prefetch={false}
            className={buttonVariants({ className: "min-h-11 max-w-full whitespace-normal text-start" })}>
            <span className="min-w-0">{account.business ? t("editor") : businessLabels("start")}</span>
            <ArrowRight aria-hidden="true" />
          </Link>
        </section>
        <section aria-labelledby="account-settings" className="workspace-panel space-y-3 p-4 sm:p-6">
          <h2 id="account-settings" className="flex items-center gap-3 text-lg font-semibold">
            <span className="gradient-icon" data-tone="violet"><UserRound aria-hidden="true" className="size-5" /></span> {t("account")}
          </h2>
          <dl>
            <dt className="text-sm text-muted-foreground">{auth("fullName")}</dt>
            <dd className="mt-1 font-medium">{account.profile.full_name}</dd>
          </dl>
          <Link href="/account" prefetch={false} className={buttonVariants({ variant: "outline", className: "min-h-11 max-w-full whitespace-normal" })}>
            {t("openAccount")}
          </Link>
        </section>
        <section aria-labelledby="preference-settings" className="workspace-panel space-y-4 p-4 sm:p-6 lg:col-span-2">
          <h2 id="preference-settings" className="text-lg font-semibold">{t("preferences")}</h2>
          <div className="flex flex-wrap items-center gap-2 border-b pb-3">
            <p className="text-sm font-medium">{navigation("language")}</p>
            <LanguageSwitcher />
          </div>
          <ThemeSwitcher />
        </section>
      </div>
    </SettingsFrame>
  );
}
