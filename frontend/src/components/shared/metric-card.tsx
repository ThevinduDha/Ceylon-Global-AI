import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function MetricCard({ label, value, icon, tone, compact = false, className }: {
  label: ReactNode; value: ReactNode; icon: ReactNode; tone?: "emerald" | "violet" | "cyan";
  compact?: boolean; className?: string;
}) {
  return <div className={cn("workspace-panel dashboard-summary-card", className)}>
    <dt><span className="gradient-icon" data-tone={tone} aria-hidden="true">{icon}</span>{label}</dt>
    <dd className={compact ? "text-sm/relaxed font-medium wrap-anywhere" : "dashboard-summary-value wrap-anywhere"}>{value}</dd>
  </div>;
}
