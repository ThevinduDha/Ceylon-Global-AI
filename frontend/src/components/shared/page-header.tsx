import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  title: string;
  description?: string;
  actions?: ReactNode;
  icon?: ReactNode;
  className?: string;
  titleClassName?: string;
};

export function PageHeader({ title, description, actions, icon, className, titleClassName }: PageHeaderProps) {
  return (
    <header className={cn("flex flex-col gap-5 md:flex-row md:items-end md:justify-between", className)}>
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-3">
          {icon && <span aria-hidden="true" className="gradient-icon">{icon}</span>}
          <h1 className={cn("min-w-0 text-3xl/tight font-semibold tracking-tight text-balance wrap-anywhere md:text-5xl/tight", titleClassName)}>{title}</h1>
        </div>
        {description && <p className="mt-3 max-w-prose text-base/relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex max-w-full flex-wrap items-center gap-2 md:shrink-0">{actions}</div>}
    </header>
  );
}
