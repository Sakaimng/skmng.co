"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { gsap } from "gsap";
import dynamic from "next/dynamic";

import { useLocale } from "@/components/LocaleProvider";
import type { GraphPoster } from "@/lib/graph";

const GraphPosterLightbox = dynamic(
  () =>
    import("@/components/GraphPosterLightbox").then(
      (m) => m.GraphPosterLightbox,
    ),
  { ssr: false },
);

const THUMB_W = 30;
const THUMB_H = 42;
const THUMB_GAP = 8;
const THUMB_SLOT_X = THUMB_W + THUMB_GAP;
const THUMB_SLOT_Y = THUMB_H + THUMB_GAP;
const THUMB_SCALE_PEAK = 1.28;
const MOBILE_MQ = "(max-width: 767px)";
/** Resting side sheets sit slightly back so the centre poster reads as focused. */
const SIDE_SCALE = 0.88;
const SIDE_OPACITY = 0.48;
const AIM_PAD = 10;
/** Camera pull-back while the strip is scrolling, matching the AOD slider. */
const SCROLL_ZOOM = 0.72;
const ZOOM_OUT_RATE = 12.4;
const ZOOM_IN_RATE = 5.2;
const ZOOM_EPSILON = 0.0015;
/** Landing: shrunk crop marks, then expand, then centre clip, then sides. */
const LANDING_AIM_SHRINK = 0.68;
const LANDING_AIM_IN_S = 0.28;
const LANDING_AIM_EXPAND_S = 0.5;
const LANDING_CENTER_CLIP_S = 0.68;
const LANDING_SIDES_S = 0.48;
/** Shadow stays clipped by the landing wipe, so it fades in after the poster lands. */
const LANDING_SHADOW_S = 0.64;
const LANDING_CLIP_HIDDEN = "inset(100% 0% 0% 0%)";
const LANDING_CLIP_VISIBLE = "inset(0% 0% 0% 0%)";
/** Don't block the landing forever if a poster fails to arrive. */
const LANDING_IMAGE_WAIT_MS = 10000;

type GraphPosterGalleryProps = {
  posters: GraphPoster[];
};

type LayoutMetrics = {
  viewW: number;
  viewH: number;
  mobile: boolean;
  slot: number;
  total: number;
  maxPosterW: number;
  posterH: number;
  sizes: { w: number; h: number }[];
};

function isMobileViewport() {
  return (
    typeof window !== "undefined" && window.matchMedia(MOBILE_MQ).matches
  );
}

function thumbSlot(mobile: boolean) {
  return mobile ? THUMB_SLOT_X : THUMB_SLOT_Y;
}

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

async function whenImageReady(img: HTMLImageElement) {
  if (!img.complete) {
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    });
  }
  try {
    if (img.naturalWidth > 0 && typeof img.decode === "function") {
      await img.decode();
    }
  } catch {
    /* decode can reject for broken images — still proceed */
  }
}

