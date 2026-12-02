"use client";

import { CircleAlert, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

type ErrorStateProps = {
  title?: string;
  description?: string;
  onRetry?: () => void;
};

export function ErrorState({
  title = "Something went wrong",
  description = "Please try again in a moment.",
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="flex grow flex-col items-start justify-center gap-3 rounded-lg border border-destructive/30 bg-destructive-soft p-5 text-destructive">
      <div role="alert" className="flex items-start gap-3">
        <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <div className="space-y-1">
          <h3 className="font-semibold">{title}</h3>
          <p className="text-sm/relaxed">{description}</p>
        </div>
      </div>
      {onRetry && (
        <Button type="button" variant="outline" onClick={onRetry}>
          <RotateCcw aria-hidden="true" /> Retry
        </Button>
      )}
    </div>
  );
}
