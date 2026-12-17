import { cn } from "@/lib/utils";
import { LotusBloom } from "./lotus-bloom";

export function BrandLogo({ className, editorial = false }: { className?: string; editorial?: boolean }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5 font-semibold tracking-tight", className)}>
      <span className={cn(
        "grid size-9 shrink-0 place-items-center rounded-md bg-[var(--palette-navy)] text-[var(--palette-ivory)] dark:bg-[var(--palette-ivory)] dark:text-[var(--palette-navy)]",
        editorial && "size-10 rounded-lg border border-accent/50",
      )}>
        <LotusBloom compact={!editorial} className={editorial ? "size-[1.875rem]" : "size-[1.6875rem]"} />
      </span>
      {editorial ? (
        <span lang="en">
          <span className="block text-[1.375rem]/none font-normal tracking-tight [font-family:var(--type-display)]">Ceylon</span>
          <span className="mt-1 block text-[0.625rem]/none font-semibold tracking-[0.14em] text-primary uppercase">Global AI</span>
        </span>
      ) : <span lang="en">Ceylon Global AI</span>}
    </span>
  );
}
