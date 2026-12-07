"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

import { useLocale } from "@/components/LocaleProvider";
import type { GraphPoster } from "@/lib/graph";

type GraphPosterLightboxProps = {
  posters: GraphPoster[];
  index: number;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
};

const SWIPE_AXIS_LOCK_PX = 10;
const SWIPE_NAV_PX = 56;
const SWIPE_CLOSE_PX = 88;
const WHEEL_STEP_PX = 48;

function padIndex(n: number) {
  return String(n).padStart(2, "0");
}

export function GraphPosterLightbox({
  posters,
  index,
  onClose,
  onChangeIndex,
}: GraphPosterLightboxProps) {
  const { messages } = useLocale();
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const swipeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    axis: "x" | "y" | null;
    fromBackdrop: boolean;
  } | null>(null);
  const wheelAccumRef = useRef(0);
  const wheelLockRef = useRef(false);
  const count = posters.length;
  const poster = posters[index];

  const goPrev = useCallback(() => {
    if (count <= 1) return;
    onChangeIndex((index - 1 + count) % count);
  }, [count, index, onChangeIndex]);

  const goNext = useCallback(() => {
    if (count <= 1) return;
    onChangeIndex((index + 1) % count);
  }, [count, index, onChangeIndex]);

  const resetSheetTransform = useCallback(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    sheet.style.transition = "";
    sheet.style.transform = "";
    sheet.style.opacity = "";
  }, []);

  const settleSheet = useCallback(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    sheet.style.transition = "transform 0.28s var(--ease-standard), opacity 0.28s var(--ease-standard)";
    sheet.style.transform = "translate3d(0, 0, 0)";
    sheet.style.opacity = "1";
  }, []);

  useEffect(() => {
    resetSheetTransform();
  }, [index, resetSheetTransform]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.dataset.graphLightboxOpen = "1";
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = prevOverflow;
      delete document.documentElement.dataset.graphLightboxOpen;
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev, onClose]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || count <= 1) return;

    const onWheel = (event: WheelEvent) => {
      if (wheelLockRef.current) return;
      const absX = Math.abs(event.deltaX);
      const absY = Math.abs(event.deltaY);
      if (absX < 0.5 && absY < 0.5) return;

      // Prefer horizontal; mostly-vertical closes only when clearly intentional.
      if (absY > absX * 1.35) {
        wheelAccumRef.current += event.deltaY;
        if (wheelAccumRef.current > WHEEL_STEP_PX * 2.5) {
          wheelAccumRef.current = 0;
          wheelLockRef.current = true;
          onClose();
          window.setTimeout(() => {
            wheelLockRef.current = false;
          }, 420);
        }
        return;
      }

      event.preventDefault();
      wheelAccumRef.current += absX >= absY ? event.deltaX : event.deltaY;
      if (Math.abs(wheelAccumRef.current) < WHEEL_STEP_PX) return;

      const dir = wheelAccumRef.current > 0 ? 1 : -1;
      wheelAccumRef.current = 0;
      wheelLockRef.current = true;
      if (dir > 0) goNext();
      else goPrev();
      window.setTimeout(() => {
        wheelLockRef.current = false;
      }, 320);
    };

    panel.addEventListener("wheel", onWheel, { passive: false });
    return () => panel.removeEventListener("wheel", onWheel);
  }, [count, goNext, goPrev, onClose]);

  const beginSwipe = (
    event: ReactPointerEvent<HTMLElement>,
    fromBackdrop: boolean,
  ) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    swipeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      axis: null,
      fromBackdrop,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    const sheet = sheetRef.current;
    if (sheet) sheet.style.transition = "none";
  };

  const moveSwipe = (event: ReactPointerEvent<HTMLElement>) => {
    const swipe = swipeRef.current;
    if (!swipe || swipe.pointerId !== event.pointerId) return;

    const dx = event.clientX - swipe.startX;
    const dy = event.clientY - swipe.startY;
    swipe.lastX = event.clientX;
    swipe.lastY = event.clientY;

    if (!swipe.axis) {
      if (Math.hypot(dx, dy) < SWIPE_AXIS_LOCK_PX) return;
      swipe.axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
    }

    const sheet = sheetRef.current;
    if (!sheet) return;

    if (swipe.axis === "x" && count > 1) {
      const drag = Math.max(-140, Math.min(140, dx));
      const fade = 1 - Math.min(0.22, Math.abs(drag) / 700);
      sheet.style.transform = `translate3d(${drag}px, 0, 0)`;
      sheet.style.opacity = String(fade);
      return;
    }

    if (swipe.axis === "y" && dy > 0) {
      const drag = Math.max(0, Math.min(160, dy));
      const fade = 1 - Math.min(0.35, drag / 420);
      sheet.style.transform = `translate3d(0, ${drag}px, 0)`;
      sheet.style.opacity = String(fade);
    }
  };

  const endSwipe = (event: ReactPointerEvent<HTMLElement>) => {
    const swipe = swipeRef.current;
    if (!swipe || swipe.pointerId !== event.pointerId) return;
    swipeRef.current = null;

    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // already released
    }

    const dx = swipe.lastX - swipe.startX;
    const dy = swipe.lastY - swipe.startY;
    const dist = Math.hypot(dx, dy);

    if (dist < 10) {
      settleSheet();
      if (swipe.fromBackdrop) onClose();
      return;
    }

    if (swipe.axis === "x" && count > 1 && Math.abs(dx) >= SWIPE_NAV_PX) {
      if (dx < 0) goNext();
      else goPrev();
      // Next poster remounts via key — clear leftover transform.
      resetSheetTransform();
      return;
    }

    if (swipe.axis === "y" && dy >= SWIPE_CLOSE_PX) {
      onClose();
      return;
    }

    settleSheet();
  };

  const onDialogKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Tab") {
      const focusables = panelRef.current?.querySelectorAll<HTMLElement>(
        'button, [href], [tabindex]:not([tabindex="-1"])',
      );
      if (!focusables?.length) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  if (!poster) return null;

  return (
    <div
      ref={panelRef}
      className="graph-lightbox"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={onDialogKeyDown}
    >
      <div
        className="graph-lightbox__backdrop"
        aria-hidden="true"
        onPointerDown={(event) => beginSwipe(event, true)}
        onPointerMove={moveSwipe}
        onPointerUp={endSwipe}
        onPointerCancel={endSwipe}
      />

      <p id={titleId} className="graph-lightbox__title">
        <span className="graph-lightbox__index">
          {padIndex(index + 1)} / {padIndex(count)}
        </span>
        <span className="graph-lightbox__name">{poster.title}</span>
      </p>

      <button
        ref={closeRef}
        type="button"
        className="graph-lightbox__close"
        onClick={onClose}
      >
        {messages.mobileNav.close}
      </button>

      <figure
        className="graph-lightbox__figure"
        onPointerDown={(event) => beginSwipe(event, false)}
        onPointerMove={moveSwipe}
        onPointerUp={endSwipe}
        onPointerCancel={endSwipe}
      >
        <div ref={sheetRef} className="graph-lightbox__sheet">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={poster.id}
            src={poster.src}
            alt={poster.alt}
            width={poster.width}
            height={poster.height}
            draggable={false}
            decoding="async"
            fetchPriority="high"
            sizes="(max-width: 767px) 88vw, min(72vh * 0.72, 880px)"
          />
          <span className="graph-lightbox__grain" aria-hidden="true" />
        </div>
      </figure>

      {count > 1 ? (
        <div className="graph-lightbox__nav-row">
          <button
            type="button"
            className="graph-lightbox__nav"
            onClick={goPrev}
            aria-label={messages.a11y.graphLightboxPrev}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 4L7 12l8 8" />
            </svg>
          </button>
          <button
            type="button"
            className="graph-lightbox__nav"
            onClick={goNext}
            aria-label={messages.a11y.graphLightboxNext}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 4l8 8-8 8" />
            </svg>
          </button>
        </div>
      ) : null}
    </div>
  );
}
