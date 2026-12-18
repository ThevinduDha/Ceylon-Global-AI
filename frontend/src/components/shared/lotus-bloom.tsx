import { lotusMarkPaths } from "./lotus-mark";

export function LotusBloom({ compact = false, className, size }: { compact?: boolean; className?: string; size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" focusable="false" className={className} data-brand-mark="lotus-bloom">
      <g fill="currentColor">
        <path d={lotusMarkPaths[0]} />
        {!compact && <path d={lotusMarkPaths[1]} />}
        <path d={lotusMarkPaths[2]} />
      </g>
    </svg>
  );
}
