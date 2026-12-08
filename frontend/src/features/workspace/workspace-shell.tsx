import { useTranslations } from "next-intl";
import type { ComponentProps, ReactNode } from "react";

import { PageShell } from "@/components/layout/page-shell";
import { BrandLogo } from "@/components/shared/brand-logo";
import { PageHeader } from "@/components/shared/page-header";
import { LanguageSwitcher } from "@/components/theme/language-switcher";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { cn } from "@/lib/utils";
import { WorkspaceAccountMenu } from "./workspace-account-menu";
import { WorkspaceMobileNavigation } from "./workspace-mobile-navigation";
import { WorkspaceNavigation, type WorkspaceLinks, type WorkspacePage } from "./workspace-navigation";

type WorkspaceShellProps = {
  active: WorkspacePage;
  links: WorkspaceLinks;
  workspaceName?: string;
  accountName?: string;
  accountAction?: ReactNode;
  preview?: boolean;
  children: ReactNode;
};

function WorkspaceSidebarContent({ active, links, workspaceName }: Pick<WorkspaceShellProps, "active" | "links" | "workspaceName">) {
  const t = useTranslations("Workspace");
  const atelier = active === "products" || active === "portfolio";
  return (
    <div className={atelier ? "space-y-6" : "space-y-5"}>
      <div className={atelier ? "border-b px-2.5 pb-5" : "border-b px-2.5 pb-4"}>
        <BrandLogo editorial={atelier} />
        {!atelier && <p className="mt-4 border-s-2 border-accent ps-2.5 text-sm font-semibold wrap-anywhere">
          {workspaceName ?? t("workspace")}
        </p>}
      </div>
      <WorkspaceNavigation active={active} links={links} />
    </div>
  );
}

function WorkspaceHeader({ active, links, workspaceName, accountName, accountAction, preview }: Omit<WorkspaceShellProps, "children">) {
  const t = useTranslations("Workspace");
  const atelier = active === "products" || active === "portfolio";
  return (
    <header className={cn("flex min-h-16 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b bg-card px-3 py-2 sm:px-6 lg:px-8",
      atelier && "min-h-14 bg-background py-1.5 xl:px-10")}>
      <div className={cn("flex min-w-0 flex-1 items-center gap-2", atelier && "min-w-[min(100%,9rem)]")}>
        <WorkspaceMobileNavigation title={t("navigation")} atelier={atelier}>
          <WorkspaceSidebarContent active={active} links={links} workspaceName={workspaceName} />
        </WorkspaceMobileNavigation>
        <p className={cn("min-w-0 text-sm font-semibold wrap-anywhere", atelier && "font-medium")}>
          <span className="hidden font-normal text-muted-foreground sm:inline">{t("workspace")} <span aria-hidden="true">/</span>{" "}</span>
          {t(active)}
        </p>
      </div>
      <div className="ms-auto flex max-w-full flex-wrap items-center gap-0.5 sm:gap-1">
        <LanguageSwitcher />
        <ThemeSwitcher compact />
        {accountName && (
          <WorkspaceAccountMenu name={accountName} label={t("accountMenu")} accountLabel={t("account")} accountHref={links.account} action={accountAction} />
        )}
      </div>
      {preview && <p className="w-full px-2 text-xs font-medium text-muted-foreground lg:hidden">{t("previewLabel")}</p>}
    </header>
  );
}

export function WorkspaceShell({ children, ...props }: WorkspaceShellProps) {
  const a11y = useTranslations("Accessibility");
  const t = useTranslations("Workspace");
  const atelier = props.active === "products" || props.active === "portfolio";
  return (
    <div className={cn("min-h-dvh bg-background lg:grid lg:grid-cols-[clamp(15rem,21vw,18rem)_minmax(0,1fr)]",
      atelier && "product-atelier lg:grid-cols-[14.5rem_minmax(0,1fr)]")}>
      <a href="#workspace-content" className="sr-only focus:not-sr-only focus:absolute focus:start-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2 focus:outline-2 focus:outline-ring">
        {a11y("skip")}
      </a>
      <aside id="workspace-sidebar" className={cn("sticky top-0 hidden max-h-dvh flex-col overflow-y-auto overscroll-contain border-e bg-card px-3 py-5 lg:flex",
        atelier && "atelier-chrome py-6")}>
        <WorkspaceSidebarContent active={props.active} links={props.links} workspaceName={props.workspaceName} />
        {props.preview && <p className="mt-5 border-t px-2.5 pt-4 text-xs font-medium text-muted-foreground">{t("previewLabel")}</p>}
      </aside>
      <div className="min-w-0">
        <WorkspaceHeader {...props} />
        <PageShell id="workspace-content" tabIndex={-1} className={cn("py-6 wrap-anywhere sm:py-9 lg:py-10", atelier && "sm:py-8 lg:py-9")}
          containerClassName={atelier ? "max-w-[95rem] space-y-6 md:space-y-8" : "space-y-7 md:space-y-9"}>
          {children}
        </PageShell>
      </div>
    </div>
  );
}

export function WorkspacePageHeading({ className, ...props }: ComponentProps<typeof PageHeader>) {
  return <PageHeader className={cn("md:flex-wrap", className)} titleClassName="text-2xl/tight wrap-anywhere md:text-3xl/tight" {...props} />;
}
