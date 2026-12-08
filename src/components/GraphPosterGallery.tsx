"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

import { GraphPosterLightbox } from "@/components/GraphPosterLightbox";
import { TickProgress } from "@/components/TickProgress";
import { useLocale } from "@/components/LocaleProvider";
import type { GraphPoster } from "@/lib/graph";

type GraphPosterGalleryProps = {
  posters: GraphPoster[];
};

type LayoutMetrics = {
  viewW: number;
  viewH: number;
  slot: number;
  total: number;
  maxPosterW: number;
  posterH: number;
  sizes: { w: number; h: number }[];
};

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function wrap(value: number, span: number) {
  if (span <= 0) return 0;
  return ((value % span) + span) % span;
}

function nearestEquivalent(x: number, span: number) {
  if (span <= 0) return x;
  let v = x;
  const half = span / 2;
  while (v > half) v -= span;
  while (v < -half) v += span;
  return v;
}

function measureLayout(
  posters: GraphPoster[],
  viewW: number,
  viewH: number,
): LayoutMetrics {
  const mobile = viewW < 768;
  const short = viewH < 700;
  // Mobile: keep posters inside the stage so they never crowd the dock.
  const maxH = viewH * (mobile ? (short ? 0.52 : 0.58) : short ? 0.68 : 0.74);
  const maxW = viewW * (mobile ? 0.72 : viewW < 1100 ? 0.4 : 0.42);
  const gap = Math.max(
    viewW * (mobile ? 0.065 : 0.055),
    mobile ? 24 : 48,
  );

  const sizes = posters.map((poster) => {
    const scale = Math.min(maxW / poster.width, maxH / poster.height);
    // Derive H from W so sheet aspect matches the file — independent
    // rounding of both axes left cream letterbox lines at the edges.
    const w = Math.max(1, Math.round(poster.width * scale));
    const h = Math.max(1, Math.round(w * (poster.height / poster.width)));
    return { w, h };
  });

  const maxPosterW = sizes.reduce((m, s) => Math.max(m, s.w), 0);
  const posterH = sizes.reduce((m, s) => Math.max(m, s.h), 0);
  const slot = maxPosterW + gap;
  return {
    viewW,
    viewH,
    slot,
    total: slot * posters.length,
    maxPosterW,
    posterH,
    sizes,
  };
}

function padIndex(n: number) {
  return String(n).padStart(2, "0");
}