async function waitForLandingImages(root: HTMLElement) {
  const images = [
    ...root.querySelectorAll<HTMLImageElement>(".graph-poster__base"),
    ...root.querySelectorAll<HTMLImageElement>(".graph-gallery__thumb img"),
  ];
  let timeoutId = 0;
  const timeout = new Promise<void>((resolve) => {
    timeoutId = window.setTimeout(resolve, LANDING_IMAGE_WAIT_MS);
  });
  try {
    await Promise.race([Promise.all(images.map(whenImageReady)), timeout]);
  } finally {
    window.clearTimeout(timeoutId);
  }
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

/** Cap desktop sheets so the crop frame stays clear of the side nav. */
function desktopPosterMaxW(viewW: number, fallback: number) {
  const clear = AIM_PAD + 16;
  let maxW = Math.min(fallback, viewW / 3 - (AIM_PAD + 16) * 2);
  if (typeof document !== "undefined") {
    const header = document.querySelector(".site-header-grid");
    if (header) {
      const items = [...header.querySelectorAll("button")]
        .map((el) => el.getBoundingClientRect())
        .filter((rect) => rect.width > 4 && rect.top > 60);
      const center = viewW / 2;
      const left = items
        .filter((rect) => rect.right < center)
        .sort((a, b) => b.right - a.right)[0];
      const right = items
        .filter((rect) => rect.left > center)
        .sort((a, b) => a.left - b.left)[0];
      if (left) maxW = Math.min(maxW, (center - left.right - clear) * 2);
      if (right) maxW = Math.min(maxW, (right.left - center - clear) * 2);
    }
  }
  return Math.max(120, maxW);
}

function measureLayout(
  posters: GraphPoster[],
  viewW: number,
  viewH: number,
): LayoutMetrics {
  const mobile = viewW < 768;
  const short = viewH < 700;
  // Leave a peek of the next sheet; mobile keeps room for the bottom thumb track.
  const maxH = viewH * (mobile ? (short ? 0.46 : 0.56) : short ? 0.62 : 0.66);
  const maxW = mobile
    ? viewW * 0.78
    : desktopPosterMaxW(viewW, viewW * (viewW < 1100 ? 0.42 : 0.38));
  const gap = Math.max(
    viewH * (mobile ? 0.028 : 0.022),
    mobile ? 18 : 20,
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
  const slot = posterH + gap;
  return {
    viewW,
    viewH,
    mobile,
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
  if (!layout.mobile) {
    root.style.removeProperty("--graph-thumbs-y");
    root.style.removeProperty("--graph-poster-bottom");
    return;
  }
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

  root.style.setProperty("--graph-poster-bottom", `${posterBottom}px`);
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
  const lastYRef = useRef(0);
  const lastTRef = useRef(0);
  const pointerOriginRef = useRef({ x: 0, y: 0 });
  const dragMovedRef = useRef(false);
  const thumbSwipingRef = useRef(false);
  const thumbPointerIdRef = useRef<number | null>(null);
  const thumbSwipeMovedRef = useRef(false);
  const thumbHitIndexRef = useRef<number | null>(null);
  const thumbLastXRef = useRef(0);
  const thumbLastYRef = useRef(0);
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
  const [landed, setLanded] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const introDoneRef = useRef(false);
  const introTlRef = useRef<gsap.core.Timeline | null>(null);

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
    const centerX = layout.viewW / 2;
    const centerY = layout.viewH / 2;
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
      let y = i * layout.slot - base;
      y = nearestEquivalent(y, layout.total);
      const dist = Math.abs(y);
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
      // Neighbour sheets shrink around their own centre; pull them in so the rest gutter stays even.
      const restGapPull =
        reduceMotionRef.current || Math.abs(y) < 0.5
          ? 0
          : Math.sign(y) * (1 - restScale) * size.h * 0.5;
      const visualY = (y - restGapPull) * cameraZoom;
      // Continuous lift while moving; locked whole-pixel when idle to avoid AA shake.
      const lift =
        (moving ? focus * 4 : dist < layout.slot * 0.35 ? 4 : 0) * cameraZoom;
      const rawX = centerX - size.w / 2;
      const rawY = centerY + visualY - size.h / 2 - lift;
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
      if (introDoneRef.current) {
        sheet.style.opacity = opacity.toFixed(3);
      }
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
      const slot = thumbSlot(layout.mobile);
      const loop = count * slot;
      const center = layout.mobile
        ? thumbs.clientWidth / 2
        : thumbs.clientHeight / 2;
      for (let i = 0; i < count; i += 1) {
        const btn = thumbBtnRefs.current[i];
        if (!btn) continue;
        let d = i * slot - slotPos * slot;
        d = nearestEquivalent(d, loop);
        const dist = Math.abs(d) / slot;
        const focus = Math.max(0, 1 - dist);
        const scale = 1 + (THUMB_SCALE_PEAK - 1) * focus * focus;
        if (layout.mobile) {
          const x = center + d - THUMB_W / 2;
          btn.style.transform = `translate3d(${x.toFixed(2)}px, -50%, 0) scale(${scale.toFixed(3)})`;
        } else {
          const y = center + d - THUMB_H / 2;
          btn.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`;
        }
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

  useLayoutEffect(() => {
    if (!ready || introDoneRef.current) return;
    const root = rootRef.current;
    const aim = aimRef.current;
    const index = root?.querySelector<HTMLElement>(".graph-gallery__index");
    if (!root || !aim || count === 0) return;

    let cancelled = false;
    const sheets = sheetRefs.current;

    const finishLanding = () => {
      introTlRef.current = null;
      introDoneRef.current = true;
      // Drop the pre-land CSS hide before clearing GSAP inline opacities,
      // otherwise the crop marks flash off for a frame.
      root.classList.add("is-landed");
      sheetRefs.current.forEach((sheet) => {
        if (!sheet) return;
        gsap.set(sheet, { clearProps: "clipPath,willChange" });
        sheet.style.removeProperty("--graph-cast");
      });
      gsap.set(aim, { clearProps: "opacity,--graph-aim-scale" });
      if (index) gsap.set(index, { clearProps: "opacity" });
      applyTransforms();
      setLanded(true);
    };

    const playLanding = () => {
      if (cancelled || introDoneRef.current) return;

      if (reduceMotionRef.current) {
        finishLanding();
        return;
      }

      const center = sheetRefs.current[activeRef.current];
      const sides = sheetRefs.current.filter(
        (sheet, i) => sheet && i !== activeRef.current,
      ) as HTMLElement[];

      sheetRefs.current.forEach((sheet) => {
        if (!sheet) return;
        gsap.set(sheet, { opacity: 0 });
      });
      if (center) {
        // The wipe clips the cast shadow, so hold it off until the poster is open.
        center.style.setProperty("--graph-cast", "0");
        gsap.set(center, {
          clipPath: LANDING_CLIP_HIDDEN,
          willChange: "clip-path",
        });
      }
      gsap.set(aim, {
        opacity: 0,
        "--graph-aim-scale": LANDING_AIM_SHRINK,
      });
      if (index) gsap.set(index, { opacity: 0 });

      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        onComplete: finishLanding,
      });
      introTlRef.current = tl;

      tl.to(aim, {
        opacity: 1,
        duration: LANDING_AIM_IN_S,
        ease: "power2.out",
      });
      tl.to(aim, {
        "--graph-aim-scale": 1,
        duration: LANDING_AIM_EXPAND_S,
      });
      if (center) {
        tl.set(center, { opacity: 1 });
        tl.to(center, {
          clipPath: LANDING_CLIP_VISIBLE,
          duration: LANDING_CENTER_CLIP_S,
        });
        // inset(0) still clips the shadow; drop the clip while the cast is off,
        // then fade the shadow in.
        tl.add(() => {
          gsap.set(center, { clearProps: "clipPath" });
        });
        const cast = { value: 0 };
        tl.to(cast, {
          value: 1,
          duration: LANDING_SHADOW_S,
          ease: "power2.out",
          onUpdate: () => {
            center.style.setProperty("--graph-cast", cast.value.toFixed(3));
          },
        });
      }
      if (sides.length) {
        tl.to(sides, {
          opacity: SIDE_OPACITY,
          duration: LANDING_SIDES_S,
          ease: "power2.out",
        });
      }
      if (index) {
        tl.to(
          index,
          {
            opacity: 1,
            duration: LANDING_SIDES_S,
            ease: "power2.out",
          },
          sides.length ? "<" : undefined,
        );
      }
    };

    void waitForLandingImages(root).then(playLanding);

    return () => {
      cancelled = true;
      introTlRef.current?.kill();
      introTlRef.current = null;
      if (!introDoneRef.current) {
        const center = sheets[activeRef.current];
        center?.style.removeProperty("--graph-cast");
      }
    };
  }, [applyTransforms, count, ready]);

  useEffect(() => () => stopRaf(), [stopRaf]);

  const goToIndex = useCallback(
    (index: number, instant = false) => {
      if (!introDoneRef.current) return;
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
      if (!introDoneRef.current || count === 0) return;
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
    if (lightboxOpenRef.current || !introDoneRef.current) return;
    if (event.button !== 0 && event.pointerType === "mouse") return;
    draggingRef.current = true;
    dragMovedRef.current = false;
    settledTargetRef.current = null;
    pointerIdRef.current = event.pointerId;
    pointerOriginRef.current = { x: event.clientX, y: event.clientY };
    lastYRef.current = event.clientY;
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
    const dy = event.clientY - lastYRef.current;
    const dt = Math.max(0.008, (now - lastTRef.current) / 1000);
    const stripDy = stripDelta(dy);
    offsetRef.current -= stripDy;
    velocityRef.current = -stripDy / dt;
    lastYRef.current = event.clientY;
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
    (pixelDelta: number, dt: number) => {
      const layout = layoutRef.current;
      const slot = thumbSlot(layout?.mobile ?? isMobileViewport());
      if (!layout || layout.slot <= 0 || slot <= 0) return;
      const scale = layout.slot / slot;
      const delta = stripDelta(pixelDelta * scale);
      settledTargetRef.current = null;
      offsetRef.current += delta;
      velocityRef.current = dt > 0 ? delta / dt : 0;
      applyTransforms();
    },
    [applyTransforms, stripDelta],
  );

  /** Touch/pen swipe only — mouse uses click + wheel, no drag scrub. */
  const onThumbPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (lightboxOpenRef.current || !introDoneRef.current) return;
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
    thumbLastYRef.current = event.clientY;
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
    const mobile = layoutRef.current?.mobile ?? isMobileViewport();
    const pixelDelta = mobile
      ? event.clientX - thumbLastXRef.current
      : event.clientY - thumbLastYRef.current;
    const dt = Math.max(0.008, (now - thumbLastTRef.current) / 1000);
    scrubByThumbDelta(-pixelDelta, dt);
    thumbLastXRef.current = event.clientX;
    thumbLastYRef.current = event.clientY;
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
      if (lightboxOpenRef.current || !introDoneRef.current) return;
      const absX = Math.abs(event.deltaX);
      const absY = Math.abs(event.deltaY);
      if (absX < 0.5 && absY < 0.5) return;
      event.preventDefault();
      const layout = layoutRef.current;
      const mobile = layout?.mobile ?? isMobileViewport();
      // Mobile thumbs stay a horizontal track; the poster strip is vertical.
      const raw =
        fromThumbs && mobile
          ? absX >= absY
            ? event.deltaX
            : event.deltaY
          : absY >= absX
            ? event.deltaY
            : event.deltaX;
      const delta = stripDelta(raw);
      settledTargetRef.current = null;
      if (fromThumbs) {
        const slot = thumbSlot(mobile);
        const scale = layout && layout.slot > 0 ? layout.slot / slot : 1;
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
      if (lightboxOpenRef.current || !introDoneRef.current) return;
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
      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        event.preventDefault();
        goToIndex(activeRef.current + 1);
      } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        event.preventDefault();
        goToIndex(activeRef.current - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goToIndex, openLightbox]);

  // Eager-load every sheet until landing, then keep neighbours warm.
  const eagerAround = new Set(
    [-1, 0, 1].map((d) => (active + d + count) % count),
  );
  const preloadAll = !landed;

  // Warm the next display sheets so swipes do not wait on first decode.
  // Hover twins wait until the landing has finished — they are not on screen.
  useEffect(() => {
    if (typeof window === "undefined" || count === 0) return;
    const warm = [-1, 0, 1, 2].map((d) => posters[(active + d + count) % count]);
    const loaders: HTMLImageElement[] = [];
    for (const poster of warm) {
      if (!poster) continue;
      const img = new window.Image();
      img.decoding = "async";
      img.src = poster.displaySrc;
      loaders.push(img);
      if (landed && poster.displayHoverSrc) {
        const hover = new window.Image();
        hover.decoding = "async";
        hover.src = poster.displayHoverSrc;
        loaders.push(hover);
      }
    }
    return () => {
      loaders.forEach((img) => {
        img.src = "";
      });
    };
  }, [active, count, landed, posters]);

  useEffect(() => {
    if (!landed) return;
    void import("@/components/GraphPosterLightbox");
  }, [landed]);

  return (
    <div
      ref={rootRef}
      className={`graph-gallery${ready ? " is-ready" : ""}${landed ? " is-landed" : ""}${lightboxIndex != null ? " is-lightbox" : ""}`}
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
                  src={poster.displaySrc}
                  alt={poster.alt}
                  width={poster.width}
                  height={poster.height}
                  draggable={false}
                  decoding="async"
                  loading={preloadAll || eagerAround.has(index) ? "eager" : "lazy"}
                  fetchPriority={
                    index === active ? "high" : preloadAll ? "auto" : "low"
                  }
                  sizes="(max-width: 767px) 82vw, 44vw"
                  onError={(event) => {
                    const img = event.currentTarget;
                    if (img.dataset.fallback === "1") return;
                    img.dataset.fallback = "1";
                    img.src = poster.src;
                  }}
                />
                {landed && poster.displayHoverSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className="graph-poster__hover"
                    src={poster.displayHoverSrc}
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
                    onError={(event) => {
                      const img = event.currentTarget;
                      if (img.dataset.fallback === "1" || !poster.hoverSrc) return;
                      img.dataset.fallback = "1";
                      img.src = poster.hoverSrc;
                    }}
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
                loading={
                  preloadAll || Math.abs(index - active) <= 2 ? "eager" : "lazy"
                }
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
