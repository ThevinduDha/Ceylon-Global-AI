import { LotusBloom } from "@/components/shared/lotus-bloom";

type Mark = "moonstone" | "lotus" | "weave";

export const marks = ["moonstone", "lotus", "weave"] as const;

export function HeritageMark({ mark, compact = false, className }: { mark: Mark; compact?: boolean; className?: string }) {
  if (mark === "lotus") return <LotusBloom compact={compact} className={className} />;

  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" className={className}>
      {mark === "moonstone" && (
        <g fill="none" stroke="currentColor" strokeWidth={compact ? 3.6 : 2.6} strokeLinecap="round" strokeLinejoin="round">
          <path d={compact
            ? "M4 34a20 20 0 0 1 40 0H4Z M13 34a11 11 0 0 1 22 0"
            : "M4 33a20 20 0 0 1 40 0H4Z M10 33a14 14 0 0 1 28 0 M17 33a7 7 0 0 1 14 0 M10 39h28"} />
          {!compact && <path d="M24 13v6 M10 19l4 4 M38 19l-4 4" />}
        </g>
      )}
      {mark === "weave" && (
        <g fill="none" stroke="currentColor" strokeWidth={compact ? 4.5 : 3.5} strokeLinecap="square" strokeLinejoin="miter">
          <path d="M7 23 23 7l8 8-6 6 M25 7l16 16-8 8-6-6 M41 25 25 41l-8-8 6-6 M23 41 7 25l8-8 6 6" />
        </g>
      )}
    </svg>
  );
}
