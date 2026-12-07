import { ArrowLeft, ArrowRight, Package, ScanLine } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { buttonVariants } from "@/components/ui/button";
import { WorkspacePageHeading, WorkspaceShell } from "@/features/workspace/workspace-shell";
import { cn } from "@/lib/utils";

const links = {
  overview: "/design-system/workspace",
  account: "/design-system/workspace?view=account",
};

export async function generateMetadata() {
  if (process.env.NODE_ENV !== "development") notFound();
  const t = await getTranslations("Workspace");
  return { title: t("previewLink"), robots: { index: false, follow: false } };
}

export default async function WorkspacePreview({ searchParams }: PageProps<"/design-system/workspace">) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { view } = await searchParams;
  const active = view === "account" ? "account" : "overview";
  const t = await getTranslations("Workspace");
  const workspaceName = t("sampleBusiness");
  const accountName = t("sampleAccount");

  return (
    <WorkspaceShell active={active} links={links} workspaceName={workspaceName} accountName={accountName} preview>
      <WorkspacePageHeading
        title={t(active)}
        description={t(active === "overview" ? "previewDescription" : "sampleProfile")}
        actions={<Link href="/design-system" prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "max-w-full whitespace-normal")}>
          <ArrowLeft aria-hidden="true" /> <span className="wrap-anywhere">{t("backToShowcase")}</span>
        </Link>}
      />
      {active === "account" ? (
        <section className="max-w-2xl space-y-4 rounded-lg border bg-card p-5 sm:p-6">
          <h2 className="text-lg font-semibold">{t("sampleProfile")}</h2>
          <dl>
            <dt className="text-sm text-muted-foreground">{t("displayName")}</dt>
            <dd className="mt-1 text-base font-medium wrap-anywhere">{accountName}</dd>
          </dl>
        </section>
      ) : (
        <>
          <section aria-labelledby="sample-workspace-heading" className="grid min-w-0 rounded-lg border bg-card md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <div className="rounded-t-lg border-t-2 border-accent bg-brand-band p-5 text-brand-band-foreground sm:p-7 md:rounded-s-lg md:rounded-e-none">
              <ScanLine aria-hidden="true" className="mb-5 size-6 text-accent" />
              <h2 id="sample-workspace-heading" className="text-2xl/tight font-semibold wrap-anywhere">{workspaceName}</h2>
              <p className="mt-2 text-sm/relaxed">{t("sampleBusinessDescription")}</p>
            </div>
            <div className="flex min-w-0 flex-col justify-center gap-4 p-5 sm:p-7">
              <dl>
                <dt className="text-sm text-muted-foreground">{t("displayName")}</dt>
                <dd className="mt-1 text-base font-semibold wrap-anywhere">{accountName}</dd>
              </dl>
              <Link href={links.account} prefetch={false} className="inline-flex min-h-11 max-w-full items-center gap-2 self-start text-sm font-medium text-primary underline-offset-4 hover:underline">
                <span className="wrap-anywhere">{t("viewSampleAccount")}</span>
                <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
              </Link>
            </div>
          </section>
          <section aria-labelledby="workspace-states-heading" className="space-y-4">
            <h2 id="workspace-states-heading" className="text-lg font-semibold">{t("contentStates")}</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <EmptyState title={t("emptyTitle")} description={t("emptyDescription")} icon={<Package />} />
              <LoadingState label={t("loading")} />
              <ErrorState title={t("errorTitle")} description={t("errorDescription")} />
            </div>
          </section>
        </>
      )}
    </WorkspaceShell>
  );
}
