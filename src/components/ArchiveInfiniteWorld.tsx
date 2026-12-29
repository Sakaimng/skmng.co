"use client";

import Image from "next/image";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { gsap } from "gsap";

import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n/messages";
import type { AssetImage } from "@/lib/assets";
import { getArchiveGridSources, getArchiveGridUrl } from "@/lib/assetUrls";
import {
  ARCHIVE_GRID_SIZES,
  GRID_IMAGE_QUALITY,
} from "@/lib/imageQuality";
import { lightboxDisplayName } from "@/lib/lightboxLabel";

/** Match Studio Blunt card frame, then zoom in slightly. */
const BASE_CARD_W = 360;
const BASE_CARD_H = 640;
const ZOOM = 1.18;
const CARD_W = Math.round(BASE_CARD_W * ZOOM);
const CARD_H = Math.round(BASE_CARD_H * ZOOM);
/** Resting center-to-center pitch — roomy gutters between frames. */
const CELL_W = CARD_W + 96;
const CELL_H = CARD_H + 120;
/**
 * Resting whole-grid scale — pulled back so a field of cards reads as one
 * shared globe shell (1 = single hero tile fills the view).
 */
const SCALE_IDLE = 0.56;
/**
 * World units are laid out at this factor and the scaler multiplies back by
 * 1 / LAYOUT_K. Same picture, but each card's compositing layer is backed at
 * roughly its on-screen size instead of ~1.8x it — WebKit sizes 3D layer
 * surfaces from layout size, and the oversized cards exhausted iOS memory.
 * Keep in sync with `--sb-world-k` in globals.css.
 */
const LAYOUT_K = SCALE_IDLE;
/** Deepest zoom-out while actively panning. */
const SCALE_MIN = 0.34;
/** Intro opens further out than scroll zoom-out, then eases into SCALE_IDLE. */
const INTRO_SCALE_START = 0.22;
/** Any scroll above this counts as active (not speed-gated). */
const SCROLL_ACTIVE_EPS = 0.01;
/** Catch up toward zoom-out while scrolling — keep soft on desktop. */
const SCALE_ZOOM_OUT_EASE = 0.045;
/** Drift back to idle — soft enough that the finish doesn’t hitch. */
const SCALE_RESET_EASE = 0.022;
/**
 * Finish at idle once this close. Must stay tiny — a larger epsilon read as a
 * visible snap at the end of zoom-in (0.008 was about 4% of the zoom range).
 */
const SCALE_SNAP_EPS = 0.0008;
/** How fast scroll-activity rises once scrolling starts. */
const ACTIVITY_ATTACK = 0.14;
/** How fast scroll-activity fades after input stops. */
const ACTIVITY_RELEASE = 0.03;
/** Mobile/touch: snappier zoom-out + reset (desktop stays soft). */
const MOBILE_SCALE_ZOOM_OUT_EASE = 0.16;
const MOBILE_SCALE_RESET_EASE = 0.09;
const MOBILE_ACTIVITY_ATTACK = 0.35;
const MOBILE_ACTIVITY_RELEASE = 0.12;
const MOBILE_VEL_DECAY = 0.9;
const DESKTOP_VEL_DECAY = 0.9;
/** Below this coast speed, pan may be considered idle (return still waits for quiet). */
const IDLE_SNAP_VEL_EPS = 0.05;
/** Treat the camera as already landed once this close to the opening centre. */
const IDLE_SNAP_POS_EPS = 0.4;
/**
 * How long input + coast must stay quiet before the idle return arms. Longer
 * than INPUT_HOLD_MS so trackpad ticks / swipe micro-pauses never interrupt.
 */
const IDLE_SNAP_QUIET_MS = 380;
const MOBILE_IDLE_SNAP_QUIET_MS = 560;
/** Scroll-activity must drain below this before the idle return can start. */
const IDLE_SNAP_ACTIVITY_EPS = 0.025;
/** Shuffle-fade out of the browsed field. */
const IDLE_RETURN_OUT_S = 0.2;
const IDLE_RETURN_OUT_STAGGER_S = 0.008;
/** Shuffle-fade back into the opening landing field. */
const IDLE_RETURN_IN_S = 0.26;
const IDLE_RETURN_IN_STAGGER_S = 0.009;
const IDLE_RETURN_HOLD_S = 0.02;
/** Wheel/trackpad dampening (1 = 1:1 with device delta after scale fix). */
const WHEEL_PAN_GAIN = 0.55;
/** Finger travel → camera travel multiplier on touch pans. */
const MOBILE_PAN_GAIN = 0.95;
/** How much of the last drag delta seeds release inertia. */
const MOBILE_DRAG_VEL = 0.85;
const DESKTOP_DRAG_VEL = 0.45;
/** Keep zoom-out armed across tiny gaps between trackpad wheel ticks. */
const INPUT_HOLD_MS = 160;
/** Jump activity on the first tick after rest so restart isn’t sticky. */
const ACTIVITY_RESTART = 0.45;
const MOBILE_FEEL_MQ = "(max-width: 767px), ((hover: none) and (pointer: coarse))";
/** Stage perspective — deep enough for one large inner sphere. */
const PERSPECTIVE = 1800;
/** Extra cells mounted beyond the true visible frustum. */
const VIS_MARGIN_CELLS = 1;
/** Intro mounts without the extra ring — rim still reads, far fewer decode hits. */
const INTRO_VIS_MARGIN_CELLS = 0;
/** Coalesce world remounts — larger bucket = fewer React commits while panning. */
const SYNC_BUCKET_CELLS = 2;
/**
 * Cinematic intro: start at INTRO_SCALE_START (past scroll zoom-out),
 * radial-reveal the field, then ease the camera into SCALE_IDLE after the
 * wave finishes. One transform owner — scrollScaleRef + paintSettled — so
 * the handoff into normal pan/zoom is seamless.
 */
const INTRO_CENTER_DELAY_S = 0.1;
const INTRO_CENTER_FADE_S = 0.36;
const INTRO_WAVE_PAUSE_S = 0.06;
const INTRO_WAVE_DURATION_S = 0.9;
const INTRO_ITEM_FADE_S = 0.36;
const INTRO_RING_JITTER_S = 0.02;
/** Brief beat after the last ring starts fading before the camera moves in. */
const INTRO_ZOOM_PAUSE_S = 0.06;
/** Even-paced approach — avoids early-frame thrash from aggressive ease-out. */
const INTRO_ZOOM_S = 0.95;
const INTRO_SAFETY_PAD_S = 0.55;
/** During intro zoom / scale settle, recompute per-card globe every Nth paint. */
const INTRO_CARD_PAINT_EVERY = 6;
const SCALE_CARD_PAINT_EVERY = 3;
/** Chebyshev cell radius marked eager before the radial wave (apex + first ring). */
const INTRO_EAGER_RING = 1;
/**
 * One shared inner globe for the whole field. Sized from the viewport
 * diagonal so every card rides the same shell (not a tiny local wrap).
 */
const GLOBE_RADIUS_DIAG = 0.58;
/** Floor so the shell still cups on large monitors. */
const GLOBE_RADIUS_MIN = 560;
/** How far around the inner shell a card may travel (radians). */
const GLOBE_ANG_MAX = 1.25;
/** Keep frames readable at the rim. */
const GLOBE_ROT_SOFT = 1;

type VisibleCard = {
  key: string;
  image: AssetImage;
  index: number;
  worldX: number;
  worldY: number;
  /** One tab-stop / label per unique image — duplicates stay clickable. */
  primary: boolean;
  /** Near-center tiles — eager decode for LCP without warming the whole field. */
  eager: boolean;
};

function wrapMod(n: number, m: number) {
  return ((n % m) + m) % m;
}

async function whenImageReady(img: HTMLImageElement | null) {
  if (!img) return;
  if (!img.complete || img.naturalWidth === 0) {
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    });
  }
  try {
    if (typeof img.decode === "function") await img.decode();
  } catch {
    /* decode can reject for broken images — still proceed */
  }
}

