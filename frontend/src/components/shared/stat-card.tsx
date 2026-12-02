import type { ReactNode } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

type StatCardProps = {
  label: string;
  value: string | number;
  icon?: ReactNode;
  description?: string;
};

export function StatCard({ label, value, icon, description }: StatCardProps) {
  return (
    <Card className="gap-3 shadow-panel">
      <CardHeader>
        <div className="flex min-w-0 items-center justify-between gap-3">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          {icon && (
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-md bg-secondary text-primary [&_svg]:size-4">
              {icon}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-1">
        <p className="min-w-0 text-3xl/tight font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere]">{value}</p>
        {description && <p className="text-sm/relaxed text-muted-foreground">{description}</p>}
      </CardContent>
    </Card>
  );
}
