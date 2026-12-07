import { AuthIntl } from "@/features/auth/components/auth-intl";
import { redirect } from "next/navigation";
import { z } from "zod";

import { AuthShell } from "@/features/auth/components/auth-shell";
import { AccountForm } from "@/features/auth/components/live-auth";
import { getTranslations } from "next-intl/server";
import { accountApi, accountSession } from "@/features/auth/server/account";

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
  const auth = await getTranslations("Auth.errors");
  return <AuthIntl><AuthShell eyebrow={t("eyebrow")} title={t("title")} description={t("description")}>
    {account ? <div className="grid gap-5">
      {account.profile && <p className="break-words font-medium">{account.profile.full_name}</p>}
      <AccountForm needsProfile={!account.profile} />
    </div> : <p role="alert">{auth("service_unavailable")}</p>}
  </AuthShell></AuthIntl>;
}