/** Stable hash → [0, 1) for tiny within-ring stagger without DOM-order bias. */
function introJitter01(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/** World-space cam so a focus point sits at the optical center after scaler zoom. */
function camToCenterFocus(
  focusX: number,
  focusY: number,
  viewW: number,
  viewH: number,
  scale: number,
) {
  const s = Math.max(scale, 0.2);
  return {
    x: focusX - viewW / (2 * s),
    y: focusY - viewH / (2 * s),
  };
}

function focusFromCam(
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  scale: number,
) {
  const s = Math.max(scale, 0.2);
  return {
    x: camX + viewW / (2 * s),
    y: camY + viewH / (2 * s),
  };
}

/** World-space centre of the opening apex card (index 0 at the origin). */
const APEX_CARD_CENTER = { x: CARD_W / 2, y: CARD_H / 2 };

function computeCols(count: number) {
  if (count <= 6) return Math.max(2, count);
  if (count <= 24) return 4;
  if (count <= 60) return 6;
  return 8;
}

function visibleCellRange(
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  scale: number,
  margin = VIS_MARGIN_CELLS,
) {
  // Allow intro start below SCALE_MIN so the opening frustum can be wider.
  const s = Math.max(scale, INTRO_SCALE_START);
  return {
    gx0: Math.floor(camX / CELL_W) - margin,
    gx1: Math.floor((camX + viewW / s) / CELL_W) + margin,
    gy0: Math.floor(camY / CELL_H) - margin,
    gy1: Math.floor((camY + viewH / s) / CELL_H) + margin,
  };
}

function collectVisibleCards(
  images: AssetImage[],
  cols: number,
  rows: number,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  scale: number,
  margin = VIS_MARGIN_CELLS,
): VisibleCard[] {
  if (!images.length) return [];

  const { gx0, gx1, gy0, gy1 } = visibleCellRange(
    camX,
    camY,
    viewW,
    viewH,
    scale,
    margin,
  );
  const focus = focusFromCam(camX, camY, viewW, viewH, scale);
  const bestByIndex = new Map<number, { key: string; dist: number }>();

  const out: VisibleCard[] = [];
  for (let gy = gy0; gy <= gy1; gy += 1) {
    for (let gx = gx0; gx <= gx1; gx += 1) {
      const localCol = wrapMod(gx, cols);
      const localRow = wrapMod(gy, rows);
      const index = localRow * cols + localCol;
      if (index >= images.length) continue;
      const image = images[index]!;
      const worldX = gx * CELL_W;
      const worldY = gy * CELL_H;
      const key = `${gx}:${gy}:${image.id}`;
      const dist =
        (worldX + CARD_W / 2 - focus.x) ** 2 +
        (worldY + CARD_H / 2 - focus.y) ** 2;
      const prev = bestByIndex.get(index);
      if (!prev || dist < prev.dist) bestByIndex.set(index, { key, dist });
      out.push({
        key,
        image,
        index,
        worldX,
        worldY,
        primary: false,
        eager: false,
      });
    }
  }

  for (const card of out) {
    card.primary = bestByIndex.get(card.index)?.key === card.key;
  }
  return out;
}

type Slotted<T> = T & { slot: number; parked: boolean };

/**
 * Pins each visible item to a reusable slot (the React key) so panning
 * recycles DOM nodes instead of mounting new ones. Every fresh card made
 * WebKit allocate new layer backing stores — ~100 MB/s of graphics memory in
 * Safari while panning, often never reclaimed — whereas a recycled node
 * repaints into surfaces it already owns.
 *
 * By default out-of-view slots stay parked (hidden). Pass `shrink: true` after
 * the intro (or when the parked pool balloons) so we drop surplus nodes and
 * reclaim decode / compositor memory from the wide intro frustum.
 */
function assignSlots<T extends { key: string }>(
  prev: Slotted<T>[],
  next: T[],
  options?: { shrink?: boolean },
): Slotted<T>[] {
  const shrink = options?.shrink === true;
  const nextKeys = new Set(next.map((item) => item.key));
  // Parked slots still own their key, so a returning item reclaims its node.
  const prevSlot = new Map(prev.map((item) => [item.key, item.slot]));
  const bySlot = new Map<number, Slotted<T>>();
  const newcomers: T[] = [];
  for (const item of next) {
    const slot = prevSlot.get(item.key);
    if (slot === undefined) newcomers.push(item);
    else bySlot.set(slot, { ...item, slot, parked: false });
  }
  const free = prev
    .filter((item) => !nextKeys.has(item.key))
    .map((item) => item.slot)
    .sort((a, b) => a - b);
  let fresh = prev.reduce((max, item) => Math.max(max, item.slot + 1), 0);
  for (const item of newcomers) {
    const slot = free.length ? free.shift()! : fresh++;
    bySlot.set(slot, { ...item, slot, parked: false });
  }
  if (!shrink) {
    for (const item of prev) {
      if (!bySlot.has(item.slot)) {
        bySlot.set(item.slot, item.parked ? item : { ...item, parked: true });
      }
    }
  }
  return [...bySlot.values()].sort((a, b) => a.slot - b.slot);
}

function collectPluses(
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  scale: number,
) {
  const marks: { key: string; left: number; top: number }[] = [];
  const { gx0, gx1, gy0, gy1 } = visibleCellRange(
    camX,
    camY,
    viewW,
    viewH,
    scale,
  );
  // Checkerboard pluses — half the DOM nodes, same spatial cue.
  for (let gy = gy0; gy <= gy1; gy += 1) {
    for (let gx = gx0 + ((gy - gy0) & 1); gx <= gx1; gx += 2) {
      marks.push({
        key: `p-${gx}-${gy}`,
        left: gx * CELL_W,
        top: gy * CELL_H,
      });
    }
  }
  return marks;
}

export function ArchiveInfiniteWorld({
  images,
  onOpen,
  enabled,
  animateIntro = true,
  onIntroComplete,
}: {
  images: AssetImage[];
  onOpen: (imageId: string) => void;
  enabled: boolean;
  animateIntro?: boolean;
  onIntroComplete?: () => void;
}) {
  const { messages } = useLocale();
  const stageRef = useRef<HTMLDivElement>(null);
  const scalerRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const camRef = useRef({ x: 0, y: 0 });
  const velRef = useRef({ x: 0, y: 0 });
  /** Intro starts past scroll zoom-out for a wider opening field. */
  const scrollScaleRef = useRef(animateIntro ? INTRO_SCALE_START : SCALE_IDLE);
  const scrollActivityRef = useRef(0);
  /** Zoom only after a real user wheel — never from intro / load churn. */
  const userScrolledRef = useRef(false);
  /**
   * While the intro runs, keep collecting the wider INTRO_SCALE_START frustum
   * so outer ring tiles stay mounted as the visual scale eases toward IDLE.
   */
  const introCollectScaleRef = useRef<number | null>(
    animateIntro ? INTRO_SCALE_START : null,
  );
  const viewportRef = useRef({ w: 1200, h: 800 });
  const introDoneRef = useRef(!animateIntro);
  const introTimelineRef = useRef<gsap.core.Timeline | null>(null);
  const introStartedRef = useRef(!animateIntro);
  /** True while the intro zoom tween is driving scrollScaleRef. */
  const introZoomingRef = useRef(false);
  const introCardPaintTickRef = useRef(0);
  const scaleCardPaintTickRef = useRef(0);
  const introPaintRafRef = useRef(0);
  const onIntroCompleteRef = useRef(onIntroComplete);
  const rafRef = useRef(0);
  const reduceMotionRef = useRef(false);
  const mobileFeelRef = useRef(false);
  const touchPanningRef = useRef(false);
  const lastInputAtRef = useRef(0);
  /** `performance.now()` when quiet idle first held; 0 = not armed. */
  const idleSnapQuietSinceRef = useRef(0);
  const idleReturnActiveRef = useRef(false);
  const idleReturnGenRef = useRef(0);
  const idleReturnTlRef = useRef<gsap.core.Timeline | null>(null);
  const enabledRef = useRef(enabled);
  const visibleKeyRef = useRef("");
  const syncBucketRef = useRef("");
  /** Drop surplus parked slots once after intro (wide frustum → idle). */
  const shrinkPoolOnceRef = useRef(false);
  /** First frustum loads eagerly for LCP; later pan-in tiles stay lazy. */
  const initialEagerDoneRef = useRef(false);
  const cardElsRef = useRef(
    new Map<
      string,
      {
        root: HTMLElement;
        visual: HTMLElement | null;
        worldX: number;
        worldY: number;
        lastTransform: string;
      }
    >(),
  );
  const [introDone, setIntroDone] = useState(!animateIntro);
  const [visibleCards, setVisibleCards] = useState<Slotted<VisibleCard>[]>([]);
  const [pluses, setPluses] = useState<
    Slotted<{ key: string; left: number; top: number }>[]
  >([]);

  const cols = useMemo(() => computeCols(images.length), [images.length]);
  const rows = useMemo(
    () => Math.max(1, Math.ceil(images.length / cols)),
    [images.length, cols],
  );
  const interactionEnabled = enabled && introDone;

  const bindCardRef = useCallback((key: string, el: HTMLElement | null) => {
    if (!el) {
      cardElsRef.current.delete(key);
      return;
    }
    const wx = Number(el.dataset.worldX);
    const wy = Number(el.dataset.worldY);
    cardElsRef.current.set(key, {
      root: el,
      visual: el.querySelector<HTMLElement>(".sb-world-card__visual"),
      worldX: Number.isFinite(wx) ? wx : 0,
      worldY: Number.isFinite(wy) ? wy : 0,
      lastTransform: "",
    });
  }, []);

  const setMoving = useCallback((moving: boolean) => {
    const stage = stageRef.current;
    if (!stage) return;
    if (moving) stage.setAttribute("data-moving", "1");
    else stage.removeAttribute("data-moving");
  }, []);

  const syncVisible = useCallback(
    (force = false) => {
      const { w: viewW, h: viewH } = viewportRef.current;
      const cam = camRef.current;
      const bucketX = Math.floor(cam.x / (CELL_W * SYNC_BUCKET_CELLS));
      const bucketY = Math.floor(cam.y / (CELL_H * SYNC_BUCKET_CELLS));
      const bucket = `${bucketX}:${bucketY}`;
      if (!force && bucket === syncBucketRef.current) return;
      syncBucketRef.current = bucket;

      // Collect for the current zoom (not deepest) so we mount fewer nodes.
      // Intro pins collection to INTRO_SCALE_START so the radial wave reaches the rim.
      const scale =
        introCollectScaleRef.current ??
        Math.min(Math.max(scrollScaleRef.current, SCALE_MIN), SCALE_IDLE);
      const margin =
        introCollectScaleRef.current != null
          ? INTRO_VIS_MARGIN_CELLS
          : VIS_MARGIN_CELLS;
      const next = collectVisibleCards(
        images,
        cols,
        rows,
        cam.x,
        cam.y,
        viewW,
        viewH,
        scale,
        margin,
      );
      if (!initialEagerDoneRef.current) {
        initialEagerDoneRef.current = true;
        for (const card of next) {
          // Apex + first ring decode during the preloader/center fade so the
          // radial wave does not paint blank tiles. Outer rings stay lazy.
          const gx = Math.round(card.worldX / CELL_W);
          const gy = Math.round(card.worldY / CELL_H);
          if (Math.max(Math.abs(gx), Math.abs(gy)) <= INTRO_EAGER_RING) {
            card.eager = true;
          }
        }
      }
      const key = next.map((c) => `${c.key}:${c.eager ? 1 : 0}`).join("|");
      // Always skip identical sets — force only bypasses the bucket gate above.
      if (key === visibleKeyRef.current) return;
      visibleKeyRef.current = key;
      const nextPluses = collectPluses(cam.x, cam.y, viewW, viewH, scale);
      const shrink =
        shrinkPoolOnceRef.current ||
        (introDoneRef.current && force);
      if (shrink) shrinkPoolOnceRef.current = false;
      setVisibleCards((prev) => assignSlots(prev, next, { shrink }));
      setPluses((prev) => assignSlots(prev, nextPluses, { shrink }));
    },
    [cols, images, rows],
  );

  const paintCamera = useCallback(() => {
    const scaler = scalerRef.current;
    const world = worldRef.current;
    if (!scaler || !world) return;

    const cam = camRef.current;
    const scale = Math.max(scrollScaleRef.current, 0.2);
    // Inline transforms — avoid inherited CSS custom properties that force
    // style recalc across every mounted card while zoom eases.
    const domScale = scale / LAYOUT_K;
    const { w: viewW, h: viewH } = viewportRef.current;
    // Keep the scaler's layout fixed. Expanding width/height to compensate for
    // this scale invalidated layout on every intro frame. Offset the centered
    // transform so world origin remains at the viewport's top-left, as it was
    // with the inverse-sized scaler.
    const offsetX = -viewW + (viewW * domScale) / 2;
    const offsetY = -viewH + (viewH * domScale) / 2;
    // z is scaled by 1 / LAYOUT_K too so card tilt depth matches world units.
    scaler.style.transform = `translate3d(${offsetX.toFixed(2)}px, ${offsetY.toFixed(2)}px, 0) scale3d(${domScale}, ${domScale}, ${1 / LAYOUT_K})`;
    world.style.transform = `translate3d(${-cam.x * LAYOUT_K}px, ${-cam.y * LAYOUT_K}px, 0)`;
  }, []);

  const paintCards = useCallback(() => {
    if (reduceMotionRef.current) {
      for (const entry of cardElsRef.current.values()) {
        if (entry.visual && entry.lastTransform) {
          entry.visual.style.transform = "";
          entry.lastTransform = "";
        }
      }
      return;
    }

    const cam = camRef.current;
    const scale = Math.max(scrollScaleRef.current, 0.2);
    const { w: viewW, h: viewH } = viewportRef.current;
    // Optical center in world space (matches scaler geometry).
    const worldMidX = viewW / (2 * scale);
    const worldMidY = viewH / (2 * scale);
    const radius = Math.max(
      GLOBE_RADIUS_MIN,
      Math.hypot(viewW, viewH) * GLOBE_RADIUS_DIAG,
    );

    for (const entry of cardElsRef.current.values()) {
      // Parked nodes stay in the slot pool — skip their globe writes.
      if (entry.root.style.visibility === "hidden") continue;

      const wx = entry.worldX;
      const wy = entry.worldY;

      // Pure math — never read layout (getBoundingClientRect) on the hot path.
      const cx = (wx - cam.x + CARD_W / 2 - worldMidX) * scale;
      const cy = (wy - cam.y + CARD_H / 2 - worldMidY) * scale;

      const lon = Math.max(
        -GLOBE_ANG_MAX,
        Math.min(GLOBE_ANG_MAX, Math.atan2(cx, radius)),
      );
      const lat = Math.max(
        -GLOBE_ANG_MAX,
        Math.min(GLOBE_ANG_MAX, Math.atan2(cy, radius)),
      );
      const rotY = -lon * GLOBE_ROT_SOFT;
      const rotX = lat * GLOBE_ROT_SOFT;
      const ang = Math.hypot(lon, lat);
      const translateZ = radius * (1 - Math.cos(ang));
      const cardScale = 1 - Math.min(0.12, ang * 0.08);

      const transform =
        `translateZ(${(translateZ * LAYOUT_K).toFixed(1)}px) ` +
        `rotateY(${rotY.toFixed(3)}rad) rotateX(${rotX.toFixed(3)}rad) ` +
        `scale(${cardScale.toFixed(3)})`;
      // Depth order comes from the shared preserve-3d context. Per-frame
      // z-index writes forced WebKit to rebuild its layer tree every frame.
      if (
        entry.visual &&
        (transform !== entry.lastTransform ||
          entry.visual.style.transform !== transform)
      ) {
        entry.visual.style.transform = transform;
        entry.lastTransform = transform;
      }
    }
  }, []);

  const paintSettled = useCallback((opts?: { cardsEvery?: number }) => {
    paintCamera();
    // Camera every frame; card globe on a cadence while zoom/scale is busy.
    const every = opts?.cardsEvery;
    if (every && every > 1) {
      scaleCardPaintTickRef.current += 1;
      if (scaleCardPaintTickRef.current % every !== 0) return;
    } else if (introZoomingRef.current) {
      introCardPaintTickRef.current += 1;
      if (introCardPaintTickRef.current % INTRO_CARD_PAINT_EVERY !== 0) {
        return;
      }
    }
    paintCards();
  }, [paintCamera, paintCards]);

  const clearIdleReturnStyles = useCallback(() => {
    const stage = stageRef.current;
    idleReturnTlRef.current?.kill();
    idleReturnTlRef.current = null;
    if (!stage) return;
    const cards = stage.querySelectorAll<HTMLElement>(".sb-world-card");
    const fades = stage.querySelectorAll<HTMLElement>(
      ".sb-world-card__visual, .sb-world-card__meta, .sb-world-plus",
    );
    gsap.killTweensOf([...cards, ...fades]);
    // Card roots own the shuffle pose. Visual transforms belong to the globe
    // paint cache — clearing them leaves lastTransform stale and the field
    // snaps back to the intro landing on the next forced paint.
    gsap.set(cards, { clearProps: "transform" });
    gsap.set(fades, { clearProps: "opacity" });
    stage.removeAttribute("data-returning");
    stage.removeAttribute("data-return-swap");
  }, []);

  const seatLanding = useCallback(() => {
    const { w, h } = viewportRef.current;
    if (w <= 0 || h <= 0) return;
    scrollScaleRef.current = SCALE_IDLE;
    scrollActivityRef.current = 0;
    userScrolledRef.current = false;
    velRef.current.x = 0;
    velRef.current.y = 0;
    const next = camToCenterFocus(
      APEX_CARD_CENTER.x,
      APEX_CARD_CENTER.y,
      w,
      h,
      SCALE_IDLE,
    );
    camRef.current.x = next.x;
    camRef.current.y = next.y;
  }, []);

  const collectReturnTargets = useCallback(() => {
    const cards: HTMLElement[] = [];
    const fades: HTMLElement[] = [];
    for (const entry of cardElsRef.current.values()) {
      if (entry.root.style.visibility === "hidden") continue;
      cards.push(entry.root);
      if (entry.visual) fades.push(entry.visual);
      const meta = entry.root.querySelector<HTMLElement>(".sb-world-card__meta");
      if (meta) fades.push(meta);
    }
    const stage = stageRef.current;
    const pluses = stage
      ? [...stage.querySelectorAll<HTMLElement>(".sb-world-plus")].filter(
          (el) => el.style.visibility !== "hidden",
        )
      : [];
    return { cards, fades, pluses };
  }, []);

  const freezeMotion = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    idleReturnGenRef.current += 1;
    idleReturnActiveRef.current = false;
    clearIdleReturnStyles();
    touchPanningRef.current = false;
    velRef.current.x = 0;
    velRef.current.y = 0;
    idleSnapQuietSinceRef.current = 0;
    setMoving(false);
    // Hold the current zoom frame — animating scale under the lightbox blur
    // makes backdrop-filter shimmer.
    paintSettled();
  }, [clearIdleReturnStyles, paintSettled, setMoving]);

  const scheduleRef = useRef<() => void>(() => {});

  const startIdleReturn = useCallback(() => {
    if (idleReturnActiveRef.current) return;
    const { w, h } = viewportRef.current;
    if (w <= 0 || h <= 0) return;

    const target = camToCenterFocus(
      APEX_CARD_CENTER.x,
      APEX_CARD_CENTER.y,
      w,
      h,
      SCALE_IDLE,
    );
    const dist = Math.hypot(
      target.x - camRef.current.x,
      target.y - camRef.current.y,
    );
    if (dist <= IDLE_SNAP_POS_EPS) {
      seatLanding();
      paintSettled();
      return;
    }

    if (reduceMotionRef.current) {
      seatLanding();
      syncVisible(true);
      paintSettled();
      return;
    }

    idleReturnActiveRef.current = true;
    const gen = ++idleReturnGenRef.current;
    const stage = stageRef.current;
    stage?.setAttribute("data-returning", "1");
    setMoving(true);

    const play = (timeline: gsap.core.Timeline) =>
      new Promise<void>((resolve) => {
        idleReturnTlRef.current = timeline;
        timeline.eventCallback("onComplete", () => resolve());
        timeline.eventCallback("onInterrupt", () => resolve());
      });

    const finish = () => {
      if (idleReturnGenRef.current !== gen) return;
      // Drop the moving flag first so idle dim is already the CSS end state
      // when inline opacities are cleared. Otherwise every card flashes full
      // brightness, then dims — a second reset after the shuffle-fade.
      setMoving(false);
      clearIdleReturnStyles();
      idleReturnActiveRef.current = false;
      paintSettled();
    };

    void (async () => {
      const outgoing = collectReturnTargets();
      const out = gsap.timeline();
      if (outgoing.cards.length) {
        out.to(
          outgoing.cards,
          {
            x: () => gsap.utils.random(-16, 16),
            y: () => gsap.utils.random(-10, 26),
            rotation: () => gsap.utils.random(-8, 8),
            duration: IDLE_RETURN_OUT_S,
            ease: "power2.in",
            stagger: { each: IDLE_RETURN_OUT_STAGGER_S, from: "random" },
          },
          0,
        );
      }
      const outFades = [...outgoing.fades, ...outgoing.pluses];
      if (outFades.length) {
        out.to(
          outFades,
          {
            opacity: 0,
            duration: IDLE_RETURN_OUT_S * 0.82,
            ease: "sine.in",
            stagger: { each: IDLE_RETURN_OUT_STAGGER_S, from: "random" },
          },
          0,
        );
      }
      await play(out);
      if (idleReturnGenRef.current !== gen) return;

      // Hide the field while the camera jumps, otherwise recycled cards flash
      // the landing layout at full opacity before the shuffle-in starts.
      stage?.setAttribute("data-return-swap", "1");
      const outNodes = [...outgoing.fades, ...outgoing.pluses];
      if (outNodes.length) gsap.set(outNodes, { opacity: 0 });
      for (let i = 0; i < 8; i += 1) {
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve());
        });
        if (idleReturnGenRef.current !== gen) return;
        const stillVisible = outNodes.some(
          (el) => Number(getComputedStyle(el).opacity) > 0.02,
        );
        if (!stillVisible) break;
      }
      if (idleReturnGenRef.current !== gen) return;

      gsap.set(outgoing.cards, { clearProps: "transform" });
      seatLanding();
      syncVisible(true);
      paintSettled();

      for (let i = 0; i < 12; i += 1) {
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve());
        });
        if (idleReturnGenRef.current !== gen) return;
        const apex = stage?.querySelector(
          '.sb-world-card[data-apex="1"] .sb-world-card__visual',
        );
        if (apex) break;
      }
      if (idleReturnGenRef.current !== gen) return;

      const incoming = collectReturnTargets();
      gsap.set(incoming.cards, {
        x: () => gsap.utils.random(-18, 18),
        y: () => gsap.utils.random(16, 34),
        rotation: () => gsap.utils.random(-9, 9),
      });
      const inFades = [...incoming.fades, ...incoming.pluses];
      if (inFades.length) gsap.set(inFades, { opacity: 0 });
      stage?.removeAttribute("data-return-swap");

      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, IDLE_RETURN_HOLD_S * 1000);
      });
      if (idleReturnGenRef.current !== gen) return;

      const inn = gsap.timeline();
      if (incoming.cards.length) {
        inn.to(
          incoming.cards,
          {
            x: 0,
            y: 0,
            rotation: 0,
            duration: IDLE_RETURN_IN_S,
            ease: "power3.out",
            stagger: { each: IDLE_RETURN_IN_STAGGER_S, from: "random" },
          },
          0,
        );
      }
      if (incoming.fades.length) {
        inn.to(
          incoming.fades,
          {
            opacity: (_i, el) =>
              (el as HTMLElement).closest(".sb-world-card")?.getAttribute(
                "data-apex",
              ) === "1"
                ? 1
                : 0.16,
            duration: IDLE_RETURN_IN_S * 0.9,
            ease: "sine.out",
            stagger: { each: IDLE_RETURN_IN_STAGGER_S, from: "random" },
          },
          0,
        );
      }
      if (incoming.pluses.length) {
        inn.to(
          incoming.pluses,
          {
            opacity: 0.16,
            duration: IDLE_RETURN_IN_S * 0.9,
            ease: "sine.out",
            stagger: { each: IDLE_RETURN_IN_STAGGER_S, from: "random" },
          },
          0,
        );
      }
      await play(inn);
      finish();
    })();
  }, [
    clearIdleReturnStyles,
    collectReturnTargets,
    paintSettled,
    seatLanding,
    setMoving,
    syncVisible,
  ]);

  const schedule = useCallback(() => {
    if (!enabledRef.current || !introDoneRef.current) return;
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      // Lightbox may have frozen mid-frame — never keep coasting under the blur.
      if (!introDoneRef.current || !enabledRef.current) {
        paintSettled();
        return;
      }
      if (idleReturnActiveRef.current) {
        paintSettled();
        return;
      }

      const v = velRef.current;
      const mobileFeel = mobileFeelRef.current;
      const velDecay = mobileFeel ? MOBILE_VEL_DECAY : DESKTOP_VEL_DECAY;
      const { w: viewW, h: viewH } = viewportRef.current;
      let keepGoing = false;
      // Finger-down pans directly; coast only after release.
      if (
        !touchPanningRef.current &&
        !reduceMotionRef.current &&
        (Math.abs(v.x) > IDLE_SNAP_VEL_EPS || Math.abs(v.y) > IDLE_SNAP_VEL_EPS)
      ) {
        camRef.current.x += v.x;
        camRef.current.y += v.y;
        v.x *= velDecay;
        v.y *= velDecay;
        keepGoing = true;
      } else if (!touchPanningRef.current) {
        v.x = 0;
        v.y = 0;
      }

      const speed = Math.hypot(v.x, v.y);
      if (userScrolledRef.current && !reduceMotionRef.current) {
        const recentlyInput =
          performance.now() - lastInputAtRef.current < INPUT_HOLD_MS;
        const activityTarget =
          touchPanningRef.current ||
          recentlyInput ||
          speed > SCROLL_ACTIVE_EPS
            ? 1
            : 0;
        const activityEase =
          activityTarget > scrollActivityRef.current
            ? mobileFeel
              ? MOBILE_ACTIVITY_ATTACK
              : ACTIVITY_ATTACK
            : mobileFeel
              ? MOBILE_ACTIVITY_RELEASE
              : ACTIVITY_RELEASE;
        scrollActivityRef.current +=
          (activityTarget - scrollActivityRef.current) * activityEase;
        const targetScale =
          SCALE_IDLE - scrollActivityRef.current * (SCALE_IDLE - SCALE_MIN);
        const zoomingOut = targetScale < scrollScaleRef.current - 0.0005;
        const scaleEase = zoomingOut
          ? mobileFeel
            ? MOBILE_SCALE_ZOOM_OUT_EASE
            : SCALE_ZOOM_OUT_EASE
          : mobileFeel
            ? MOBILE_SCALE_RESET_EASE
            : SCALE_RESET_EASE;
        const prevScale = scrollScaleRef.current;
        let nextScale = prevScale + (targetScale - prevScale) * scaleEase;
        // Lock idle only after activity has drained and scale is imperceptibly
        // close — never while zooming out, and never with a large jump.
        if (
          !zoomingOut &&
          activityTarget === 0 &&
          scrollActivityRef.current < 0.002 &&
          Math.abs(nextScale - SCALE_IDLE) < SCALE_SNAP_EPS
        ) {
          nextScale = SCALE_IDLE;
          scrollActivityRef.current = 0;
        }
        // Keep the same world point under the crosshair while zoom changes.
        if (viewW > 0 && viewH > 0 && Math.abs(nextScale - prevScale) > 1e-6) {
          const focus = focusFromCam(
            camRef.current.x,
            camRef.current.y,
            viewW,
            viewH,
            prevScale,
          );
          const nextCam = camToCenterFocus(
            focus.x,
            focus.y,
            viewW,
            viewH,
            nextScale,
          );
          camRef.current.x = nextCam.x;
          camRef.current.y = nextCam.y;
        }
        scrollScaleRef.current = nextScale;
      } else {
        scrollActivityRef.current = 0;
        const prevScale = scrollScaleRef.current;
        if (
          viewW > 0 &&
          viewH > 0 &&
          Math.abs(prevScale - SCALE_IDLE) > 1e-6
        ) {
          const focus = focusFromCam(
            camRef.current.x,
            camRef.current.y,
            viewW,
            viewH,
            prevScale,
          );
          const nextCam = camToCenterFocus(
            focus.x,
            focus.y,
            viewW,
            viewH,
            SCALE_IDLE,
          );
          camRef.current.x = nextCam.x;
          camRef.current.y = nextCam.y;
        }
        scrollScaleRef.current = SCALE_IDLE;
      }

      // Keep RAF while coasting, zoom settling, or mid trackpad burst.
      const now = performance.now();
      const inputHeld = now - lastInputAtRef.current < INPUT_HOLD_MS;
      const scaleSettling =
        Math.abs(scrollScaleRef.current - SCALE_IDLE) > SCALE_SNAP_EPS;
      const quietMs = mobileFeel
        ? MOBILE_IDLE_SNAP_QUIET_MS
        : IDLE_SNAP_QUIET_MS;
      // Snap only after a sustained quiet stretch — never between swipe ticks
      // or while zoom is still easing back from an active pan.
      const idleCandidate =
        introDoneRef.current &&
        !touchPanningRef.current &&
        !inputHeld &&
        speed <= IDLE_SNAP_VEL_EPS &&
        scrollActivityRef.current < IDLE_SNAP_ACTIVITY_EPS &&
        !scaleSettling &&
        viewW > 0 &&
        viewH > 0;

      if (!idleCandidate) {
        idleSnapQuietSinceRef.current = 0;
      } else if (idleSnapQuietSinceRef.current === 0) {
        idleSnapQuietSinceRef.current = now;
      }

      const idleConfirmed =
        idleCandidate &&
        idleSnapQuietSinceRef.current > 0 &&
        now - idleSnapQuietSinceRef.current >= quietMs;

      if (idleConfirmed) {
        const targetCam = camToCenterFocus(
          APEX_CARD_CENTER.x,
          APEX_CARD_CENTER.y,
          viewW,
          viewH,
          SCALE_IDLE,
        );
        const dist = Math.hypot(
          targetCam.x - camRef.current.x,
          targetCam.y - camRef.current.y,
        );
        if (dist > IDLE_SNAP_POS_EPS) {
          startIdleReturn();
          return;
        }
        if (dist > 1e-3) {
          camRef.current.x = targetCam.x;
          camRef.current.y = targetCam.y;
        }
      } else if (idleCandidate) {
        // Hold RAF through the quiet wait so the return can start without a gap.
        keepGoing = true;
      }

      if (
        userScrolledRef.current &&
        (inputHeld ||
          scaleSettling ||
          scrollActivityRef.current > 0.001 ||
          Math.abs(v.x) > IDLE_SNAP_VEL_EPS ||
          Math.abs(v.y) > IDLE_SNAP_VEL_EPS)
      ) {
        keepGoing = true;
      }

      setMoving(keepGoing || touchPanningRef.current);
      paintSettled({
        cardsEvery:
          scaleSettling && !touchPanningRef.current
            ? SCALE_CARD_PAINT_EVERY
            : undefined,
      });
      // Remount tiles after paint so this frame stays light.
      syncVisible();
      if (keepGoing && enabledRef.current) scheduleRef.current();
      else setMoving(false);
    });
  }, [paintSettled, setMoving, startIdleReturn, syncVisible]);

  useEffect(() => {
    scheduleRef.current = schedule;
  }, [schedule]);

  useEffect(() => {
    onIntroCompleteRef.current = onIntroComplete;
  }, [onIntroComplete]);

  useLayoutEffect(() => {
    reduceMotionRef.current = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const mobileFeelMq = window.matchMedia(MOBILE_FEEL_MQ);
    const syncMobileFeel = () => {
      mobileFeelRef.current = mobileFeelMq.matches;
    };
    syncMobileFeel();
    mobileFeelMq.addEventListener("change", syncMobileFeel);

    const stage = stageRef.current;
    if (!stage) {
      return () => mobileFeelMq.removeEventListener("change", syncMobileFeel);
    }

    const measure = () => {
      const r = stage.getBoundingClientRect();
      viewportRef.current = { w: r.width, h: r.height };
      // Seat the first tile at the globe apex (viewport center).
      if (camRef.current.x === 0 && camRef.current.y === 0) {
        const next = camToCenterFocus(
          CARD_W * 0.5,
          CARD_H * 0.5,
          r.width,
          r.height,
          scrollScaleRef.current,
        );
        camRef.current.x = next.x;
        camRef.current.y = next.y;
      }
      syncVisible(true);
      paintSettled();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    return () => {
      mobileFeelMq.removeEventListener("change", syncMobileFeel);
      ro.disconnect();
    };
  }, [paintSettled, syncVisible]);

  const paintSettledRef = useRef(paintSettled);
  const syncVisibleRef = useRef(syncVisible);
  useLayoutEffect(() => {
    paintSettledRef.current = paintSettled;
    syncVisibleRef.current = syncVisible;
  }, [paintSettled, syncVisible]);

  useLayoutEffect(() => {
    introTimelineRef.current?.kill();
    introTimelineRef.current = null;

    const stage = stageRef.current;

    const seatApexAtScale = (scale: number) => {
      const { w, h } = viewportRef.current;
      if (w <= 0 || h <= 0) return;
      const next = camToCenterFocus(CARD_W * 0.5, CARD_H * 0.5, w, h, scale);
      camRef.current.x = next.x;
      camRef.current.y = next.y;
    };

    const revealAllInline = () => {
      if (!stage) return;
      const nodes = stage.querySelectorAll<HTMLElement>(
        ".sb-world-card__visual, .sb-world-card__meta, .sb-world-plus",
      );
      gsap.set(nodes, { clearProps: "opacity" });
      gsap.set(stage, { autoAlpha: 1, clearProps: "filter" });
    };

    const finishIntro = () => {
      introDoneRef.current = true;
      introStartedRef.current = true;
      introZoomingRef.current = false;
      introCollectScaleRef.current = null;
      userScrolledRef.current = false;
      scrollActivityRef.current = 0;
      scrollScaleRef.current = SCALE_IDLE;
      velRef.current.x = 0;
      velRef.current.y = 0;
      seatApexAtScale(SCALE_IDLE);
      // Flip the attribute before clearing inline opacity so the CSS
      // [data-intro=running] hide rule cannot flash the frames off again.
      if (stage) {
        stage.setAttribute("data-intro", "done");
        stage.removeAttribute("data-moving");
      }
      revealAllInline();
      // Drop the wide intro slot pool down to the idle frustum.
      shrinkPoolOnceRef.current = true;
      syncVisibleRef.current(true);
      // introZooming cleared above — full camera + card globe paint.
      paintSettledRef.current();
      setIntroDone(true);
      onIntroCompleteRef.current?.();
    };

    // Already finished once — parent flipping animateIntro off must not replay.
    if (introDoneRef.current && !animateIntro) {
      introCollectScaleRef.current = null;
      scrollScaleRef.current = SCALE_IDLE;
      seatApexAtScale(SCALE_IDLE);
      syncVisibleRef.current(true);
      paintSettledRef.current();
      finishIntro();
      return;
    }

    if (!animateIntro || reduceMotionRef.current || !images.length || !stage) {
      introCollectScaleRef.current = null;
      scrollScaleRef.current = SCALE_IDLE;
      seatApexAtScale(SCALE_IDLE);
      syncVisibleRef.current(true);
      paintSettledRef.current();
      finishIntro();
      return;
    }

    introDoneRef.current = false;
    introStartedRef.current = false;
    introCollectScaleRef.current = INTRO_SCALE_START;
    scrollScaleRef.current = INTRO_SCALE_START;
    seatApexAtScale(INTRO_SCALE_START);
    setIntroDone(false);
    // Stage stays visible; cards hide via CSS [data-intro=running] until GSAP takes over.
    gsap.set(stage, { autoAlpha: 1, clearProps: "filter" });
    syncVisibleRef.current(true);
    paintSettledRef.current();

    let cancelled = false;
    let finished = false;
    const complete = () => {
      if (finished || cancelled) return;
      finished = true;
      finishIntro();
    };

    const safetyMs =
      (INTRO_CENTER_DELAY_S +
        INTRO_CENTER_FADE_S +
        INTRO_WAVE_PAUSE_S +
        INTRO_WAVE_DURATION_S +
        INTRO_ITEM_FADE_S +
        INTRO_RING_JITTER_S +
        INTRO_ZOOM_PAUSE_S +
        INTRO_ZOOM_S +
        INTRO_SAFETY_PAD_S) *
      1000;
    const safety = window.setTimeout(complete, Math.ceil(safetyMs));

    const runRadialIntro = async () => {
      // Wait for React to commit the intro frustum.
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      if (cancelled || !stageRef.current) return;

      // Re-assert far zoom-out seating after measure/sync races.
      scrollScaleRef.current = INTRO_SCALE_START;
      seatApexAtScale(INTRO_SCALE_START);
      paintSettledRef.current();

      const liveCards = [...cardElsRef.current.entries()].filter(([, entry]) => {
        if (entry.root.style.visibility === "hidden") return false;
        return Number.isFinite(Number(entry.root.dataset.worldX));
      });
      if (!liveCards.length) {
        complete();
        return;
      }

      const originX = CARD_W * 0.5;
      const originY = CARD_H * 0.5;

      type IntroTarget = {
        key: string;
        nodes: HTMLElement[];
        dist: number;
        isCenter: boolean;
        img: HTMLImageElement | null;
      };

      const targets: IntroTarget[] = liveCards.map(([key, entry]) => {
        const wx = Number(entry.root.dataset.worldX);
        const wy = Number(entry.root.dataset.worldY);
        const cx = wx + CARD_W * 0.5;
        const cy = wy + CARD_H * 0.5;
        const dist = Math.hypot(cx - originX, cy - originY);
        const nodes: HTMLElement[] = [];
        if (entry.visual) nodes.push(entry.visual);
        const meta = entry.root.querySelector<HTMLElement>(".sb-world-card__meta");
        if (meta) nodes.push(meta);
        return {
          key,
          nodes,
          dist,
          isCenter: wx === 0 && wy === 0,
          img: entry.root.querySelector("img"),
        };
      });

      const plusNodes = [
        ...stageRef.current.querySelectorAll<HTMLElement>(".sb-world-plus"),
      ].filter((el) => el.style.visibility !== "hidden");
      for (const plus of plusNodes) {
        const left = Number.parseFloat(plus.style.left) || 0;
        const top = Number.parseFloat(plus.style.top) || 0;
        const wx = left / LAYOUT_K;
        const wy = top / LAYOUT_K;
        const dist = Math.hypot(wx - originX, wy - originY);
        targets.push({
          key: `plus:${left}:${top}`,
          nodes: [plus],
          dist,
          isCenter: false,
          img: null,
        });
      }

      const maxDist = Math.max(
        ...targets.map((t) => t.dist),
        CELL_W,
      );

      const center = targets.find((t) => t.isCenter) ?? targets[0]!;
      await whenImageReady(center.img);
      if (cancelled) return;
      // Kick ring/outer decodes during the center fade — do not await, so the
      // timeline stays on the designed beat while bits land ahead of the wave.
      for (const target of targets) {
        if (target.isCenter || !target.img) continue;
        void whenImageReady(target.img);
      }

      introStartedRef.current = true;
      const allNodes = targets.flatMap((t) => t.nodes);
      gsap.set(allNodes, { opacity: 0 });

      // One staggered tween for the radial wave — avoids N orphan gsap.to
      // callbacks fighting the zoom paint on the same frames.
      const waveNodes: HTMLElement[] = [];
      const waveDelays: number[] = [];
      for (const target of targets) {
        if (target.isCenter || !target.nodes.length) continue;
        const normalized = Math.min(1, target.dist / maxDist);
        const delay =
          normalized * INTRO_WAVE_DURATION_S +
          introJitter01(target.key) * INTRO_RING_JITTER_S;
        for (const node of target.nodes) {
          waveNodes.push(node);
          waveDelays.push(delay);
        }
      }

      const zoomProxy = { scale: INTRO_SCALE_START };
      const tl = gsap.timeline({
        defaults: { ease: "power2.out" },
        onComplete: complete,
      });
      introTimelineRef.current = tl;

      if (center.nodes.length) {
        tl.to(
          center.nodes,
          { opacity: 1, duration: INTRO_CENTER_FADE_S, ease: "sine.out" },
          INTRO_CENTER_DELAY_S,
        );
      }

      // Full radial reveal first; zoom starts after the last ring has faded in.
      const waveAt =
        INTRO_CENTER_DELAY_S + INTRO_CENTER_FADE_S + INTRO_WAVE_PAUSE_S;
      const waveTail =
        waveAt +
        INTRO_WAVE_DURATION_S +
        INTRO_ITEM_FADE_S +
        INTRO_RING_JITTER_S;
      const zoomAt = waveTail + INTRO_ZOOM_PAUSE_S;

      if (waveNodes.length) {
        tl.to(
          waveNodes,
          {
            opacity: 1,
            duration: INTRO_ITEM_FADE_S,
            ease: "sine.out",
            stagger: (i) => waveDelays[i] ?? 0,
          },
          waveAt,
        );
      }

      // Camera ease after the field is fully revealed.
      // Coalesce paints to one rAF so GSAP catch-up ticks can't stack work.
      tl.to(
        zoomProxy,
        {
          scale: SCALE_IDLE,
          duration: INTRO_ZOOM_S,
          ease: "power2.inOut",
          onStart: () => {
            introZoomingRef.current = true;
            introCardPaintTickRef.current = 0;
            stageRef.current?.setAttribute("data-moving", "1");
          },
          onUpdate: () => {
            if (cancelled) return;
            scrollScaleRef.current = zoomProxy.scale;
            seatApexAtScale(zoomProxy.scale);
            if (introPaintRafRef.current) return;
            introPaintRafRef.current = requestAnimationFrame(() => {
              introPaintRafRef.current = 0;
              if (cancelled) return;
              paintSettledRef.current();
            });
          },
          onComplete: () => {
            introZoomingRef.current = false;
            stageRef.current?.removeAttribute("data-moving");
            if (introPaintRafRef.current) {
              cancelAnimationFrame(introPaintRafRef.current);
              introPaintRafRef.current = 0;
            }
            if (cancelled) return;
            scrollScaleRef.current = SCALE_IDLE;
            seatApexAtScale(SCALE_IDLE);
            paintSettledRef.current();
          },
        },
        zoomAt,
      );

      // Hold until the zoom settles (reveal already finished before zoomAt).
      tl.to({}, { duration: 0.01 }, zoomAt + INTRO_ZOOM_S);
    };

    void runRadialIntro();

    return () => {
      cancelled = true;
      window.clearTimeout(safety);
      if (introPaintRafRef.current) {
        cancelAnimationFrame(introPaintRafRef.current);
        introPaintRafRef.current = 0;
      }
      introZoomingRef.current = false;
      introTimelineRef.current?.kill();
      introTimelineRef.current = null;
    };
  }, [animateIntro, images.length]);

  useLayoutEffect(() => {
    if (!introDone) return;
    paintSettled();
  }, [introDone, paintSettled, visibleCards]);

  // Freeze pan/zoom the instant the lightbox owns the page so the blur overlay
  // samples a still grid (including mid zoom-in / zoom-out opens).
  useLayoutEffect(() => {
    enabledRef.current = enabled;
    if (!enabled) {
      freezeMotion();
      return;
    }
    // After close: resume settle toward idle zoom if we were mid-scale.
    if (introDoneRef.current) schedule();
  }, [enabled, freezeMotion, schedule]);

  useEffect(() => {
    if (!interactionEnabled) return;
    const stage = stageRef.current;
    if (!stage) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (!enabledRef.current || idleReturnActiveRef.current) return;
      const feelGain = mobileFeelRef.current ? MOBILE_PAN_GAIN : WHEEL_PAN_GAIN;
      const invScale = 1 / Math.max(scrollScaleRef.current, 0.2);
      const dx = event.deltaX * feelGain * invScale;
      const dy = event.deltaY * feelGain * invScale;
      if (!dx && !dy) return;
      userScrolledRef.current = true;
      lastInputAtRef.current = performance.now();
      // Wake zoom immediately when leaving rest — avoids sticky first-tick lag.
      if (scrollActivityRef.current < ACTIVITY_RESTART) {
        scrollActivityRef.current = ACTIVITY_RESTART;
      }
      camRef.current.x += dx;
      camRef.current.y += dy;
      velRef.current.x = dx * (mobileFeelRef.current ? 0.42 : 0.3);
      velRef.current.y = dy * (mobileFeelRef.current ? 0.42 : 0.3);
      // Paint now (cheap math path) so rest→scroll never waits a blank frame.
      paintSettled();
      schedule();
    };

    // Touch/pen pan only — never mouse drag. Desktop pans with wheel/trackpad.
    const PAN_THRESHOLD_PX = mobileFeelRef.current ? 4 : 8;
    let pointerId: number | null = null;
    let panning = false;
    let lastX = 0;
    let lastY = 0;
    let startX = 0;
    let startY = 0;
    let suppressClick: ((event: Event) => void) | null = null;

    const clearClickSuppress = () => {
      if (!suppressClick) return;
      stage.removeEventListener("click", suppressClick, true);
      suppressClick = null;
    };

    const endPointer = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      const wasPanning = panning;
      pointerId = null;
      panning = false;
      touchPanningRef.current = false;
      try {
        if (stage.hasPointerCapture(event.pointerId)) {
          stage.releasePointerCapture(event.pointerId);
        }
      } catch {
        /* ignore */
      }
      if (!wasPanning) return;
      // Slight flick boost on mobile so a short swipe still coasts.
      if (mobileFeelRef.current) {
        velRef.current.x *= 1.25;
        velRef.current.y *= 1.25;
      }
      schedule();
      // Pan started on a card button — block the synthetic click that would open it.
      clearClickSuppress();
      suppressClick = (clickEvent: Event) => {
        clickEvent.preventDefault();
        clickEvent.stopPropagation();
        clearClickSuppress();
      };
      stage.addEventListener("click", suppressClick, true);
      window.setTimeout(clearClickSuppress, 50);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (pointerId !== null || idleReturnActiveRef.current) return;
      // Mouse = scroll/trackpad only. Touch/pen = finger pan.
      if (event.pointerType === "mouse") return;
      if (event.button !== 0 && event.button !== -1) return;
      pointerId = event.pointerId;
      panning = false;
      touchPanningRef.current = false;
      // Kill residual coast so the new swipe starts clean.
      velRef.current.x = 0;
      velRef.current.y = 0;
      lastX = event.clientX;
      lastY = event.clientY;
      startX = event.clientX;
      startY = event.clientY;
      clearClickSuppress();
      try {
        stage.setPointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      const rawDx = event.clientX - lastX;
      const rawDy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      if (!panning) {
        if (
          Math.hypot(event.clientX - startX, event.clientY - startY) <
          PAN_THRESHOLD_PX
        ) {
          return;
        }
        panning = true;
        touchPanningRef.current = true;
        userScrolledRef.current = true;
        lastInputAtRef.current = performance.now();
        // Jump activity so zoom-out starts immediately on touch pans.
        scrollActivityRef.current = Math.max(
          scrollActivityRef.current,
          mobileFeelRef.current ? 0.75 : ACTIVITY_RESTART,
        );
      }
      event.preventDefault();
      if (!enabledRef.current) return;
      const mobileFeel = mobileFeelRef.current;
      const gain = mobileFeel ? MOBILE_PAN_GAIN : WHEEL_PAN_GAIN;
      const invScale = 1 / Math.max(scrollScaleRef.current, 0.2);
      const dx = rawDx * gain * invScale;
      const dy = rawDy * gain * invScale;
      lastInputAtRef.current = performance.now();
      // Finger moves content with the pan (camera opposite the pointer delta).
      camRef.current.x -= dx;
      camRef.current.y -= dy;
      // EMA velocity so release inertia matches the swipe without frame spikes.
      const velGain = mobileFeel ? MOBILE_DRAG_VEL : DESKTOP_DRAG_VEL;
      const blend = mobileFeel ? 0.35 : 0.5;
      velRef.current.x = velRef.current.x * (1 - blend) + -dx * velGain * blend;
      velRef.current.y = velRef.current.y * (1 - blend) + -dy * velGain * blend;
      paintSettled();
      schedule();
    };

    stage.addEventListener("wheel", onWheel, { passive: false });
    stage.addEventListener("pointerdown", onPointerDown);
    stage.addEventListener("pointermove", onPointerMove, { passive: false });
    stage.addEventListener("pointerup", endPointer);
    stage.addEventListener("pointercancel", endPointer);
    return () => {
      clearClickSuppress();
      if (pointerId !== null) {
        try {
          if (stage.hasPointerCapture(pointerId)) {
            stage.releasePointerCapture(pointerId);
          }
        } catch {
          /* ignore */
        }
        pointerId = null;
      }
      panning = false;
      touchPanningRef.current = false;
      stage.removeEventListener("wheel", onWheel);
      stage.removeEventListener("pointerdown", onPointerDown);
      stage.removeEventListener("pointermove", onPointerMove);
      stage.removeEventListener("pointerup", endPointer);
      stage.removeEventListener("pointercancel", endPointer);
    };
  }, [interactionEnabled, paintSettled, schedule]);

  // Tab order follows DOM slots, so keyboard focus can land on a mounted card
  // outside the frame; pan that card to the centre so focus stays visible.
  useEffect(() => {
    if (!interactionEnabled) return;
    const stage = stageRef.current;
    if (!stage) return;

    const onFocusIn = (event: FocusEvent) => {
      const hit = event.target;
      if (
        !enabledRef.current ||
        !(hit instanceof HTMLElement) ||
        !hit.matches(".sb-world-card__hit:focus-visible")
      ) {
        return;
      }
      // The browser scrolls the clipped stage to reveal focus; undo it before measuring.
      stage.scrollLeft = 0;
      stage.scrollTop = 0;
      const view = stage.getBoundingClientRect();
      const rect = hit.getBoundingClientRect();
      const margin = 16;
      if (
        rect.left >= view.left + margin &&
        rect.right <= view.right - margin &&
        rect.top >= view.top + margin &&
        rect.bottom <= view.bottom - margin
      ) {
        return;
      }
      // Screen px → camera units: the world moves `cam * scale` px on screen.
      const scale = Math.max(scrollScaleRef.current, 0.2);
      camRef.current.x +=
        (rect.left + rect.width / 2 - (view.left + view.width / 2)) / scale;
      camRef.current.y +=
        (rect.top + rect.height / 2 - (view.top + view.height / 2)) / scale;
      velRef.current.x = 0;
      velRef.current.y = 0;
      paintSettled();
      schedule();
    };

    stage.addEventListener("focusin", onFocusIn);
    return () => stage.removeEventListener("focusin", onFocusIn);
  }, [interactionEnabled, paintSettled, schedule]);

  const openCard = useCallback(
    (imageId: string) => {
      if (!interactionEnabled) return;
      // Freeze before React disables the stage so zoom doesn't keep moving
      // under the opening blur for a frame.
      freezeMotion();
      onOpen(imageId);
    },
    [freezeMotion, interactionEnabled, onOpen],
  );

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      introTimelineRef.current?.kill();
      introTimelineRef.current = null;
      idleReturnGenRef.current += 1;
      idleReturnTlRef.current?.kill();
      idleReturnTlRef.current = null;
    };
  }, []);

  return (
    <div
      ref={stageRef}
      className="sb-stage"
      data-intro={introDone ? "done" : "running"}
      role="list"
      aria-label={messages.a11y.archiveGrid}
      style={{ touchAction: "none" }}
      onScroll={(event) => {
        // Focus can programmatically scroll overflow:hidden stages — snap back.
        event.currentTarget.scrollTop = 0;
        event.currentTarget.scrollLeft = 0;
      }}
    >
      {/* Perspective outside the scaler so the vanishing point stays viewport-center. */}
      <div
        className="sb-globe-rig"
        style={{ perspective: `${PERSPECTIVE}px` }}
      >
        <div ref={scalerRef} className="sb-scaler">
          <div ref={worldRef} className="sb-world">
            {visibleCards.map((card) => (
              <WorldCard
                key={card.slot}
                card={card}
                total={images.length}
                bindCardRef={bindCardRef}
                onOpen={openCard}
              />
            ))}

            {pluses.map((p) => (
              <span
                key={p.slot}
                className="sb-world-plus"
                aria-hidden
                style={{
                  left: p.left * LAYOUT_K,
                  top: p.top * LAYOUT_K,
                  visibility: p.parked ? "hidden" : undefined,
                }}
              >
                +
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const WorldCard = memo(function WorldCard({
  card,
  total,
  bindCardRef,
  onOpen,
}: {
  card: Slotted<VisibleCard>;
  total: number;
  bindCardRef: (key: string, el: HTMLElement | null) => void;
  onOpen: (imageId: string) => void;
}) {
  const { messages } = useLocale();
  const label = lightboxDisplayName(card.image.name);
  const indexLabel = String(card.index + 1).padStart(3, "0");
  const interactive = card.primary && !card.parked;
  const gridSrc = getArchiveGridUrl(card.image.name);
  const gridSources = getArchiveGridSources(card.image.name);
  const [src, setSrc] = useState(gridSrc);
  const [useModern, setUseModern] = useState(true);
  const [srcGrid, setSrcGrid] = useState(gridSrc);
  const setRef = useCallback(
    (el: HTMLElement | null) => bindCardRef(card.key, el),
    [bindCardRef, card.key],
  );

  if (srcGrid !== gridSrc) {
    setSrcGrid(gridSrc);
    setSrc(gridSrc);
    setUseModern(true);
  }

  return (
    <article
      className="sb-world-card"
      role="listitem"
      aria-hidden={interactive ? undefined : true}
      data-world-x={card.worldX}
      data-world-y={card.worldY}
      data-apex={card.worldX === 0 && card.worldY === 0 ? "1" : undefined}
      ref={setRef}
      style={{
        width: CARD_W * LAYOUT_K,
        height: CARD_H * LAYOUT_K,
        left: card.worldX * LAYOUT_K,
        top: card.worldY * LAYOUT_K,
        visibility: card.parked ? "hidden" : undefined,
      }}
    >
      <button
        type="button"
        className="sb-world-card__hit"
        data-image-id={card.parked ? undefined : card.image.id}
        tabIndex={interactive ? undefined : -1}
        aria-label={
          interactive
            ? formatMessage(messages.a11y.openArchiveImage, {
                label,
                current: card.index + 1,
                total,
              })
            : undefined
        }
        onClick={() => onOpen(card.image.id)}
      >
        <span className="sb-world-card__visual">
          <span className="sb-world-card__frame">
            {/* Parked slots keep layout but drop <Image> so decode memory frees. */}
            {!card.parked ? (
              <picture>
                {useModern && src === gridSrc ? (
                  <>
                    <source srcSet={gridSources.avif} type="image/avif" />
                    <source srcSet={gridSources.webp} type="image/webp" />
                  </>
                ) : null}
                <Image
                  src={src}
                  alt=""
                  fill
                  quality={GRID_IMAGE_QUALITY}
                  sizes={ARCHIVE_GRID_SIZES}
                  {...(card.eager
                    ? {
                        loading: "eager" as const,
                        fetchPriority:
                          card.worldX === 0 && card.worldY === 0
                            ? ("high" as const)
                            : ("low" as const),
                      }
                    : { loading: "lazy" as const })}
                  decoding={
                    card.worldX === 0 && card.worldY === 0 ? "sync" : "async"
                  }
                  className="sb-world-card__img object-cover"
                  draggable={false}
                  onError={() => {
                    if (useModern && src === gridSrc) {
                      setUseModern(false);
                      return;
                    }
                    if (src === card.image.url) return;
                    setSrc(card.image.url);
                  }}
                />
              </picture>
            ) : null}
          </span>
        </span>
      </button>
      {!card.parked ? (
        <div className="sb-world-card__meta" aria-hidden>
          <span className="sb-world-card__name">{label}</span>
          <span className="sb-world-card__year">
            <span className="sb-tile__mark" aria-hidden />
            {indexLabel}
          </span>
        </div>
      ) : null}
    </article>
  );
});

export const ARCHIVE_WORLD_CARD = { w: CARD_W, h: CARD_H, cellW: CELL_W, cellH: CELL_H };
