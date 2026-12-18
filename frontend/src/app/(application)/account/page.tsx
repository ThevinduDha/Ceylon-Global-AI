import { AuthIntl } from "@/features/auth/components/auth-intl";
import { ArrowRight, CheckCircle2, UserRound } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { FormErrorAlert } from "@/features/auth/components/form-feedback";
import { AccountForm, AccountLogoutItem } from "@/features/auth/components/live-auth";
import { getTranslations } from "next-intl/server";
import { loadAccount } from "@/features/auth/server/account";
import { workspaceLinks } from "@/features/workspace/workspace-navigation";
import { WorkspacePageHeading, WorkspaceShell } from "@/features/workspace/workspace-shell";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("Account");
  return { title: t("title"), description: t("description") };
}

export default async function AccountPage() {
  const snapshot = await loadAccount();
  if (snapshot.status === 401 || snapshot.status === 403) redirect("/login");
  const account = snapshot.status === 200 ? snapshot.account : undefined;

  const t = await getTranslations("Account");
  const auth = await getTranslations("Auth");
  const onboarding = await getTranslations("Onboarding");
  const workspace = await getTranslations("Workspace");

  if (account?.profile) {
    const name = account.profile.full_name;
    return (
      <AuthIntl>
        <WorkspaceShell active="account" links={account.business ? workspaceLinks : { account: workspaceLinks.account }}
          accountName={name} accountAction={<AccountLogoutItem />}>
          <WorkspacePageHeading icon={<UserRound />} title={t("title")} description={t("description")} />
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <dl className="workspace-panel space-y-2 p-5">
            <dt className="text-sm text-muted-foreground">{auth("fullName")}</dt>
            <dd className="text-xl font-semibold wrap-anywhere">{name}</dd>
          </dl>
          <section aria-labelledby="business-setup" className="workspace-panel border-s-[3px] border-s-accent p-5">
            {account.business ? (
              <>
                <h2 id="business-setup" className="flex items-start gap-2 text-lg font-semibold">
                  <CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" />
                  {onboarding("completeTitle")}
                </h2>
                <p className="mt-2 font-medium wrap-anywhere">{account.business.name}</p>
                <Link href="/dashboard" prefetch={false} className={buttonVariants({ className: "mt-4 whitespace-normal" })}>
                  {workspace("overview")} <ArrowRight aria-hidden="true" />
                </Link>
              </>
            ) : (
              <>
                <h2 id="business-setup" className="text-lg font-semibold">{onboarding("title")}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{onboarding("description")}</p>
                <Link href="/onboarding" prefetch={false} className={buttonVariants({ className: "mt-4 whitespace-normal" })}>
                  {onboarding("start")} <ArrowRight aria-hidden="true" />
                </Link>
              </>
            )}
          </section>
          </div>
        </WorkspaceShell>
      </AuthIntl>
    );
  }

  return <AuthIntl><AuthShell eyebrow={t("eyebrow")} title={t("title")} description={t("description")}>
    {account ? <AccountForm needsProfile /> : <FormErrorAlert error={{ code: "service_unavailable" }} />}
  </AuthShell></AuthIntl>;
}
