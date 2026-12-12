export function LotusBloom({ compact = false, className, size }: { compact?: boolean; className?: string; size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" focusable="false" className={className} data-brand-mark="lotus-bloom">
      <g fill="currentColor">
        <path d="M24 4c-6 7-8 12-8 17 0 5 3 9 8 13 5-4 8-8 8-13 0-5-2-10-8-17Z" />
        {!compact && <path d="M5 14c2 13 7 20 15 23-4-5-7-10-7-16v-3l-8-4Zm38 0-8 4v3c0 6-3 11-7 16 8-3 13-10 15-23Z" />}
        <path d="M3 26c2 9 9 15 21 17 12-2 19-8 21-17-6 7-13 11-21 13-8-2-15-6-21-13Z" />
      </g>
    </svg>
  );
}
