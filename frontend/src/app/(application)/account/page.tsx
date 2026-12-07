import { AuthIntl } from "@/features/auth/components/auth-intl";
import { redirect } from "next/navigation";
import { z } from "zod";

import { AuthShell } from "@/features/auth/components/auth-shell";
import { FormErrorAlert } from "@/features/auth/components/form-feedback";
import { AccountForm, AccountLogoutItem } from "@/features/auth/components/live-auth";
import { getTranslations } from "next-intl/server";
import { accountApi, accountSession } from "@/features/auth/server/account";
import { WorkspacePageHeading, WorkspaceShell } from "@/features/workspace/workspace-shell";

const accountSchema = z.object({
  id: z.string().uuid(),
  profile: z.object({ id: z.string().uuid(), full_name: z.string() }).nullable(),
});
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = await getTranslations("Account");
  return { title: t("title"), description: t("description") };
}

export default async function AccountPage() {
  const session = await accountSession();
  if (session.status === 401 || session.status === 403) redirect("/login");

  let account: z.infer<typeof accountSchema> | undefined;
  let rejected = false;
  if (session.status === 200) {
    try {
      const response = await accountApi(session.token);
      rejected = response.status === 401 || response.status === 403;
      if (response.ok) {
        const result = accountSchema.parse(await response.json());
        if (result.id === session.id && (!result.profile || result.profile.id === session.id)) account = result;
      }
    } catch {
      // Render the generic unavailable state without profile data.
    }
  }
  if (rejected) redirect("/login");

  const t = await getTranslations("Account");
  const auth = await getTranslations("Auth");

  if (account?.profile) {
    const name = account.profile.full_name;
    return (
      <AuthIntl>
        <WorkspaceShell active="account" links={{ account: "/account" }} accountName={name} accountAction={<AccountLogoutItem />}>
          <WorkspacePageHeading title={t("title")} description={t("description")} />
          <dl className="max-w-2xl rounded-lg border border-s-2 border-s-accent bg-card px-5 py-4">
            <dt className="text-sm text-muted-foreground">{auth("fullName")}</dt>
            <dd className="mt-1 font-semibold wrap-anywhere">{name}</dd>
          </dl>
        </WorkspaceShell>
      </AuthIntl>
    );
  }

  return <AuthIntl><AuthShell eyebrow={t("eyebrow")} title={t("title")} description={t("description")}>
    {account ? <AccountForm needsProfile /> : <FormErrorAlert error={{ code: "service_unavailable" }} />}
  </AuthShell></AuthIntl>;
}
