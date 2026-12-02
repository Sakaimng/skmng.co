import type { CSSProperties } from "react";

const DEFAULT_TICKS = 48;

/**
 * Ruler-style progress: a row of fine ticks with one taller, solid playhead
 * that snaps to the tick for `value` (0–1). Replaces the plain 2px bars.
 */
export function TickProgress({
  value,
  ticks = DEFAULT_TICKS,
  className = "",
}: {
  value: number;
  ticks?: number;
  className?: string;
}) {
  const last = Math.max(1, ticks - 1);
  const clamped = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  const snapped = Math.round(clamped * last) / last;

  return (
    <span
      className={`tick-progress ${className}`.trim()}
      style={{ "--tp": snapped } as CSSProperties}
      aria-hidden
    >
      <span className="tick-progress__ticks">
        {Array.from({ length: ticks }, (_, index) => (
          <i key={index} />
        ))}
      </span>
      <span className="tick-progress__head" />
    </span>
  );
}
