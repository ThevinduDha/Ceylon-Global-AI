import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import { AuthIntl } from "@/features/auth/components/auth-intl";
import { AccountLogoutItem } from "@/features/auth/components/live-auth";
import { workspaceLinks } from "@/features/workspace/workspace-navigation";
import { WorkspaceShell } from "@/features/workspace/workspace-shell";

export function ProductWorkspace({ name, children, active = "products", studioHref }: {
  name?: string; children: ReactNode; active?: "receivedOrders" | "products" | "portfolio" | "studio" | "markets" | "pricing" | "consultant" | "readiness";
  studioHref?: string;
}) {
  return (
    <WorkspaceShell active={active} links={studioHref ? { ...workspaceLinks, studio: studioHref } : workspaceLinks} accountName={name}
      accountAction={name ? <AuthIntl><AccountLogoutItem /></AuthIntl> : undefined}>
      {children}
    </WorkspaceShell>
  );
}

export function ProductIssue({ kind, href }: { kind: "unavailable" | "invalid"; href: string }) {
  const t = useTranslations("Products");
  const common = useTranslations("Common");
  return (
    <section className="workspace-panel max-w-xl space-y-4 border-s-2 border-s-destructive p-5">
      <div className="flex items-start gap-3" role="alert">
        <CircleAlert className="size-5 shrink-0 text-destructive" aria-hidden="true" />
        <div className="min-w-0">
          <h2 className="font-semibold">{t(kind === "invalid" ? "invalid" : "unavailable")}</h2>
          <p className="mt-1 text-sm/relaxed text-muted-foreground">{t(kind === "invalid" ? "invalidDescription" : "unavailableDescription")}</p>
        </div>
      </div>
      <a className={buttonVariants({ variant: "outline", className: "min-h-11" })} href={href}>
        {kind === "invalid" ? t("firstPage") : common("retry")}
      </a>
    </section>
  );
}
