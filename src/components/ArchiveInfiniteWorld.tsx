"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { gsap } from "gsap";

import type { AssetImage } from "@/lib/assets";
import { GRID_IMAGE_QUALITY } from "@/lib/imageQuality";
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
/** Whole-grid zoom while scrolling (1 = idle, lower = more tiles in view). */
const SCALE_MIN = 0.42;
/** Any scroll above this counts as active (not speed-gated). */
const SCROLL_ACTIVE_EPS = 0.01;
/** Catch up toward zoom-out while scrolling — keep soft on desktop. */
const SCALE_ZOOM_OUT_EASE = 0.035;
/** Drift back to idle — keep long on desktop so the grid doesn’t bounce. */
const SCALE_RESET_EASE = 0.016;
/** How fast scroll-activity rises once scrolling starts. */
const ACTIVITY_ATTACK = 0.055;
/** How fast scroll-activity fades after input stops. */
const ACTIVITY_RELEASE = 0.014;
/** Mobile/touch: snappier zoom-out + reset (desktop stays soft). */
const MOBILE_SCALE_ZOOM_OUT_EASE = 0.16;
const MOBILE_SCALE_RESET_EASE = 0.09;
const MOBILE_ACTIVITY_ATTACK = 0.28;
const MOBILE_ACTIVITY_RELEASE = 0.1;
/** Longer coast than before — feels smoother after a flick. */
const MOBILE_VEL_DECAY = 0.925;
const DESKTOP_VEL_DECAY = 0.93;
/** Finger travel → camera travel multiplier on touch pans. */
const MOBILE_PAN_GAIN = 1.45;
/** How much of the last drag delta seeds release inertia. */
const MOBILE_DRAG_VEL = 0.95;
const DESKTOP_DRAG_VEL = 0.55;
const MOBILE_FEEL_MQ = "(max-width: 767px), ((hover: none) and (pointer: coarse))";
const PERSPECTIVE = 1100;
const VIS_PAD = 1.15;
/** Simple landing fade. */
const INTRO_FADE_S = 0.9;
const INTRO_FADE_DELAY_S = 0.05;
/** Settled-grid globe tilt (radians amp). */
const GLOBE_ROT_Y = 0.55;
const GLOBE_ROT_X = 0.4;
const GLOBE_ROT_Y_MAX = 0.38;
const GLOBE_ROT_X_MAX = 0.28;

type VisibleCard = {
  key: string;
  image: AssetImage;
  index: number;
  worldX: number;
  worldY: number;
};

function wrapMod(n: number, m: number) {
  return ((n % m) + m) % m;
}

function computeCols(count: number) {
  if (count <= 6) return Math.max(2, count);
  if (count <= 24) return 4;
  if (count <= 60) return 6;
  return 8;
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
): VisibleCard[] {
  if (!images.length) return [];

  const reach = 1 / Math.max(scale, 0.35);
  const padX = (viewW * (reach - 1)) / 2 + CELL_W * VIS_PAD;
  const padY = (viewH * (reach - 1)) / 2 + CELL_H * VIS_PAD;
  const minX = camX - padX;
  const maxX = camX + viewW + padX;
  const minY = camY - padY;
  const maxY = camY + viewH + padY;

  const gx0 = Math.floor(minX / CELL_W) - 1;
  const gx1 = Math.ceil(maxX / CELL_W) + 1;
  const gy0 = Math.floor(minY / CELL_H) - 1;
  const gy1 = Math.ceil(maxY / CELL_H) + 1;

  const out: VisibleCard[] = [];
  for (let gy = gy0; gy <= gy1; gy += 1) {
    for (let gx = gx0; gx <= gx1; gx += 1) {
      const localCol = wrapMod(gx, cols);
      const localRow = wrapMod(gy, rows);
      const index = localRow * cols + localCol;
      if (index >= images.length) continue;
      const image = images[index]!;
      out.push({
        key: `${gx}:${gy}:${image.id}`,
        image,
        index,
        worldX: gx * CELL_W,
        worldY: gy * CELL_H,
      });
    }
  }
  return out;
}