export function GraphPosterGallery({ posters }: GraphPosterGalleryProps) {
  const { messages } = useLocale();
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sheetRefs = useRef<(HTMLElement | null)[]>([]);
  const progressRef = useRef<HTMLSpanElement>(null);
  const navBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const layoutRef = useRef<LayoutMetrics | null>(null);
  const offsetRef = useRef(0);
  const velocityRef = useRef(0);
  const draggingRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const lastXRef = useRef(0);
  const lastTRef = useRef(0);
  const pointerOriginRef = useRef({ x: 0, y: 0 });
  const dragMovedRef = useRef(false);
  const activeRef = useRef(0);
  const settledTargetRef = useRef<number | null>(null);
  const rafRef = useRef(0);
  const reduceMotionRef = useRef(false);
  const lightboxOpenRef = useRef(false);

  const [active, setActive] = useState(0);
  const [ready, setReady] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const count = posters.length;

  const applyTransforms = useCallback(() => {
    const layout = layoutRef.current;
    const stage = stageRef.current;
    if (!layout || !stage || layout.total <= 0) return;

    const base = wrap(offsetRef.current, layout.total);
    const center = layout.viewW / 2;
    let nearest = 0;
    let nearestDist = Infinity;

    for (let i = 0; i < count; i += 1) {
      const sheet = sheetRefs.current[i];
      if (!sheet) continue;
      const size = layout.sizes[i]!;
      let x = i * layout.slot - base;
      x = nearestEquivalent(x, layout.total);
      const dist = Math.abs(x);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = i;
      }

      // Whole-pixel placement — fractional x/y AA's against the stage as
      // thin light hairlines around dark poster edges.
      const translateX = Math.round(center + x - size.w / 2);
      const translateY = Math.round((layout.viewH - size.h) / 2);
      const focus = 1 - Math.min(dist / (layout.slot * 1.15), 1);
      const lift = Math.round(focus * 4);
      const tilt =
        draggingRef.current || Math.abs(velocityRef.current) > 40
          ? Math.max(-0.55, Math.min(0.55, -velocityRef.current * 0.0022))
          : 0;
      // Skip settled micro-tilt — sub-degree rotates fringe light AA lines.
      const rotate = tilt;
      const opacity = 0.55 + focus * 0.45;
      // No non-1 scale when settled — fractional scaled edges AA as light hairlines.
      const transform =
        Math.abs(rotate) < 0.02
          ? `translate3d(${translateX}px, ${translateY - lift}px, 0)`
          : `translate3d(${translateX}px, ${translateY - lift}px, 0) rotate(${rotate.toFixed(3)}deg)`;

      sheet.style.transform = transform;
      sheet.style.opacity = String(opacity);
      // Stay under site chrome (mobile dock z=70). Only order posters vs each other.
      sheet.style.zIndex = String(Math.max(1, Math.round(1 + focus * 8)));
      sheet.dataset.active = dist < layout.slot * 0.35 ? "true" : "false";
    }

    if (progressRef.current) {
      // 0 at first poster, 1 at last — continuous while dragging the loop.
      const slotPos = layout.slot > 0 ? base / layout.slot : 0;
      const frac =
        count <= 1 ? 0 : Math.min(1, Math.max(0, slotPos / (count - 1)));
      progressRef.current.style.setProperty("--tp", String(frac));
    }

    if (nearest !== activeRef.current) {
      activeRef.current = nearest;
      setActive(nearest);
    }
  }, [count]);

  const snapIndexForOffset = useCallback(
    (offset: number, layout: LayoutMetrics) => {
      if (layout.slot <= 0 || count <= 0) return 0;
      const base = wrap(offset, layout.total);
      // Floor+0.5 avoids banker's-edge flicker at exact half-slots.
      const raw = Math.floor(base / layout.slot + 0.5);
      return ((raw % count) + count) % count;
    },
    [count],
  );

  const tick = useCallback(
    (now: number) => {
      const layout = layoutRef.current;
      if (!layout) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      const last = lastTRef.current || now;
      const dt = Math.min(0.032, (now - last) / 1000) || 0.016;
      lastTRef.current = now;

      if (!draggingRef.current) {
        if (settledTargetRef.current != null) {
          const delta = nearestEquivalent(
            settledTargetRef.current - offsetRef.current,
            layout.total,
          );
          if (reduceMotionRef.current || Math.abs(delta) < 0.4) {
            offsetRef.current = settledTargetRef.current;
            velocityRef.current = 0;
            settledTargetRef.current = null;
          } else {
            // Exponential ease — stable on the circular track.
            const t = 1 - Math.exp(-9.5 * dt);
            offsetRef.current += delta * t;
            velocityRef.current = (delta * t) / Math.max(dt, 0.001);
          }
        } else if (Math.abs(velocityRef.current) > 18) {
          offsetRef.current += velocityRef.current * dt;
          velocityRef.current *= reduceMotionRef.current
            ? 0.001
            : Math.exp(-3.2 * dt);
          if (Math.abs(velocityRef.current) < 36) {
            const idx = snapIndexForOffset(offsetRef.current, layout);
            const base = wrap(offsetRef.current, layout.total);
            const delta = nearestEquivalent(idx * layout.slot - base, layout.total);
            settledTargetRef.current = offsetRef.current + delta;
            velocityRef.current = 0;
          }
        } else {
          const idx = snapIndexForOffset(offsetRef.current, layout);
          const base = wrap(offsetRef.current, layout.total);
          const delta = nearestEquivalent(idx * layout.slot - base, layout.total);
          if (Math.abs(delta) > 0.4) {
            settledTargetRef.current = offsetRef.current + delta;
          } else {
            offsetRef.current += delta;
            velocityRef.current = 0;
          }
        }
      }

      // Keep offset from growing without bound.
      if (Math.abs(offsetRef.current) > layout.total * 8) {
        const wrapped = wrap(offsetRef.current, layout.total);
        if (settledTargetRef.current != null) {
          const delta = nearestEquivalent(
            settledTargetRef.current - offsetRef.current,
            layout.total,
          );
          offsetRef.current = wrapped;
          settledTargetRef.current = wrapped + delta;
        } else {
          offsetRef.current = wrapped;
        }
      }

      applyTransforms();
      rafRef.current = requestAnimationFrame(tick);
    },
    [applyTransforms, snapIndexForOffset],
  );

  const recompute = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    layoutRef.current = measureLayout(posters, rect.width, rect.height);
    const layout = layoutRef.current;
    for (let i = 0; i < count; i += 1) {
      const sheet = sheetRefs.current[i];
      const size = layout.sizes[i];
      if (!sheet || !size) continue;
      sheet.style.width = `${size.w}px`;
      sheet.style.height = `${size.h}px`;
    }
    // Keep current logical index while resizing.
    const idx = activeRef.current;
    offsetRef.current = idx * (layout.slot || 0);
    settledTargetRef.current = null;
    velocityRef.current = 0;
    applyTransforms();
    setReady(true);
  }, [applyTransforms, count, posters]);

  useLayoutEffect(() => {
    reduceMotionRef.current = prefersReducedMotion();
    recompute();
    const stage = stageRef.current;
    if (!stage) return;
    const ro = new ResizeObserver(() => recompute());
    ro.observe(stage);
    return () => ro.disconnect();
  }, [recompute]);

  useEffect(() => {
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [tick]);

  const goToIndex = useCallback(
    (index: number, instant = false) => {
      const layout = layoutRef.current;
      if (!layout || count === 0) return;
      const targetIndex = ((index % count) + count) % count;
      const base = wrap(offsetRef.current, layout.total);
      const target = targetIndex * layout.slot;
      const delta = nearestEquivalent(target - base, layout.total);
      if (instant || reduceMotionRef.current) {
        offsetRef.current = offsetRef.current + delta;
        settledTargetRef.current = null;
        velocityRef.current = 0;
        applyTransforms();
        return;
      }
      settledTargetRef.current = offsetRef.current + delta;
      velocityRef.current = 0;
    },
    [applyTransforms, count],
  );

  const openLightbox = useCallback((index: number) => {
    if (count === 0) return;
    const next = ((index % count) + count) % count;
    lightboxOpenRef.current = true;
    setLightboxIndex(next);
    goToIndex(next);
  }, [count, goToIndex]);

  const closeLightbox = useCallback(() => {
    lightboxOpenRef.current = false;
    setLightboxIndex(null);
  }, []);

  const hitTestPoster = useCallback(
    (clientX: number, clientY: number) => {
      let best: { index: number; z: number; area: number } | null = null;
      for (let i = 0; i < count; i += 1) {
        const sheet = sheetRefs.current[i];
        if (!sheet) continue;
        const rect = sheet.getBoundingClientRect();
        if (
          clientX < rect.left ||
          clientX > rect.right ||
          clientY < rect.top ||
          clientY > rect.bottom
        ) {
          continue;
        }
        const z = Number(sheet.style.zIndex || 0);
        const area = rect.width * rect.height;
        if (
          !best ||
          z > best.z ||
          (z === best.z && area < best.area)
        ) {
          best = { index: i, z, area };
        }
      }
      return best?.index ?? null;
    },
    [count],
  );

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (lightboxOpenRef.current) return;
    if (event.button !== 0 && event.pointerType === "mouse") return;
    draggingRef.current = true;
    dragMovedRef.current = false;
    settledTargetRef.current = null;
    pointerIdRef.current = event.pointerId;
    pointerOriginRef.current = { x: event.clientX, y: event.clientY };
    lastXRef.current = event.clientX;
    lastTRef.current = performance.now();
    velocityRef.current = 0;
    event.currentTarget.setPointerCapture(event.pointerId);
    rootRef.current?.classList.add("is-dragging");
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || pointerIdRef.current !== event.pointerId) return;
    const origin = pointerOriginRef.current;
    if (
      !dragMovedRef.current &&
      Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 8
    ) {
      dragMovedRef.current = true;
    }
    if (!dragMovedRef.current) return;
    const now = performance.now();
    const dx = event.clientX - lastXRef.current;
    const dt = Math.max(0.008, (now - lastTRef.current) / 1000);
    offsetRef.current -= dx;
    velocityRef.current = -dx / dt;
    lastXRef.current = event.clientX;
    lastTRef.current = now;
    applyTransforms();
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== event.pointerId) return;
    const wasClick = !dragMovedRef.current;
    const { clientX, clientY } = event;
    draggingRef.current = false;
    pointerIdRef.current = null;
    rootRef.current?.classList.remove("is-dragging");
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // already released
    }
    if (wasClick && !lightboxOpenRef.current) {
      const hit = hitTestPoster(clientX, clientY);
      openLightbox(hit ?? activeRef.current);
      velocityRef.current = 0;
      return;
    }
    // Soft clamp extreme flick speeds.
    velocityRef.current = Math.max(-3200, Math.min(3200, velocityRef.current));
  };

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const onWheel = (event: WheelEvent) => {
      if (lightboxOpenRef.current) return;
      const absX = Math.abs(event.deltaX);
      const absY = Math.abs(event.deltaY);
      // Prefer horizontal; treat mostly-horizontal diagonals as gallery intent.
      if (absX < 0.5 && absY < 0.5) return;
      if (absY > absX * 1.35) return;
      event.preventDefault();
      const delta = absX >= absY ? event.deltaX : event.deltaY;
      settledTargetRef.current = null;
      offsetRef.current += delta;
      velocityRef.current = delta * 18;
      applyTransforms();
    };

    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [applyTransforms]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (lightboxOpenRef.current) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "Enter" || event.key === " ") {
        if (document.activeElement === stageRef.current) {
          event.preventDefault();
          openLightbox(activeRef.current);
        }
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        goToIndex(activeRef.current + 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goToIndex(activeRef.current - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goToIndex, openLightbox]);

  // Eager-load neighbours; lazy far sheets via loading attr.
  const eagerAround = new Set(
    [-1, 0, 1].map((d) => (active + d + count) % count),
  );

  // Warm the next sheets so swipes do not wait on first decode.
  useEffect(() => {
    if (typeof window === "undefined" || count === 0) return;
    const warm = [-1, 0, 1, 2].map((d) => posters[(active + d + count) % count]);
    const loaders: HTMLImageElement[] = [];
    for (const poster of warm) {
      if (!poster) continue;
      const img = new window.Image();
      img.decoding = "async";
      img.src = poster.src;
      loaders.push(img);
    }
    return () => {
      loaders.forEach((img) => {
        img.src = "";
      });
    };
  }, [active, count, posters]);

  return (
    <div
      ref={rootRef}
      className={`graph-gallery${ready ? " is-ready" : ""}${lightboxIndex != null ? " is-lightbox" : ""}`}
      data-graph-gallery
    >
      <div
        ref={stageRef}
        className="graph-gallery__stage"
        role="region"
        aria-roledescription="carousel"
        aria-label={messages.a11y.graphGallery}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {posters.map((poster, index) => {
          return (
            <figure
              key={poster.id}
              ref={(el) => {
                sheetRefs.current[index] = el;
              }}
              className="graph-poster"
              data-poster-index={index}
            >
              <div className="graph-poster__sheet">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={poster.src}
                  alt={poster.alt}
                  width={poster.width}
                  height={poster.height}
                  draggable={false}
                  decoding="async"
                  loading={eagerAround.has(index) ? "eager" : "lazy"}
                  fetchPriority={index === active ? "high" : "low"}
                  sizes="(max-width: 767px) 82vw, 44vw"
                />
                <span className="graph-poster__grain" aria-hidden="true" />
              </div>
              <figcaption className="sr-only">
                {poster.title} — {padIndex(index + 1)} / {padIndex(count)}.{" "}
                {messages.a11y.graphOpenLightbox.replace(
                  "{title}",
                  poster.title,
                )}
              </figcaption>
            </figure>
          );
        })}
      </div>

      <nav
        className="graph-gallery__index"
        aria-label={messages.a11y.graphIndex}
      >
        <TickProgress
          ref={progressRef}
          className="graph-gallery__progress"
          /* Continuous --tp is owned by applyTransforms (RAF). A React
             value tied to `active` was overwriting it on each snap and
             fighting fast scroll / loop wraps. */
          value={0}
        />
        <ol className="graph-gallery__index-list">
          {posters.map((poster, index) => (
            <li key={poster.id}>
              <button
                type="button"
                ref={(el) => {
                  navBtnRefs.current[index] = el;
                }}
                className="graph-gallery__index-btn"
                aria-label={messages.a11y.graphGoTo
                  .replace("{n}", padIndex(index + 1))
                  .replace("{title}", poster.title)}
                aria-current={index === active ? "true" : undefined}
                data-active={index === active ? "true" : "false"}
                onClick={() => goToIndex(index)}
              >
                <span>{padIndex(index + 1)}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {lightboxIndex != null ? (
        <GraphPosterLightbox
          posters={posters}
          index={lightboxIndex}
          onClose={closeLightbox}
          onChangeIndex={(next) => {
            setLightboxIndex(next);
            goToIndex(next);
          }}
        />
      ) : null}
    </div>
  );
}
