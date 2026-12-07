import { ArrowLeft } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Container } from "@/components/layout/container";
import { BrandLogo } from "@/components/shared/brand-logo";
import { ErrorState } from "@/components/shared/error-state";
import { LanguageSwitcher } from "@/components/theme/language-switcher";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { buttonVariants } from "@/components/ui/button";
import { AuthIntl } from "@/features/auth/components/auth-intl";
import { AccountLogoutItem } from "@/features/auth/components/live-auth";
import { accountSession, accountSnapshot } from "@/features/auth/server/account";
import { OnboardingForm } from "@/features/business/onboarding-form";
import { WorkspaceAccountMenu } from "@/features/workspace/workspace-account-menu";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("Onboarding");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function OnboardingPage() {
  const session = await accountSession();
  const snapshot = session.status === 200 ? await accountSnapshot(session.token, session.id) : session;
  if (snapshot.status === 401 || snapshot.status === 403) redirect("/login");
  if (snapshot.status === 200 && (!snapshot.account.profile || snapshot.account.business)) redirect("/account");

  const t = await getTranslations("Onboarding");
  const workspace = await getTranslations("Workspace");
  const accessibility = await getTranslations("Accessibility");
  const { Onboarding } = await getMessages();
  const name = snapshot.status === 200 ? snapshot.account.profile?.full_name : undefined;

  return (
    <>
      <a href="#onboarding-content" className="sr-only focus:not-sr-only focus:absolute focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2">
        {accessibility("skip")}
      </a>
      <header className="border-b bg-card">
        <Container className="flex max-w-6xl flex-wrap items-center justify-between gap-2 py-3 wrap-anywhere">
          <BrandLogo />
          <div className="flex flex-wrap items-center gap-1">
            <LanguageSwitcher />
            <ThemeSwitcher compact />
            {name && <AuthIntl>
              <WorkspaceAccountMenu name={name} label={workspace("accountMenu")} accountLabel={workspace("account")} accountHref="/account" action={<AccountLogoutItem />} />
            </AuthIntl>}
          </div>
        </Container>
      </header>
      <main id="onboarding-content" tabIndex={-1} className="py-6 wrap-anywhere sm:py-10">
        <Container className="max-w-6xl">
          <Link href="/account" prefetch={false} className={buttonVariants({ variant: "ghost", className: "mb-5 max-w-full whitespace-normal text-start" })}>
            <ArrowLeft aria-hidden="true" /> <span className="min-w-0">{t("accountLink")}</span>
          </Link>
          <NextIntlClientProvider messages={{ Onboarding }}>
            {name ? <OnboardingForm /> : (
              <div className="max-w-xl space-y-4">
                <h1 className="text-2xl font-semibold">{t("title")}</h1>
                <ErrorState title={t("unavailable")} description={t("errors.SERVICE_UNAVAILABLE")} />
                <a href="/onboarding" className={buttonVariants({ variant: "outline" })}>{t("retry")}</a>
              </div>
            )}
          </NextIntlClientProvider>
        </Container>
      </main>
    </>
  );
}