function collectPluses(
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  scale: number,
) {
  const marks: { key: string; left: number; top: number }[] = [];
  const reach = 1 / Math.max(scale, 0.35);
  const padX = (viewW * (reach - 1)) / 2 + CELL_W;
  const padY = (viewH * (reach - 1)) / 2 + CELL_H;
  const gy0 = Math.floor((camY - padY) / CELL_H);
  const gy1 = Math.ceil((camY + viewH + padY) / CELL_H);
  const gx0 = Math.floor((camX - padX) / CELL_W);
  const gx1 = Math.ceil((camX + viewW + padX) / CELL_W);
  for (let gy = gy0; gy <= gy1; gy += 1) {
    for (let gx = gx0; gx <= gx1; gx += 1) {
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
  const stageRef = useRef<HTMLDivElement>(null);
  const scalerRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const camRef = useRef({ x: 0, y: 0 });
  const velRef = useRef({ x: 0, y: 0 });
  const scrollScaleRef = useRef(1);
  const scrollActivityRef = useRef(0);
  /** Zoom only after a real user wheel — never from intro / load churn. */
  const userScrolledRef = useRef(false);
  const viewportRef = useRef({ w: 1200, h: 800 });
  const introDoneRef = useRef(!animateIntro);
  const introTweenRef = useRef<gsap.core.Tween | null>(null);
  const onIntroCompleteRef = useRef(onIntroComplete);
  const rafRef = useRef(0);
  const reduceMotionRef = useRef(false);
  const mobileFeelRef = useRef(false);
  const draggingRef = useRef(false);
  const visibleKeyRef = useRef("");
  const syncBucketRef = useRef("");
  const cardElsRef = useRef(new Map<string, HTMLElement>());
  const [introDone, setIntroDone] = useState(!animateIntro);
  const [visibleCards, setVisibleCards] = useState<VisibleCard[]>([]);
  const [pluses, setPluses] = useState<{ key: string; left: number; top: number }[]>(
    [],
  );

  const cols = useMemo(() => computeCols(images.length), [images.length]);
  const rows = useMemo(
    () => Math.max(1, Math.ceil(images.length / cols)),
    [images.length, cols],
  );

  const interactionEnabled = enabled && introDone;

  const bindCardRef = useCallback((key: string, el: HTMLElement | null) => {
    if (el) cardElsRef.current.set(key, el);
    else cardElsRef.current.delete(key);
  }, []);

  const syncVisible = useCallback(
    (force = false) => {
      const { w: viewW, h: viewH } = viewportRef.current;
      const cam = camRef.current;
      const bucket = `${Math.floor(cam.x / CELL_W)}:${Math.floor(cam.y / CELL_H)}`;
      if (!force && bucket === syncBucketRef.current) return;
      syncBucketRef.current = bucket;

      const next = collectVisibleCards(
        images,
        cols,
        rows,
        cam.x,
        cam.y,
        viewW,
        viewH,
        SCALE_MIN,
      );
      const key = next.map((c) => c.key).join("|");
      if (!force && key === visibleKeyRef.current) return;
      visibleKeyRef.current = key;
      setVisibleCards(next);
      setPluses(collectPluses(cam.x, cam.y, viewW, viewH, SCALE_MIN));
    },
    [cols, images, rows],
  );

  const paintSettled = useCallback(() => {
    const scaler = scalerRef.current;
    const world = worldRef.current;
    if (!scaler || !world) return;

    const cam = camRef.current;
    const scale = scrollScaleRef.current;
    scaler.style.setProperty("--sb-grid-scale", String(scale));
    world.style.setProperty("--sb-cam-x", `${-cam.x}px`);
    world.style.setProperty("--sb-cam-y", `${-cam.y}px`);

    if (reduceMotionRef.current) {
      for (const el of cardElsRef.current.values()) {
        el.style.transform = "";
      }
      return;
    }

    const { w: viewW, h: viewH } = viewportRef.current;
    const midX = viewW / 2;
    const midY = viewH / 2;

    for (const el of cardElsRef.current.values()) {
      const wx = Number(el.dataset.worldX);
      const wy = Number(el.dataset.worldY);
      if (!Number.isFinite(wx) || !Number.isFinite(wy)) continue;
      const cx = (wx - cam.x + CARD_W / 2 - midX) * scale;
      const cy = (wy - cam.y + CARD_H / 2 - midY) * scale;
      const rotY = Math.max(
        -GLOBE_ROT_Y_MAX,
        Math.min(GLOBE_ROT_Y_MAX, (cx / viewW) * GLOBE_ROT_Y),
      );
      const rotX = Math.max(
        -GLOBE_ROT_X_MAX,
        Math.min(GLOBE_ROT_X_MAX, (-cy / viewH) * GLOBE_ROT_X),
      );
      el.style.transform = `rotateY(${rotY.toFixed(4)}rad) rotateX(${rotX.toFixed(4)}rad)`;
      el.style.zIndex = String(Math.round(2000 - Math.hypot(cx, cy)));
    }
  }, []);

  const scheduleRef = useRef<() => void>(() => {});
  const schedule = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      if (!introDoneRef.current) return;

      const v = velRef.current;
      const mobileFeel = mobileFeelRef.current;
      const velDecay = mobileFeel ? MOBILE_VEL_DECAY : DESKTOP_VEL_DECAY;
      let keepGoing = false;
      // While a finger is down, camera follows the pointer directly — coast only after release.
      if (
        !draggingRef.current &&
        !reduceMotionRef.current &&
        (Math.abs(v.x) > 0.05 || Math.abs(v.y) > 0.05)
      ) {
        camRef.current.x += v.x;
        camRef.current.y += v.y;
        v.x *= velDecay;
        v.y *= velDecay;
        keepGoing = true;
      } else if (!draggingRef.current) {
        v.x = 0;
        v.y = 0;
      }

      const speed = Math.hypot(v.x, v.y);
      if (userScrolledRef.current && !reduceMotionRef.current) {
        const activityTarget =
          draggingRef.current || speed > SCROLL_ACTIVE_EPS ? 1 : 0;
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
        const targetScale = 1 - scrollActivityRef.current * (1 - SCALE_MIN);
        const zoomingOut = targetScale < scrollScaleRef.current - 0.0005;
        const scaleEase = zoomingOut
          ? mobileFeel
            ? MOBILE_SCALE_ZOOM_OUT_EASE
            : SCALE_ZOOM_OUT_EASE
          : mobileFeel
            ? MOBILE_SCALE_RESET_EASE
            : SCALE_RESET_EASE;
        scrollScaleRef.current += (targetScale - scrollScaleRef.current) * scaleEase;
      } else {
        scrollActivityRef.current = 0;
        scrollScaleRef.current = 1;
      }

      if (
        draggingRef.current ||
        (userScrolledRef.current &&
          (Math.abs(scrollScaleRef.current - 1) > 0.001 ||
            scrollActivityRef.current > 0.001))
      ) {
        keepGoing = true;
      }

      paintSettled();
      syncVisible();
      if (keepGoing) scheduleRef.current();
    });
  }, [paintSettled, syncVisible]);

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
      if (camRef.current.x === 0 && camRef.current.y === 0) {
        camRef.current.x = CELL_W * 0.5 - r.width / 2;
        camRef.current.y = CELL_H * 0.35 - r.height / 2;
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

  useLayoutEffect(() => {
    introTweenRef.current?.kill();
    introTweenRef.current = null;

    const stage = stageRef.current;
    const finishIntro = () => {
      introDoneRef.current = true;
      userScrolledRef.current = false;
      scrollActivityRef.current = 0;
      scrollScaleRef.current = 1;
      velRef.current.x = 0;
      velRef.current.y = 0;
      if (stage) {
        gsap.set(stage, { autoAlpha: 1, filter: "blur(0px)" });
        // Drop filter entirely so 3D tilt is not flattened by blur(0).
        gsap.set(stage, { clearProps: "filter" });
      }
      paintSettled();
      setIntroDone(true);
      onIntroCompleteRef.current?.();
    };

    syncVisible(true);
    paintSettled();

    if (!animateIntro || reduceMotionRef.current || !images.length || !stage) {
      finishIntro();
      return;
    }

    introDoneRef.current = false;
    setIntroDone(false);
    gsap.set(stage, { autoAlpha: 0, filter: "blur(18px)" });
    const tween = gsap.to(stage, {
      autoAlpha: 1,
      filter: "blur(0px)",
      duration: INTRO_FADE_S,
      delay: INTRO_FADE_DELAY_S,
      ease: "power2.out",
      onComplete: finishIntro,
    });
    introTweenRef.current = tween;

    return () => {
      tween.kill();
      introTweenRef.current = null;
    };
  }, [animateIntro, images.length, paintSettled, syncVisible]);

  useLayoutEffect(() => {
    if (!introDone) return;
    paintSettled();
  }, [introDone, paintSettled, visibleCards]);

  useEffect(() => {
    if (!interactionEnabled) return;
    const stage = stageRef.current;
    if (!stage) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const gain = mobileFeelRef.current ? MOBILE_PAN_GAIN : 1;
      const dx = event.deltaX * gain;
      const dy = event.deltaY * gain;
      if (!dx && !dy) return;
      userScrolledRef.current = true;
      camRef.current.x += dx;
      camRef.current.y += dy;
      velRef.current.x = dx * (mobileFeelRef.current ? 0.55 : 0.4);
      velRef.current.y = dy * (mobileFeelRef.current ? 0.55 : 0.4);
      schedule();
    };

    // Touch / pen / mouse-drag pan (mobile has no wheel).
    const DRAG_THRESHOLD_PX = mobileFeelRef.current ? 4 : 8;
    let pointerId: number | null = null;
    let dragging = false;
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

    const onPointerDown = (event: PointerEvent) => {
      if (pointerId !== null) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      pointerId = event.pointerId;
      dragging = false;
      draggingRef.current = false;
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
      if (!dragging) {
        if (Math.hypot(event.clientX - startX, event.clientY - startY) < DRAG_THRESHOLD_PX) {
          return;
        }
        dragging = true;
        draggingRef.current = true;
        userScrolledRef.current = true;
        // Jump activity so zoom-out starts immediately on touch pans.
        if (mobileFeelRef.current) {
          scrollActivityRef.current = Math.max(scrollActivityRef.current, 0.75);
        }
      }
      event.preventDefault();
      const mobileFeel = mobileFeelRef.current;
      const gain = mobileFeel ? MOBILE_PAN_GAIN : 1;
      const dx = rawDx * gain;
      const dy = rawDy * gain;
      // Finger moves content with the drag (camera opposite the pointer delta).
      camRef.current.x -= dx;
      camRef.current.y -= dy;
      // EMA velocity so release inertia matches the swipe without frame spikes.
      const velGain = mobileFeel ? MOBILE_DRAG_VEL : DESKTOP_DRAG_VEL;
      const blend = mobileFeel ? 0.35 : 0.5;
      velRef.current.x = velRef.current.x * (1 - blend) + -dx * velGain * blend;
      velRef.current.y = velRef.current.y * (1 - blend) + -dy * velGain * blend;
      schedule();
    };

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      pointerId = null;
      try {
        if (stage.hasPointerCapture(event.pointerId)) {
          stage.releasePointerCapture(event.pointerId);
        }
      } catch {
        /* ignore */
      }
      draggingRef.current = false;
      if (!dragging) return;
      dragging = false;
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

    stage.addEventListener("wheel", onWheel, { passive: false });
    stage.addEventListener("pointerdown", onPointerDown);
    stage.addEventListener("pointermove", onPointerMove, { passive: false });
    stage.addEventListener("pointerup", onPointerUp);
    stage.addEventListener("pointercancel", onPointerUp);
    return () => {
      clearClickSuppress();
      stage.removeEventListener("wheel", onWheel);
      stage.removeEventListener("pointerdown", onPointerDown);
      stage.removeEventListener("pointermove", onPointerMove);
      stage.removeEventListener("pointerup", onPointerUp);
      stage.removeEventListener("pointercancel", onPointerUp);
    };
  }, [interactionEnabled, schedule]);

  const openCard = useCallback(
    (imageId: string) => {
      if (!interactionEnabled) return;
      onOpen(imageId);
    },
    [interactionEnabled, onOpen],
  );

  return (
    <div
      ref={stageRef}
      className="sb-stage"
      data-intro={introDone ? "done" : "running"}
      role="list"
      aria-label="Archive grid, scroll to pan in any direction"
      style={{
        touchAction: "none",
        perspective: `${PERSPECTIVE}px`,
      }}
    >
      <div ref={scalerRef} className="sb-scaler">
        <div className="sb-globe-rig">
          <div ref={worldRef} className="sb-world">
            {visibleCards.map((card) => {
              const label = lightboxDisplayName(card.image.name);
              const indexLabel = String(card.index + 1).padStart(3, "0");

              return (
                <article
                  key={card.key}
                  className="sb-world-card"
                  role="listitem"
                  data-world-x={card.worldX}
                  data-world-y={card.worldY}
                  ref={(el) => bindCardRef(card.key, el)}
                  style={{
                    width: CARD_W,
                    height: CARD_H,
                    left: card.worldX,
                    top: card.worldY,
                  }}
                >
                  <button
                    type="button"
                    className="sb-world-card__hit"
                    data-image-id={card.image.id}
                    aria-label={`Open ${label}, image ${card.index + 1} of ${images.length}`}
                    onClick={() => openCard(card.image.id)}
                  >
                    <span className="sb-world-card__frame">
                      <Image
                        src={card.image.url}
                        alt={label}
                        fill
                        quality={GRID_IMAGE_QUALITY}
                        sizes={`${CARD_W}px`}
                        {...(card.worldX === 0 && card.worldY === 0
                          ? { priority: true as const }
                          : {
                              loading:
                                Math.abs(card.worldX) <= CELL_W &&
                                Math.abs(card.worldY) <= CELL_H
                                  ? ("eager" as const)
                                  : ("lazy" as const),
                            })}
                        decoding="async"
                        className="sb-world-card__img object-cover"
                        draggable={false}
                      />
                    </span>
                  </button>
                  <div className="sb-world-card__meta">
                    <span className="sb-world-card__name">{label}</span>
                    <span className="sb-world-card__year">
                      <span className="sb-tile__mark" aria-hidden />
                      {indexLabel}
                    </span>
                  </div>
                </article>
              );
            })}

            {pluses.map((p) => (
              <span
                key={p.key}
                className="sb-world-plus"
                style={{ left: p.left, top: p.top }}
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

export const ARCHIVE_WORLD_CARD = { w: CARD_W, h: CARD_H, cellW: CELL_W, cellH: CELL_H };
