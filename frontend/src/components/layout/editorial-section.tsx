import type { ComponentProps, ReactNode } from "react";

import { SectionHeading } from "@/components/shared/section-heading";
import { cn } from "@/lib/utils";

export function EditorialSection({
  id,
  eyebrow,
  title,
  description,
  children,
  className,
}: {
  id: string;
  eyebrow?: string;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  const headingId = `${id}-heading`;
  return (
    <section id={id} aria-labelledby={headingId} className={cn("scroll-mt-6 space-y-8 border-t pt-8 md:space-y-10 md:pt-12", className)}>
      <div className="max-w-3xl space-y-2">
        {eyebrow && <p className="text-sm font-semibold text-primary">{eyebrow}</p>}
        <SectionHeading id={headingId} title={title} description={description} />
      </div>
      {children}
    </section>
  );
}

export function EditorialSplit({
  media,
  children,
  mediaSide = "end",
}: {
  media: ReactNode;
  children: ReactNode;
  mediaSide?: "start" | "end";
}) {
  return (
    <div className={cn(
      "grid items-center gap-6 md:gap-10 xl:gap-16",
      mediaSide === "start"
        ? "md:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]"
        : "md:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)]",
    )}>
      <div className={cn("min-w-0 max-w-prose space-y-4", mediaSide === "start" && "md:col-start-2 md:row-start-1")}>
        {children}
      </div>
      <div className={cn("min-w-0", mediaSide === "start" && "md:col-start-1 md:row-start-1")}>{media}</div>
    </div>
  );
}

export function CapabilityGrid({ className, ...props }: ComponentProps<"ul">) {
  return <ul className={cn("grid gap-px border-y bg-border sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr]", className)} {...props} />;
}
