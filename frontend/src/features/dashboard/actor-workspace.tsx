import { ArrowRight, CircleAlert, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import type { ReactNode } from "react";

import { buttonVariants } from "@/components/ui/button";
import { AuthIntl } from "@/features/auth/components/auth-intl";
import { AccountForm, AccountLogoutItem } from "@/features/auth/components/live-auth";
import { WorkspaceShell } from "@/features/workspace/workspace-shell";
import type { WorkspacePage } from "@/features/workspace/workspace-navigation";
import "./actor-workspace.css";

export const buyerHome = "/buyer/dashboard";
export const operatorHome = "/operator/dashboard";

const links = {
  buyer: { overview: buyerHome, discover: `${buyerHome}?view=discover`, saved: `${buyerHome}?view=saved`, myOrders: `${buyerHome}?view=orders`, account: `${buyerHome}?view=account` },
  operator: { overview: operatorHome, evidence: `${operatorHome}?view=evidence`, sources: `${operatorHome}?view=sources`, account: `${operatorHome}?view=account` },
};

export function ActorDashboardShell({ role, active, name, admitted, children }: {
  role: "buyer" | "operator"; active: WorkspacePage; name?: string; admitted: boolean; children: ReactNode;
}) {
  const portals = useTranslations("Portals");
  const label = portals(`${role}.name`);
  return <AuthIntl dashboard="actor"><WorkspaceShell actor={role} workspaceName={label} active={active}
    links={admitted ? links[role] : {}} accountName={admitted ? name ?? label : undefined}
    accountAction={admitted ? <AccountLogoutItem /> : undefined}>
    {children}
  </WorkspaceShell></AuthIntl>;
}

export function DashboardBanner({ label, title, description, children }: {
  label?: string; title: string; description?: string; children?: ReactNode;
}) {
  return <header className="actor-dashboard-banner">
    <div className="min-w-0 space-y-2">
      {label && <p className="text-sm font-semibold" dir="auto">{label}</p>}
      <h1 className="type-page" dir="auto">{title}</h1>
      {description && <p className="max-w-prose text-sm/relaxed sm:text-base/relaxed">{description}</p>}
    </div>
    {children}
  </header>;
}

export function DashboardUnavailable({ href }: { href: string }) {
  const t = useTranslations("ActorDashboard");
  const common = useTranslations("Common");
  return <section className="workspace-panel max-w-xl space-y-4 border-s-[3px] border-s-accent p-5 sm:p-6">
    <div role="alert" className="flex items-start gap-3">
      <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent" />
      <div className="min-w-0 space-y-1">
        <h2 className="font-semibold">{t("unavailable")}</h2>
        <p className="text-sm/relaxed text-muted-foreground">{common("tryAgain")}</p>
      </div>
    </div>
    <a href={href} className={buttonVariants({ variant: "outline" })}><RotateCcw aria-hidden="true" />{common("retry")}</a>
  </section>;
}

export function ActorAccountPanel({ name, href }: { name?: string; href: string }) {
  const t = useTranslations("Workspace");
  return <>
    <DashboardBanner title={t("account")} label={name} />
    <section className="workspace-panel max-w-lg space-y-4 p-5" aria-label={t("account")}>
      <AccountForm needsProfile={false} />
      <Link href={href} className="actor-dashboard-link">{t("overview")} <ArrowRight aria-hidden="true" className="size-4" /></Link>
    </section>
  </>;
}
