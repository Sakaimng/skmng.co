"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

import { TickProgress } from "@/components/TickProgress";
import { hapticTick } from "@/lib/haptics";

const SCRUB_COMMIT_MS = 140;

type LightboxProgressScrubProps = {
  count: number;
  index: number;
  onChangeIndex: (index: number) => void;
  ariaLabel: string;
  ariaValueText: (current: number, total: number) => string;
  className?: string;
};

/**
 * Ruler scrubber used by archive / project / graph lightboxes in place of arrows.
 */
export function LightboxProgressScrub({
  count,
  index,
  onChangeIndex,
  ariaLabel,
  ariaValueText,
  className = "",
}: LightboxProgressScrubProps) {
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const scrubRef = useRef<HTMLDivElement>(null);
  const scrubPointerRef = useRef<number | null>(null);
  const shownIndexRef = useRef(index);
  const scrubTimerRef = useRef<number | null>(null);
  const scrubLastCommitRef = useRef(0);
  const scrubTargetRef = useRef<number | null>(null);

  useEffect(() => {
    shownIndexRef.current = index;
  }, [index]);

  useEffect(
    () => () => {
      if (scrubTimerRef.current != null) window.clearTimeout(scrubTimerRef.current);
    },
    [],
  );

  const commitScrub = useCallback(
    (next: number) => {
      if (scrubTimerRef.current != null) {
        window.clearTimeout(scrubTimerRef.current);
        scrubTimerRef.current = null;
      }
      scrubLastCommitRef.current = performance.now();
      if (next === shownIndexRef.current) return;
      shownIndexRef.current = next;
      onChangeIndex(next);
    },
    [onChangeIndex],
  );

  const indexFromPointer = useCallback(
    (clientX: number) => {
      const el = scrubRef.current;
      if (!el || count < 2) return shownIndexRef.current;
      const rect = el.getBoundingClientRect();
      const ratio = (clientX - rect.left - 1) / Math.max(1, rect.width - 2);
      return Math.round(Math.min(1, Math.max(0, ratio)) * (count - 1));
    },
    [count],
  );

  const moveScrub = useCallback(
    (clientX: number) => {
      const next = indexFromPointer(clientX);
      if (next !== (scrubTargetRef.current ?? shownIndexRef.current)) {
        hapticTick();
      }
      scrubTargetRef.current = next;
      setScrubIndex(next);
      const wait =
        SCRUB_COMMIT_MS - (performance.now() - scrubLastCommitRef.current);
      if (wait <= 0) {
        commitScrub(next);
      } else if (scrubTimerRef.current == null) {
        scrubTimerRef.current = window.setTimeout(() => {
          scrubTimerRef.current = null;
          if (scrubTargetRef.current != null) {
            commitScrub(scrubTargetRef.current);
          }
        }, wait);
      }
    },
    [commitScrub, indexFromPointer],
  );

  const endScrub = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
      if (scrubPointerRef.current !== event.pointerId) return;
      event.stopPropagation();
      scrubPointerRef.current = null;
      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        /* ignore */
      }
      if (commit && scrubTargetRef.current != null) {
        commitScrub(scrubTargetRef.current);
      } else if (scrubTimerRef.current != null) {
        window.clearTimeout(scrubTimerRef.current);
        scrubTimerRef.current = null;
      }
      scrubTargetRef.current = null;
      setScrubIndex(null);
    },
    [commitScrub],
  );

  const handleScrubDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (count < 2 || event.button > 0) return;
      event.stopPropagation();
      scrubPointerRef.current = event.pointerId;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
      moveScrub(event.clientX);
    },
    [count, moveScrub],
  );

  const handleScrubMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (scrubPointerRef.current !== event.pointerId) return;
      event.stopPropagation();
      moveScrub(event.clientX);
    },
    [moveScrub],
  );

  const handleScrubKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.key === "Home") {
        event.preventDefault();
        commitScrub(0);
      } else if (event.key === "End") {
        event.preventDefault();
        commitScrub(count - 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        commitScrub((shownIndexRef.current - 1 + count) % count);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        commitScrub((shownIndexRef.current + 1) % count);
      }
    },
    [commitScrub, count],
  );

  const progressIndex = scrubIndex ?? index;
  const progress =
    count <= 1 ? 0 : Math.min(1, Math.max(0, progressIndex / (count - 1)));

  if (count <= 1) {
    return (
      <div className={`lightbox-progress${className ? ` ${className}` : ""}`}>
        <TickProgress className="lightbox-progress__bar" value={progress} />
      </div>
    );
  }

  return (
    <div className={`lightbox-progress${className ? ` ${className}` : ""}`}>
      <div
        ref={scrubRef}
        className="lightbox-progress__scrub"
        data-scrubbing={scrubIndex != null ? "1" : undefined}
        role="slider"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-orientation="horizontal"
        aria-valuemin={1}
        aria-valuemax={count}
        aria-valuenow={progressIndex + 1}
        aria-valuetext={ariaValueText(progressIndex + 1, count)}
        onPointerDown={handleScrubDown}
        onPointerMove={handleScrubMove}
        onPointerUp={(event) => endScrub(event, true)}
        onPointerCancel={(event) => endScrub(event, false)}
        onLostPointerCapture={(event) => endScrub(event, true)}
        onKeyDown={handleScrubKeyDown}
      >
        <TickProgress className="lightbox-progress__bar" value={progress} />
      </div>
    </div>
  );
}
