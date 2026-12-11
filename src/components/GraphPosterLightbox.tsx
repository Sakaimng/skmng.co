"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

import { LightboxCloseButton } from "@/components/LightboxCloseButton";
import { LightboxProgressScrub } from "@/components/LightboxProgressScrub";
import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n/messages";
import type { GraphPoster } from "@/lib/graph";
import { playLightboxOutro } from "@/lib/lightboxOutro";

type GraphPosterLightboxProps = {
  posters: GraphPoster[];
  index: number;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
};

const WHEEL_STEP_PX = 48;
const SWIPE_NAV_PX = 40;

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
  const closingRef = useRef(false);
  const wheelAccumRef = useRef(0);
  const wheelLockRef = useRef(false);
  const swipeRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
  } | null>(null);
  /** Skip the backdrop click that follows a successful swipe navigate. */
  const suppressBackdropClickRef = useRef(false);
  /** Stay on the base until the pointer leaves the artwork once after open. */
  const suppressHoverRef = useRef(true);
  const hoveringRef = useRef(false);
  const hoverImgRef = useRef<HTMLImageElement | null>(null);
  const count = posters.length;
  const poster = posters[index];

  const requestClose = useCallback(async () => {
    if (closingRef.current) return;
    closingRef.current = true;
    await playLightboxOutro(panelRef.current, {
      closeButton: closeRef.current,
    });
    onClose();
  }, [onClose]);

  const goPrev = useCallback(() => {
    if (count <= 1) return;
    onChangeIndex((index - 1 + count) % count);
  }, [count, index, onChangeIndex]);

  const goNext = useCallback(() => {
    if (count <= 1) return;
    onChangeIndex((index + 1) % count);
  }, [count, index, onChangeIndex]);

  const releaseSwipe = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const swipe = swipeRef.current;
    if (!swipe || swipe.pointerId !== event.pointerId) return null;
    swipeRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      /* already released */
    }
    return swipe;
  }, []);

  const onSwipeDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (count <= 1 || closingRef.current) return;
      if (event.button !== 0 && event.pointerType === "mouse") return;
      const target = event.target as HTMLElement;
      if (target.closest(".lightbox-close, .lightbox-progress__scrub")) return;
      swipeRef.current = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      };
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
    },
    [count],
  );

  const onSwipeUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const start = releaseSwipe(event);
      if (!start || closingRef.current) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (Math.abs(dx) < SWIPE_NAV_PX && Math.abs(dy) < SWIPE_NAV_PX) return;
      suppressBackdropClickRef.current = true;
      if (Math.abs(dy) >= Math.abs(dx)) {
        if (dy > 0) goNext();
        else goPrev();
      } else if (dx < 0) {
        goNext();
      } else {
        goPrev();
      }
    },
    [goNext, goPrev, releaseSwipe],
  );

  const onSwipeCancel = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      releaseSwipe(event);
    },
    [releaseSwipe],
  );

  const setLightboxHovering = useCallback(
    (on: boolean) => {
      if (hoveringRef.current === on) return;
      hoveringRef.current = on;
      const sheet = sheetRef.current;
      if (!sheet || !poster?.hoverSrc) return;
      if (on) sheet.dataset.hovering = "true";
      else delete sheet.dataset.hovering;
      const hoverImg =
        hoverImgRef.current ??
        sheet.querySelector<HTMLImageElement>(".graph-lightbox__hover");
      if (hoverImg) {
        hoverImgRef.current = hoverImg;
        hoverImg.style.opacity = on ? "1" : "0";
      }
    },
    [poster?.hoverSrc],
  );

  useEffect(() => {
    suppressHoverRef.current = true;
    hoveringRef.current = false;
    hoverImgRef.current = null;
    const sheet = sheetRef.current;
    if (sheet) delete sheet.dataset.hovering;
    const hoverImg = sheet?.querySelector<HTMLElement>(".graph-lightbox__hover");
    if (hoverImg) hoverImg.style.opacity = "0";
  }, [index]);

  useEffect(() => {
    if (!poster?.hoverSrc || typeof window === "undefined") return;
    const img = new window.Image();
    img.decoding = "async";
    img.src = poster.hoverSrc;
    void img.decode().catch(() => {});
    return () => {
      img.src = "";
    };
  }, [poster?.hoverSrc]);

  useEffect(() => {
    if (typeof window === "undefined" || count <= 1) return;
    const warm = [
      posters[(index - 1 + count) % count],
      posters[(index + 1) % count],
    ];
    const loaders: HTMLImageElement[] = [];
    for (const item of warm) {
      if (!item) continue;
      const img = new window.Image();
      img.decoding = "async";
      img.src = item.src;
      loaders.push(img);
      if (item.hoverSrc) {
        const hover = new window.Image();
        hover.decoding = "async";
        hover.src = item.hoverSrc;
        loaders.push(hover);
      }
    }
    return () => {
      loaders.forEach((img) => {
        img.src = "";
      });
    };
  }, [count, index, posters]);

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
        void requestClose();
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
  }, [goNext, goPrev, requestClose]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || count <= 1) return;

    const onWheel = (event: WheelEvent) => {
      if (wheelLockRef.current) return;
      const absX = Math.abs(event.deltaX);
      const absY = Math.abs(event.deltaY);
      if (absX < 0.5 && absY < 0.5) return;

      if (absY > absX * 1.35) {
        wheelAccumRef.current += event.deltaY;
        if (wheelAccumRef.current > WHEEL_STEP_PX * 2.5) {
          wheelAccumRef.current = 0;
          wheelLockRef.current = true;
          void requestClose();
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
  }, [count, goNext, goPrev, requestClose]);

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
      onPointerDown={onSwipeDown}
      onPointerUp={onSwipeUp}
      onPointerCancel={onSwipeCancel}
      style={{ touchAction: "none" }}
    >
      <div
        className="graph-lightbox__backdrop"
        aria-hidden="true"
        onClick={() => {
          if (suppressBackdropClickRef.current) {
            suppressBackdropClickRef.current = false;
            return;
          }
          void requestClose();
        }}
      />

      <p id={titleId} className="graph-lightbox__title">
        <span className="graph-lightbox__name">{poster.title}</span>
      </p>

      <LightboxCloseButton
        ref={closeRef}
        onClick={() => {
          void requestClose();
        }}
      />

      <figure className="graph-lightbox__figure">
        <div
          ref={sheetRef}
          className="graph-lightbox__sheet"
          data-has-hover={poster.hoverSrc ? "true" : undefined}
          onPointerEnter={() => {
            if (suppressHoverRef.current || !poster.hoverSrc) return;
            setLightboxHovering(true);
          }}
          onPointerLeave={() => {
            suppressHoverRef.current = false;
            setLightboxHovering(false);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={`${poster.id}-base`}
            className="graph-lightbox__base"
            src={poster.src}
            alt={poster.alt}
            width={poster.width}
            height={poster.height}
            draggable={false}
            decoding="async"
            fetchPriority="high"
            sizes="(max-width: 767px) 88vw, min(72vh * 0.72, 880px)"
          />
          {poster.hoverSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${poster.id}-hover`}
              className="graph-lightbox__hover"
              src={poster.hoverSrc}
              alt=""
              width={poster.width}
              height={poster.height}
              draggable={false}
              decoding="async"
              fetchPriority="low"
              sizes="(max-width: 767px) 88vw, min(72vh * 0.72, 880px)"
              style={{ opacity: 0, transition: "opacity 70ms ease-out" }}
              aria-hidden
            />
          ) : null}
          <span className="graph-lightbox__grain" aria-hidden="true" />
        </div>
      </figure>

      <LightboxProgressScrub
        className="graph-lightbox__progress"
        count={count}
        index={index}
        onChangeIndex={onChangeIndex}
        ariaLabel={messages.a11y.graphIndex}
        ariaValueText={(current, total) =>
          formatMessage(messages.a11y.archiveValue, { current, total })
        }
      />
    </div>
  );
}
