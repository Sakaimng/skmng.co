import { forwardRef, type CSSProperties } from "react";

const DEFAULT_TICKS = 48;

/**
 * Ruler-style progress: a row of fine ticks with one taller, solid playhead
 * that snaps to the tick for `value` (0–1). Replaces the plain 2px bars.
 *
 * Ref targets the root `.tick-progress` node so callers can drive `--tp`
 * imperatively during high-frequency interaction without React re-renders.
 */
export const TickProgress = forwardRef<
  HTMLSpanElement,
  {
    value: number;
    ticks?: number;
    className?: string;
  }
>(function TickProgress({ value, ticks = DEFAULT_TICKS, className = "" }, ref) {
  const last = Math.max(1, ticks - 1);
  const clamped = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  const snapped = Math.round(clamped * last) / last;

  return (
    <span
      ref={ref}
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
});
