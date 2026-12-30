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
import { useLocale } from "@/components/LocaleProvider";
import type { GraphPoster } from "@/lib/graph";

const THUMB_W = 30;
const THUMB_GAP = 8;
const THUMB_SLOT = THUMB_W + THUMB_GAP;
const THUMB_SCALE_PEAK = 1.28;
/** Resting side sheets sit slightly back so the centre poster reads as focused. */
const SIDE_SCALE = 0.88;
const SIDE_OPACITY = 0.48;
const AIM_PAD = 10;
/** Camera pull-back while the strip is scrolling, matching the AOD slider. */
const SCROLL_ZOOM = 0.72;
const ZOOM_OUT_RATE = 12.4;
const ZOOM_IN_RATE = 5.2;
const ZOOM_EPSILON = 0.0015;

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
  // Desktop rest is a tight 3-up so the strip can pull back as one camera.
  const maxW = viewW * (mobile ? 0.72 : viewW < 1100 ? 0.34 : 0.32);
  const gap = Math.max(
    viewW * (mobile ? 0.036 : 0.014),
    mobile ? 16 : 14,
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

/** Midpoint between visible poster bottoms and the dock / bottom chrome. */
function placeThumbsY(root: HTMLElement, layout: LayoutMetrics) {
  const rootRect = root.getBoundingClientRect();
  const activePoster = root.querySelector<HTMLElement>(
    ".graph-poster[data-active='true']",
  );
  let posterBottom = (layout.viewH + layout.posterH) / 2;
  if (activePoster) {
    const rect = activePoster.getBoundingClientRect();
    if (rect.height > 0) {
      posterBottom = rect.bottom - rootRect.top;
    }
  }

  let lowerBound = root.clientHeight;
  const dock = document.querySelector<HTMLElement>(".mobile-nav-dock__bar");
  if (dock) {
    const dockRect = dock.getBoundingClientRect();
    if (dockRect.height > 0) {
      lowerBound = dockRect.top - rootRect.top;
    }
  }
  if (lowerBound >= root.clientHeight - 1) {
    const probe = document.createElement("div");
    probe.style.cssText =
      "position:fixed;bottom:var(--site-chrome-bottom);left:0;width:0;height:0;visibility:hidden;pointer-events:none;";
    document.body.appendChild(probe);
    lowerBound = probe.getBoundingClientRect().top - rootRect.top;
    probe.remove();
  }

  if (lowerBound <= posterBottom + 24) return;
  root.style.setProperty(
    "--graph-thumbs-y",
    `${(posterBottom + lowerBound) / 2}px`,
  );
}

export function GraphPosterGallery({ posters }: GraphPosterGalleryProps) {
  const { messages } = useLocale();
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sheetRefs = useRef<(HTMLElement | null)[]>([]);
  const thumbsRef = useRef<HTMLDivElement>(null);
  const thumbBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const aimRef = useRef<HTMLDivElement>(null);
  const aimSizeRef = useRef({ w: 0, h: 0, lift: 0 });

  const layoutRef = useRef<LayoutMetrics | null>(null);
  const offsetRef = useRef(0);
  const velocityRef = useRef(0);
  const draggingRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const lastXRef = useRef(0);
  const lastTRef = useRef(0);
  const pointerOriginRef = useRef({ x: 0, y: 0 });
  const dragMovedRef = useRef(false);
  const thumbSwipingRef = useRef(false);
  const thumbPointerIdRef = useRef<number | null>(null);
  const thumbSwipeMovedRef = useRef(false);
  const thumbHitIndexRef = useRef<number | null>(null);
  const thumbLastXRef = useRef(0);
  const thumbLastTRef = useRef(0);
  const thumbOriginRef = useRef({ x: 0, y: 0 });
  const activeRef = useRef(0);
  const settledTargetRef = useRef<number | null>(null);
  const rafRef = useRef(0);
  const reduceMotionRef = useRef(false);
  const lightboxOpenRef = useRef(false);
  const movingRef = useRef(false);
  const lastLayoutSizeRef = useRef({ w: 0, h: 0 });
  const hoverIndexRef = useRef<number | null>(null);
  const transformCacheRef = useRef<string[]>([]);
  const zoomRef = useRef(1);
  const zoomClockRef = useRef(0);

  const [active, setActive] = useState(0);
  const [ready, setReady] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const count = posters.length;

  const syncActiveUi = useCallback(
    (nearest: number, commitReact: boolean) => {
      if (nearest === activeRef.current) {
        if (commitReact) setActive(nearest);
        return;
      }
      activeRef.current = nearest;
      if (commitReact) setActive(nearest);
    },
    [],
  );

  const setMoving = useCallback((on: boolean) => {
    if (movingRef.current === on) return;
    movingRef.current = on;
    rootRef.current?.classList.toggle("is-moving", on);
  }, []);

  const galleryInMotion = useCallback(() => {
    const settling = settledTargetRef.current != null;
    const coasting =
      !draggingRef.current &&
      !settling &&
      Math.abs(velocityRef.current) > 18;
    return (
      (draggingRef.current && dragMovedRef.current) ||
      (thumbSwipingRef.current && thumbSwipeMovedRef.current) ||
      settling ||
      coasting ||
      Math.abs(velocityRef.current) > 0.5
    );
  }, []);

  const zoomTarget = useCallback(() => {
    if (reduceMotionRef.current) return 1;
    return galleryInMotion() ? SCROLL_ZOOM : 1;
  }, [galleryInMotion]);

  const easeZoom = useCallback(() => {
    const now = performance.now();
    const last = zoomClockRef.current;
    // Pointer-move and the RAF tick can both land in the same frame.
    if (last && now - last < 4) return;
    const dt = last ? Math.min(0.032, (now - last) / 1000) : 0.016;
    zoomClockRef.current = now;
    const target = zoomTarget();
    if (reduceMotionRef.current) {
      zoomRef.current = 1;
      return;
    }
    const rate = target < zoomRef.current ? ZOOM_OUT_RATE : ZOOM_IN_RATE;
    const t = 1 - Math.exp(-rate * dt);
    zoomRef.current += (target - zoomRef.current) * t;
    if (Math.abs(target - zoomRef.current) < ZOOM_EPSILON) {
      zoomRef.current = target;
    }
  }, [zoomTarget]);

  const zoomBusy = useCallback(() => {
    if (reduceMotionRef.current) return false;
    return (
      Math.abs(zoomRef.current - zoomTarget()) > ZOOM_EPSILON ||
      Math.abs(zoomRef.current - 1) > ZOOM_EPSILON
    );
  }, [zoomTarget]);

  /** Pointer/wheel deltas are screen pixels; the strip lives in unscaled space. */
  const stripDelta = useCallback((screenDelta: number) => {
    const zoom = reduceMotionRef.current ? 1 : Math.max(0.5, zoomRef.current);
    return screenDelta / zoom;
  }, []);

  const applyTransforms = useCallback(() => {
    const layout = layoutRef.current;
    const stage = stageRef.current;
    if (!layout || !stage || layout.total <= 0) return;

    easeZoom();

    const base = wrap(offsetRef.current, layout.total);
    const center = layout.viewW / 2;
    let nearest = 0;
    let nearestDist = Infinity;
    const settling = settledTargetRef.current != null;
    const coasting =
      !draggingRef.current &&
      !settling &&
      Math.abs(velocityRef.current) > 18;
    const zooming = zoomBusy();
    const moving =
      draggingRef.current || settling || coasting || zooming;
    // Tilt only from real drag/coast velocity — never from snap ease
    // (that was inventing huge velocity and rotating every settle).
    const tilting =
      draggingRef.current ||
      (coasting && Math.abs(velocityRef.current) > 40);
    const cameraZoom = zoomRef.current;
    const zoomSpan = Math.max(0.001, 1 - SCROLL_ZOOM);
    const focusMix = reduceMotionRef.current
      ? 1
      : Math.max(0, Math.min(1, (cameraZoom - SCROLL_ZOOM) / zoomSpan));
    const motionBlur =
      draggingRef.current || coasting
        ? Math.min(
            2.8,
            (Math.abs(velocityRef.current) * cameraZoom) / 1400,
          )
        : 0;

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

      const focus = 1 - Math.min(dist / (layout.slot * 1.15), 1);
      const focusScale = 1 - Math.min(dist / layout.slot, 1);
      const lit = reduceMotionRef.current
        ? dist < layout.slot * 0.35
          ? 1
          : 0
        : focusScale;
      const opacity = SIDE_OPACITY + (1 - SIDE_OPACITY) * lit;
      const restScale = reduceMotionRef.current
        ? 1
        : 1 - (1 - SIDE_SCALE) * (1 - focusScale) * focusMix;
      const scale = restScale * cameraZoom;
      // Side sheets shrink around their own centre; pull them in so the rest gutter stays even.
      const restGapPull =
        reduceMotionRef.current || Math.abs(x) < 0.5
          ? 0
          : Math.sign(x) * (1 - restScale) * size.w * 0.5;
      const visualX = (x - restGapPull) * cameraZoom;
      // Continuous lift while moving; locked whole-pixel when idle to avoid AA shake.
      const lift =
        (moving ? focus * 4 : dist < layout.slot * 0.35 ? 4 : 0) * cameraZoom;
      const rawX = center + visualX - size.w / 2;
      const rawY = (layout.viewH - size.h) / 2 - lift;
      const translateX = moving ? rawX : Math.round(rawX);
      const translateY = moving ? rawY : Math.round(rawY);
      const rotate = tilting
        ? Math.max(-0.55, Math.min(0.55, -velocityRef.current * 0.0022))
        : 0;
      const scaleCss = scale.toFixed(4);
      const transform =
        Math.abs(rotate) < 0.01
          ? `translate3d(${translateX}px, ${translateY}px, 0) scale(${scaleCss})`
          : `translate3d(${translateX}px, ${translateY}px, 0) rotate(${rotate.toFixed(3)}deg) scale(${scaleCss})`;

      if (transformCacheRef.current[i] !== transform) {
        transformCacheRef.current[i] = transform;
        sheet.style.transform = transform;
      }
      sheet.style.opacity = opacity.toFixed(3);
      sheet.style.setProperty("--graph-focus", lit.toFixed(3));
      const blurCss = motionBlur > 0.12 ? `blur(${motionBlur.toFixed(2)}px)` : "";
      if (sheet.style.filter !== blurCss) sheet.style.filter = blurCss;
      sheet.style.zIndex = String(Math.max(1, Math.round(1 + focus * 8)));
      const isActive = dist < layout.slot * 0.35;
      const activeFlag = isActive ? "true" : "false";
      if (sheet.dataset.active !== activeFlag) {
        sheet.dataset.active = activeFlag;
      }
    }

    // Unwrapped fractional index — nearestEquivalent keeps the strip looping
    // without a hard reset when the main carousel wraps the seam.
    const slotPos =
      layout.slot > 0 ? offsetRef.current / layout.slot : 0;
    const thumbs = thumbsRef.current;
    if (thumbs && count > 0) {
      const loop = count * THUMB_SLOT;
      const center = thumbs.clientWidth / 2;
      for (let i = 0; i < count; i += 1) {
        const btn = thumbBtnRefs.current[i];
        if (!btn) continue;
        let dx = i * THUMB_SLOT - slotPos * THUMB_SLOT;
        dx = nearestEquivalent(dx, loop);
        const x = center + dx - THUMB_W / 2;
        const dist = Math.abs(dx) / THUMB_SLOT;
        const focus = Math.max(0, 1 - dist);
        const scale = 1 + (THUMB_SCALE_PEAK - 1) * focus * focus;
        btn.style.transform = `translate3d(${x.toFixed(2)}px, -50%, 0) scale(${scale.toFixed(3)})`;
        const activeFlag = dist < 0.5 ? "true" : "false";
        if (btn.dataset.active !== activeFlag) {
          btn.dataset.active = activeFlag;
        }
      }
    }

    const aim = aimRef.current;
    if (aim && count > 0 && layout.slot > 0) {
      const pad = layout.viewW < 768 ? 8 : AIM_PAD;
      const focusSize = layout.sizes[nearest]!;
      // Hold through strip travel + camera zoom (`moving`); ease once idle.
      const aimLocked = moving;
      const hadSize = aimSizeRef.current.w > 0;
      // Crop marks hold the previous size through travel + zoom, then ease
      // (~0.45s via CSS) to the landed poster. Reduced motion fits instantly.
      const w = aimLocked && hadSize
        ? aimSizeRef.current.w
        : focusSize.w + pad * 2;
      const h = aimLocked && hadSize
        ? aimSizeRef.current.h
        : focusSize.h + pad * 2;
      const focusLift = aimLocked
        ? aimSizeRef.current.lift
        : nearestDist < layout.slot * 0.35
          ? 4
          : 0;
      const instant = reduceMotionRef.current || !hadSize;
      aim.classList.toggle("is-locked", aimLocked);
      aim.classList.toggle("is-instant", instant);
      const prev = aimSizeRef.current;
      if (
        Math.abs(prev.w - w) > 0.2 ||
        Math.abs(prev.h - h) > 0.2 ||
        Math.abs(prev.lift - focusLift) > 0.2
      ) {
        aimSizeRef.current = { w, h, lift: focusLift };
        aim.style.width = `${w.toFixed(2)}px`;
        aim.style.height = `${h.toFixed(2)}px`;
        aim.style.setProperty("--graph-aim-lift", `${focusLift.toFixed(2)}px`);
      }
    }

    // Commit React active only when idle — avoids re-render storms mid-fling.
    syncActiveUi(nearest, !moving);
    setMoving(moving);
  }, [count, easeZoom, galleryInMotion, setMoving, syncActiveUi, zoomBusy]);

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

  const stopRaf = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
  }, []);

  const tickRef = useRef<(now: number) => void>(() => {});

  const tick = useCallback(
    (now: number) => {
      rafRef.current = 0;
      if (lightboxOpenRef.current) {
        setMoving(false);
        return;
      }

      const layout = layoutRef.current;
      if (!layout) {
        rafRef.current = requestAnimationFrame((time) => tickRef.current(time));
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
          if (reduceMotionRef.current || Math.abs(delta) < 0.5) {
            offsetRef.current = settledTargetRef.current;
            velocityRef.current = 0;
            settledTargetRef.current = null;
          } else {
            // Exponential ease — do not feed fake velocity into tilt.
            const t = 1 - Math.exp(-9.5 * dt);
            offsetRef.current += delta * t;
          }
        } else if (Math.abs(velocityRef.current) > 18) {
          offsetRef.current += velocityRef.current * dt;
          velocityRef.current *= reduceMotionRef.current
            ? 0.001
            : Math.exp(-3.2 * dt);
          if (Math.abs(velocityRef.current) < 36) {
            const idx = snapIndexForOffset(offsetRef.current, layout);
            const base = wrap(offsetRef.current, layout.total);
            const delta = nearestEquivalent(
              idx * layout.slot - base,
              layout.total,
            );
            settledTargetRef.current = offsetRef.current + delta;
            velocityRef.current = 0;
          }
        } else {
          const idx = snapIndexForOffset(offsetRef.current, layout);
          const base = wrap(offsetRef.current, layout.total);
          const delta = nearestEquivalent(idx * layout.slot - base, layout.total);
          if (Math.abs(delta) > 0.5) {
            settledTargetRef.current = offsetRef.current + delta;
          } else if (Math.abs(delta) > 0.001) {
            // One-shot exact snap — never drip residual each frame.
            offsetRef.current += delta;
            velocityRef.current = 0;
          } else {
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

      const stillMoving =
        draggingRef.current ||
        (thumbSwipingRef.current && thumbSwipeMovedRef.current) ||
        settledTargetRef.current != null ||
        Math.abs(velocityRef.current) > 18 ||
        zoomBusy();

      if (stillMoving) {
        rafRef.current = requestAnimationFrame((time) => tickRef.current(time));
      } else {
        // Final idle pass with pixel-snapped transforms.
        applyTransforms();
        syncActiveUi(activeRef.current, true);
        setMoving(false);
        const root = rootRef.current;
        if (root && layoutRef.current) {
          placeThumbsY(root, layoutRef.current);
        }
      }
    },
    [applyTransforms, setMoving, snapIndexForOffset, syncActiveUi, zoomBusy],
  );

  useLayoutEffect(() => {
    tickRef.current = tick;
  }, [tick]);

  const ensureTick = useCallback(() => {
    if (lightboxOpenRef.current || rafRef.current) return;
    lastTRef.current = performance.now();
    rafRef.current = requestAnimationFrame((time) => tickRef.current(time));
  }, []);

  const recompute = useCallback(() => {
    const stage = stageRef.current;
    const root = rootRef.current;
    if (!stage || !root) return;
    const rect = stage.getBoundingClientRect();
    const prev = lastLayoutSizeRef.current;
    // Ignore mobile browser-chrome jitter (height-only micro changes).
    if (
      prev.w > 0 &&
      Math.abs(rect.width - prev.w) < 1 &&
      Math.abs(rect.height - prev.h) < 10
    ) {
      if (layoutRef.current) placeThumbsY(root, layoutRef.current);
      return;
    }
    lastLayoutSizeRef.current = { w: rect.width, h: rect.height };
    layoutRef.current = measureLayout(posters, rect.width, rect.height);
    const layout = layoutRef.current;
    transformCacheRef.current = [];
    aimSizeRef.current = { w: 0, h: 0, lift: 0 };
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
    zoomRef.current = 1;
    zoomClockRef.current = 0;
    applyTransforms();
    placeThumbsY(root, layout);
    // Second pass after paint — dock + transforms are fully settled.
    requestAnimationFrame(() => {
      if (rootRef.current && layoutRef.current) {
        placeThumbsY(rootRef.current, layoutRef.current);
        applyTransforms();
      }
    });
    setReady(true);
    setMoving(false);
  }, [applyTransforms, count, posters, setMoving]);

  useLayoutEffect(() => {
    reduceMotionRef.current = prefersReducedMotion();
    recompute();
    const stage = stageRef.current;
    if (!stage) return;
    let resizeTimer = 0;
    const ro = new ResizeObserver(() => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(recompute, 80);
    });
    ro.observe(stage);
    return () => {
      window.clearTimeout(resizeTimer);
      ro.disconnect();
    };
  }, [recompute]);

  useLayoutEffect(() => {
    if (!ready) return;
    const root = rootRef.current;
    const layout = layoutRef.current;
    if (root && layout) {
      placeThumbsY(root, layout);
      applyTransforms();
    }
  }, [ready, applyTransforms]);

  useEffect(() => () => stopRaf(), [stopRaf]);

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
        zoomRef.current = 1;
        applyTransforms();
        syncActiveUi(targetIndex, true);
        setMoving(false);
        return;
      }
      settledTargetRef.current = offsetRef.current + delta;
      velocityRef.current = 0;
      ensureTick();
    },
    [applyTransforms, count, ensureTick, setMoving, syncActiveUi],
  );

  const openLightbox = useCallback(
    (index: number) => {
      if (count === 0) return;
      const next = ((index % count) + count) % count;
      lightboxOpenRef.current = true;
      stopRaf();
      zoomRef.current = 1;
      setMoving(false);
      setLightboxIndex(next);
      goToIndex(next, true);
    },
    [count, goToIndex, setMoving, stopRaf],
  );

  const closeLightbox = useCallback(() => {
    lightboxOpenRef.current = false;
    setLightboxIndex(null);
  }, []);

  const hitTestActivePoster = useCallback(
    (clientX: number, clientY: number) => {
      const i = activeRef.current;
      const sheet = sheetRefs.current[i];
      if (!sheet || !posters[i]?.hoverSrc) return null;
      const rect = sheet.getBoundingClientRect();
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return null;
      }
      return i;
    },
    [posters],
  );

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
    setMoving(true);
  };

  const setPosterHovering = useCallback(
    (index: number | null) => {
      const next =
        index != null &&
        Boolean(posters[index]?.hoverSrc) &&
        !draggingRef.current
          ? index
          : null;
      if (hoverIndexRef.current === next) return;
      hoverIndexRef.current = next;
      for (let i = 0; i < count; i += 1) {
        const sheet = sheetRefs.current[i];
        if (!sheet) continue;
        const on = next != null && i === next;
        if (on) sheet.dataset.hovering = "true";
        else delete sheet.dataset.hovering;
        const hoverImg = sheet.querySelector<HTMLElement>(".graph-poster__hover");
        if (hoverImg) hoverImg.style.opacity = on ? "1" : "0";
      }
    },
    [count, posters],
  );

  const syncHoverFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      if (draggingRef.current || lightboxOpenRef.current) {
        setPosterHovering(null);
        return;
      }
      // Only the centred poster crossfades — hit-test that sheet alone.
      const hit = hitTestActivePoster(clientX, clientY);
      setPosterHovering(hit);
    },
    [hitTestActivePoster, setPosterHovering],
  );

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || pointerIdRef.current !== event.pointerId) {
      syncHoverFromPointer(event.clientX, event.clientY);
      return;
    }
    const origin = pointerOriginRef.current;
    if (
      !dragMovedRef.current &&
      Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 8
    ) {
      dragMovedRef.current = true;
      setPosterHovering(null);
      ensureTick();
    }
    if (!dragMovedRef.current) return;
    const now = performance.now();
    const dx = event.clientX - lastXRef.current;
    const dt = Math.max(0.008, (now - lastTRef.current) / 1000);
    const stripDx = stripDelta(dx);
    offsetRef.current -= stripDx;
    velocityRef.current = -stripDx / dt;
    lastXRef.current = event.clientX;
    lastTRef.current = now;
    applyTransforms();
    ensureTick();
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
      setPosterHovering(null);
      const hit = hitTestPoster(clientX, clientY);
      openLightbox(hit ?? activeRef.current);
      velocityRef.current = 0;
      return;
    }
    // Soft clamp extreme flick speeds.
    velocityRef.current = Math.max(-3200, Math.min(3200, velocityRef.current));
    ensureTick();
    syncHoverFromPointer(clientX, clientY);
  };

  const scrubByThumbDelta = useCallback(
    (pixelDx: number, dt: number) => {
      const layout = layoutRef.current;
      if (!layout || layout.slot <= 0 || THUMB_SLOT <= 0) return;
      const scale = layout.slot / THUMB_SLOT;
      const delta = stripDelta(pixelDx * scale);
      settledTargetRef.current = null;
      offsetRef.current += delta;
      velocityRef.current = dt > 0 ? delta / dt : 0;
      applyTransforms();
    },
    [applyTransforms, stripDelta],
  );

  /** Touch/pen swipe only — mouse uses click + wheel, no drag scrub. */
  const onThumbPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (lightboxOpenRef.current) return;
    if (event.pointerType === "mouse") return;
    const hit = (event.target as Element | null)?.closest?.("[data-index]");
    thumbHitIndexRef.current = hit
      ? Number((hit as HTMLElement).dataset.index)
      : null;
    thumbSwipingRef.current = true;
    thumbSwipeMovedRef.current = false;
    thumbPointerIdRef.current = event.pointerId;
    thumbOriginRef.current = { x: event.clientX, y: event.clientY };
    thumbLastXRef.current = event.clientX;
    thumbLastTRef.current = performance.now();
    settledTargetRef.current = null;
    velocityRef.current = 0;
  };

  const onThumbPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (
      !thumbSwipingRef.current ||
      thumbPointerIdRef.current !== event.pointerId
    ) {
      return;
    }
    const origin = thumbOriginRef.current;
    if (
      !thumbSwipeMovedRef.current &&
      Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 8
    ) {
      thumbSwipeMovedRef.current = true;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // ignore
      }
      rootRef.current?.classList.add("is-dragging");
      setMoving(true);
      ensureTick();
    }
    if (!thumbSwipeMovedRef.current) return;
    const now = performance.now();
    const dx = event.clientX - thumbLastXRef.current;
    const dt = Math.max(0.008, (now - thumbLastTRef.current) / 1000);
    scrubByThumbDelta(-dx, dt);
    thumbLastXRef.current = event.clientX;
    thumbLastTRef.current = now;
  };

  const onThumbPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (thumbPointerIdRef.current !== event.pointerId) return;
    const moved = thumbSwipeMovedRef.current;
    const hit = thumbHitIndexRef.current;
    thumbSwipingRef.current = false;
    thumbPointerIdRef.current = null;
    thumbHitIndexRef.current = null;
    rootRef.current?.classList.remove("is-dragging");
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // already released
    }
    if (moved) {
      velocityRef.current = Math.max(
        -3200,
        Math.min(3200, velocityRef.current),
      );
      ensureTick();
      return;
    }
    setMoving(false);
    if (hit != null && Number.isFinite(hit)) {
      goToIndex(hit);
    }
  };

  useEffect(() => {
    const stage = stageRef.current;
    const thumbs = thumbsRef.current;
    if (!stage) return;

    const onWheel = (event: WheelEvent, fromThumbs: boolean) => {
      if (lightboxOpenRef.current) return;
      const absX = Math.abs(event.deltaX);
      const absY = Math.abs(event.deltaY);
      // Prefer horizontal; treat mostly-horizontal diagonals as gallery intent.
      if (absX < 0.5 && absY < 0.5) return;
      if (absY > absX * 1.35) return;
      event.preventDefault();
      const delta = stripDelta(absX >= absY ? event.deltaX : event.deltaY);
      settledTargetRef.current = null;
      if (fromThumbs) {
        const layout = layoutRef.current;
        const scale =
          layout && layout.slot > 0 ? layout.slot / THUMB_SLOT : 1;
        offsetRef.current += delta * scale;
        velocityRef.current = delta * scale * 18;
      } else {
        offsetRef.current += delta;
        velocityRef.current = delta * 18;
      }
      applyTransforms();
      ensureTick();
    };

    const onStageWheel = (event: WheelEvent) => onWheel(event, false);
    const onThumbWheel = (event: WheelEvent) => onWheel(event, true);

    stage.addEventListener("wheel", onStageWheel, { passive: false });
    thumbs?.addEventListener("wheel", onThumbWheel, { passive: false });
    return () => {
      stage.removeEventListener("wheel", onStageWheel);
      thumbs?.removeEventListener("wheel", onThumbWheel);
    };
  }, [applyTransforms, ensureTick, stripDelta]);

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
      if (poster.hoverSrc) {
        const hover = new window.Image();
        hover.decoding = "async";
        hover.src = poster.hoverSrc;
        loaders.push(hover);
      }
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
        onPointerLeave={() => setPosterHovering(null)}
      >
        {posters.map((poster, index) => {
          const hasHover = Boolean(poster.hoverSrc);
          return (
            <figure
              key={poster.id}
              ref={(el) => {
                sheetRefs.current[index] = el;
              }}
              className="graph-poster"
              data-poster-index={index}
              data-has-hover={hasHover ? "true" : undefined}
            >
              <div className="graph-poster__sheet">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="graph-poster__base"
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
                {poster.hoverSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className="graph-poster__hover"
                    src={poster.hoverSrc}
                    alt=""
                    width={poster.width}
                    height={poster.height}
                    draggable={false}
                    decoding="async"
                    loading={eagerAround.has(index) ? "eager" : "lazy"}
                    fetchPriority="low"
                    sizes="(max-width: 767px) 82vw, 44vw"
                    style={{ opacity: 0, transition: "opacity 70ms ease-out" }}
                    aria-hidden
                  />
                ) : null}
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
        <div ref={aimRef} className="graph-gallery__aim" aria-hidden="true">
          <span className="graph-gallery__aim-corner graph-gallery__aim-corner--tl" />
          <span className="graph-gallery__aim-corner graph-gallery__aim-corner--tr" />
          <span className="graph-gallery__aim-corner graph-gallery__aim-corner--bl" />
          <span className="graph-gallery__aim-corner graph-gallery__aim-corner--br" />
        </div>
      </div>

      <nav className="graph-gallery__index" aria-label={messages.a11y.graphGallery}>
        <div
          ref={thumbsRef}
          className="graph-gallery__thumbs"
          onPointerDown={onThumbPointerDown}
          onPointerMove={onThumbPointerMove}
          onPointerUp={onThumbPointerUp}
          onPointerCancel={onThumbPointerUp}
        >
          {posters.map((poster, index) => (
            <button
              key={poster.id}
              ref={(el) => {
                thumbBtnRefs.current[index] = el;
              }}
              type="button"
              className="graph-gallery__thumb"
              data-index={index}
              aria-label={poster.title}
              aria-current={index === active ? "true" : undefined}
              onClick={() => goToIndex(index)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={poster.thumbSrc}
                alt=""
                width={120}
                height={160}
                draggable={false}
                decoding="async"
                loading={Math.abs(index - active) <= 2 ? "eager" : "lazy"}
              />
            </button>
          ))}
        </div>
      </nav>

      {lightboxIndex != null ? (
        <GraphPosterLightbox
          posters={posters}
          index={lightboxIndex}
          onClose={closeLightbox}
          onChangeIndex={(next) => {
            setLightboxIndex(next);
            goToIndex(next, true);
          }}
        />
      ) : null}
    </div>
  );
}
