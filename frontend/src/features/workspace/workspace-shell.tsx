import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ComponentProps, ReactNode } from "react";

import { PageShell } from "@/components/layout/page-shell";
import { LotusBloom } from "@/components/shared/lotus-bloom";
import { PageHeader } from "@/components/shared/page-header";
import { LanguageSwitcher } from "@/components/theme/language-switcher";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { cn } from "@/lib/utils";
import { DemoActorSelector } from "./demo-actor-selector";
import { WorkspaceAccountMenu } from "./workspace-account-menu";
import { WorkspaceMobileNavigation } from "./workspace-mobile-navigation";
import { WorkspaceNavigation, type WorkspaceActor, type WorkspaceLinks, type WorkspacePage } from "./workspace-navigation";
import { WorkspaceRailToggle } from "./workspace-rail-toggle";
import "@/features/products/product-atelier.css";
import "./workspace.css";

type WorkspaceShellProps = {
  actor?: WorkspaceActor;
  active: WorkspacePage;
  links: WorkspaceLinks;
  workspaceName?: string;
  accountName?: string;
  accountAction?: ReactNode;
  preview?: boolean;
  children: ReactNode;
};

function WorkspaceSidebarContent({ actor, active, links, workspaceName, preview }: Omit<WorkspaceShellProps, "children">) {
  const t = useTranslations("Navigation");
  return (
    <div className="relative space-y-6">
      <div className="workspace-lockup">
        <div className="workspace-wordmark">
          <LotusBloom size={36} />
          <div className="workspace-rail-name min-w-0">
            <strong lang="en">Ceylon Global AI</strong>
            <small>{t("lotus")}</small>
          </div>
        </div>
        {workspaceName && <p className="workspace-rail-name mt-4 border-s-2 border-accent ps-2.5 text-sm font-semibold wrap-anywhere" dir="auto">
          {workspaceName}
        </p>}
      </div>
      <WorkspaceNavigation actor={actor} active={active} links={links} preview={preview} />
    </div>
  );
}

export function WorkspaceToolbar({ children, accountName, accountHref, accountAction, demoSelector }: {
  children: ReactNode; accountName?: string; accountHref?: string; accountAction?: ReactNode; demoSelector?: ReactNode;
}) {
  const t = useTranslations("Workspace");
  return (
    <header className="workspace-toolbar flex min-h-16 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-3 py-2 sm:px-6 lg:px-8">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">{children}</div>
      <div className="ms-auto flex max-w-full flex-wrap items-center gap-0.5 sm:gap-1">
        {demoSelector}
        <LanguageSwitcher />
        <ThemeSwitcher compact />
        {accountName && <WorkspaceAccountMenu name={accountName} label={t("accountMenu")} accountLabel={t("account")}
          accountHref={accountHref} action={accountAction} />}
      </div>
    </header>
  );
}

export function WorkspaceShell({ children, ...props }: WorkspaceShellProps) {
  const a11y = useTranslations("Accessibility");
  const t = useTranslations("Workspace");
  const a = useTranslations("ActorDashboard");
  const { actor = "artisan", active, links, preview, accountName, accountAction } = props;
  const activeLabel = active === "discover" || active === "saved" || active === "evidence" || active === "sources" || active === "studio"
    ? a(active) : t(active);
  return (
    <div data-workspace-actor={actor} className="application-workspace premium-surface min-h-dvh bg-workspace-canvas lg:grid">
      <a href="#workspace-content" className="sr-only focus:not-sr-only focus:absolute focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2 focus:outline-2 focus:outline-ring">
        {a11y("skip")}
      </a>
      <aside id="workspace-sidebar" className="workspace-rail sticky top-0 hidden h-dvh flex-col overflow-y-auto overscroll-contain border-e px-3 py-5 lg:flex">
        <WorkspaceSidebarContent {...props} />
        {preview && <p className="mt-5 border-t px-3 pt-4 text-xs text-muted-foreground">{t("previewLabel")}</p>}
      </aside>
      <div className="min-w-0">
        <WorkspaceToolbar accountName={accountName} accountHref={links.account} accountAction={accountAction}
          demoSelector={accountName && !preview ? <DemoActorSelector actor={actor} /> : undefined}>
          <WorkspaceRailToggle actor={actor} expand={a("expand")} collapse={a("collapse")} />
          <WorkspaceMobileNavigation actor={actor} title={t("navigation")}>
            <WorkspaceSidebarContent {...props} />
          </WorkspaceMobileNavigation>
          <nav aria-label={a("breadcrumb")} className="flex min-w-0 items-center gap-2 text-sm/relaxed font-semibold wrap-anywhere">
            <span className="hidden font-normal text-muted-foreground sm:inline">{t("workspace")}</span>
            <ChevronRight className="hidden size-3.5 shrink-0 text-muted-foreground sm:block" aria-hidden="true" />
            <span aria-current="page" className="min-w-0 text-primary">{activeLabel}</span>
          </nav>
        </WorkspaceToolbar>
        {preview && <p className="px-4 pt-2 text-xs text-muted-foreground lg:hidden">{t("previewLabel")}</p>}
        <PageShell id="workspace-content" tabIndex={-1} className="py-5 wrap-anywhere sm:py-7 lg:py-8"
          containerClassName="max-w-[92rem] space-y-5 md:space-y-7">
          {children}
        </PageShell>
      </div>
    </div>
  );
}

export function WorkspacePageHeading({ className, titleClassName, ...props }: ComponentProps<typeof PageHeader>) {
  return <PageHeader className={cn("workspace-heading tool-heading md:flex-wrap", className)}
    titleClassName={cn("workspace-title", titleClassName)} {...props} />;
}
