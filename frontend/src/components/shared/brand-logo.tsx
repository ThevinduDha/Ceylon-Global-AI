import { Globe } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandLogo({ className, editorial = false }: { className?: string; editorial?: boolean }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5 font-semibold tracking-tight", className)}>
      <span className={cn(
        "grid size-9 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground",
        editorial && "size-10 rounded-lg border border-accent/50 bg-brand-band text-brand-band-foreground",
      )}>
        <Globe aria-hidden="true" className="size-5" />
      </span>
      {editorial ? (
        <span lang="en">
          <span className="block text-[1.375rem]/none font-normal tracking-tight [font-family:var(--type-display)]">Ceylon</span>
          <span className="mt-1 block text-[0.625rem]/none font-semibold tracking-[0.14em] text-primary uppercase">Global AI</span>
        </span>
      ) : <span>Ceylon Global AI</span>}
    </span>
  );
}
