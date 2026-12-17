import { useTranslations } from "next-intl";

export function DashboardLoading() {
  const t = useTranslations("Common");
  return <div aria-busy="true" className="space-y-4">
    <p role="status" className="text-sm text-muted-foreground">{t("loading")}</p>
    <div aria-hidden="true" className="h-40 rounded-md border bg-card" />
    <div aria-hidden="true" className="grid gap-4 sm:grid-cols-3">
      {[1, 2, 3].map((panel) => <div key={panel} className="h-24 rounded-md border bg-card" />)}
    </div>
  </div>;
}
