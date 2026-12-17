import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";

export function LoadingState({ label }: { label?: string }) {
  const t = useTranslations("Common");
  return (
    <div role="status" className="flex h-full flex-col justify-center gap-4 rounded-lg border bg-card p-5">
      <p className="text-sm font-medium text-foreground wrap-anywhere">{label ?? t("loading")}</p>
      <div aria-hidden="true" className="space-y-2.5">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="mt-4 h-8 w-full" />
      </div>
    </div>
  );
}
