import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { CircleAlert } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { AuthIntl } from "@/features/auth/components/auth-intl";
import { AccountLogoutItem } from "@/features/auth/components/live-auth";
import { workspaceLinks } from "@/features/workspace/workspace-navigation";
import { WorkspacePageHeading, WorkspaceShell } from "@/features/workspace/workspace-shell";

export function SettingsFrame({ name, children }: { name?: string; children: ReactNode }) {
  return (
    <AuthIntl>
      <WorkspaceShell active="settings" links={workspaceLinks} accountName={name} accountAction={name && <AccountLogoutItem />}>
        {children}
      </WorkspaceShell>
    </AuthIntl>
  );
}

export async function SettingsUnavailable({ href }: { href: "/settings" | "/settings/business" }) {
  const t = await getTranslations("Settings");
  const common = await getTranslations("Common");
  return (
    <SettingsFrame>
      <WorkspacePageHeading title={t(href === "/settings" ? "title" : "editor")} />
      <div role="alert" className="flex max-w-xl items-start gap-2 rounded-lg border border-destructive/30 bg-destructive-soft p-4 text-destructive">
        <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
        <p>{t("errors.SERVICE_UNAVAILABLE")}</p>
      </div>
      <a href={href} className={buttonVariants({ variant: "outline", className: "min-h-11" })}>{common("retry")}</a>
    </SettingsFrame>
  );
}
