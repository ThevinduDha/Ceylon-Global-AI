"use client";

import { useTranslations } from "next-intl";
import { CircleAlert, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

type ErrorStateProps = {
  title?: string;
  description?: string;
  onRetry?: () => void;
};

export function ErrorState({
  title,
  description,
  onRetry,
}: ErrorStateProps) {
  const t = useTranslations("Common");
  return (
    <div className="flex grow flex-col items-start justify-center gap-3 rounded-lg border border-s-2 border-destructive/30 border-s-destructive bg-destructive-soft p-5 text-destructive">
      <div role="alert" className="flex items-start gap-3">
        <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0 space-y-1 wrap-anywhere">
          <h3 className="font-semibold">{title ?? t("error")}</h3>
          <p className="text-sm/relaxed">{description ?? t("tryAgain")}</p>
        </div>
      </div>
      {onRetry && (
        <Button type="button" variant="outline" onClick={onRetry}>
          <RotateCcw aria-hidden="true" /> {t("retry")}
        </Button>
      )}
    </div>
  );
}
