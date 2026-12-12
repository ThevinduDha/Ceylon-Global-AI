import { getTranslations } from "next-intl/server";

import { PageShell } from "@/components/layout/page-shell";
import { Skeleton } from "@/components/ui/skeleton";

export default async function Loading() {
  const t = await getTranslations("Portfolio");
  return <PageShell className="py-5 sm:py-8" containerClassName="max-w-5xl space-y-5">
    <p role="status" className="font-medium text-foreground">{t("loading")}</p>
    <div className="grid gap-4 md:grid-cols-2" aria-hidden="true">
      <div className="space-y-4 rounded-lg border bg-card p-4 sm:p-6">
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
      <div className="space-y-4 rounded-lg border bg-card p-4 sm:p-6">
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="aspect-video w-full" />
      </div>
    </div>
  </PageShell>;
}
