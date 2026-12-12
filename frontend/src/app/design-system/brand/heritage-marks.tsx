type Mark = "moonstone" | "lotus" | "weave";

export const marks = ["moonstone", "lotus", "weave"] as const;

export function HeritageMark({ mark, className }: { mark: Mark; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" className={className}>
      {mark === "moonstone" && (
        <g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 33a20 20 0 0 1 40 0H4Z M10 33a14 14 0 0 1 28 0 M17 33a7 7 0 0 1 14 0 M10 39h28" />
          <path d="M24 13v6 M10 19l4 4 M38 19l-4 4" />
        </g>
      )}
      {mark === "lotus" && (
        <g fill="currentColor">
          <path d="M24 4c-6 7-8 12-8 17 0 5 3 9 8 13 5-4 8-8 8-13 0-5-2-10-8-17Z" />
          <path d="M5 14c2 13 7 20 15 23-4-5-7-10-7-16v-3l-8-4Zm38 0-8 4v3c0 6-3 11-7 16 8-3 13-10 15-23Z" />
          <path d="M3 26c2 9 9 15 21 17 12-2 19-8 21-17-6 7-13 11-21 13-8-2-15-6-21-13Z" />
        </g>
      )}
      {mark === "weave" && (
        <g fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="square" strokeLinejoin="miter">
          <path d="M7 23 23 7l8 8-6 6 M25 7l16 16-8 8-6-6 M41 25 25 41l-8-8 6-6 M23 41 7 25l8-8 6 6" />
        </g>
      )}
    </svg>
  );
}
