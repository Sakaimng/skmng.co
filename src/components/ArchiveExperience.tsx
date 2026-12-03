"use client";

import {
  memo,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { gsap } from "gsap";

import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n/messages";

import type { AssetImage } from "@/lib/assets";
import { hapticTick } from "@/lib/haptics";
import {
  ARCHIVE_LIGHTBOX_IMAGE_QUERY,
  consumeArchiveLightboxNavFromHome,
  findArchiveImageIndex,
  shouldSkipArchiveEnterAnimations,
} from "@/lib/archiveLightboxLink";
import {
  hideSiteChrome,
  restoreSiteChromeVisibility,
  shouldDeferChromeReveal,
} from "@/lib/siteChrome";
import {
  clearArchiveChromeBright,
  setArchiveChromeBright,
} from "@/lib/archiveChrome";
import {
  clearArchiveLightboxOpen,
  setArchiveLightboxOpen,
} from "@/lib/archiveLightboxChrome";
import { ArchiveInfiniteWorld } from "@/components/ArchiveInfiniteWorld";
import { SitePreloader } from "@/components/SitePreloader";
import {
  HOME_BOOT_REVEAL_DELAY_S,
  markHomeIntroSeen,
} from "@/lib/homeBoot";
import { TickProgress } from "@/components/TickProgress";
import { LightboxCrossfadeImage } from "@/components/LightboxCrossfadeImage";
import { lightboxDisplayName } from "@/lib/lightboxLabel";
import { LIGHTBOX_IMAGE_QUALITY } from "@/lib/imageQuality";
import { ARCHIVE_LEAVE_OUTRO_EVENT } from "@/components/PageTransitionProvider";
import { isSiteBooted, markSiteBooted, resetSiteBoot } from "@/lib/siteBoot";

const ARCHIVE_LIGHTBOX_FADE_S = 0.28;
const ARCHIVE_LEAVE_OUTRO_S = 0.4;
const ARCHIVE_LEAVE_BLUR_PX = 14;
const LIGHTBOX_WHEEL_STEP_PX = 48;
/** While scrubbing the ruler, how often the photo (and URL) follow the playhead. */
const SCRUB_COMMIT_MS = 140;
const ARCHIVE_BODY_ATTR = "data-archive-page";
const HOME_PRELOADER_BYPASS_QUERY = "no-preloader";
const PRELOADER_WARMUP_COUNT = 3;

const VIEWPORT_BOX_SERVER = { w: 1200, h: 800 };
let viewportBoxCache = VIEWPORT_BOX_SERVER;

function getViewportBoxSnapshot() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (viewportBoxCache.w !== w || viewportBoxCache.h !== h) {
    viewportBoxCache = { w, h };
  }
  return viewportBoxCache;
}

function getViewportBoxServerSnapshot() {
  return VIEWPORT_BOX_SERVER;
}

function subscribeViewportBox(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}


/**
 * "playing" survives a Strict/dev remount so the overlay is not skipped mid-run.
 * "done" skips it on later soft visits in the same page load.
 */
let homeBootPhase: "playing" | "done" | null = null;

function shouldSkipHomePreloader(initialImageId: string | null) {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  // Full reloads always replay the branded intro. Soft nav is handled by
  // homeBootPhase === "done". Only reduced-motion skips the overlay entirely.
  return (
    Boolean(initialImageId) ||
    params.has(HOME_PRELOADER_BYPASS_QUERY) ||
    params.has(ARCHIVE_LIGHTBOX_IMAGE_QUERY) ||
    shouldSkipArchiveEnterAnimations() ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Prefer a branded preloader shell over an empty black pending frame.
 * Keep SSR + first client paint on "preloader" so the overlay hydrates.
 */
function resolveInitialBootState(): "preloader" | "content" {
  if (homeBootPhase === "done") return "content";
  if (homeBootPhase === "playing") return "preloader";
  return "preloader";
}

/** Keeps App Router `?image=` in sync without suspending the preloader tree. */
function ArchiveImageQuerySync({
  onImageId,
}: {
  onImageId: (imageId: string | null) => void;
}) {
  const searchParams = useSearchParams();
  const imageId = searchParams.get(ARCHIVE_LIGHTBOX_IMAGE_QUERY);
  useLayoutEffect(() => {
    onImageId(imageId);
  }, [imageId, onImageId]);
  return null;
}
/** Keep opacity at 1 on the backdrop — parent/self opacity kills backdrop-filter. */
const LB_BACKDROP_BLUR = "blur(22px)";
/** Backdrop tint follows the active theme (black in dark mode, white in light mode). */
function lbBackdropRgb(): string {
  if (typeof document === "undefined") return "0, 0, 0";
  return document.documentElement.classList.contains("dark") ? "0, 0, 0" : "255, 255, 255";
}
const lbBackdropOpen = () => `rgba(${lbBackdropRgb()}, 0.58)`;
const lbBackdropClosed = () => `rgba(${lbBackdropRgb()}, 0)`;

function lightboxChrome(lb: HTMLElement) {
  return lb.querySelectorAll<HTMLElement>(
    ".sb-viewer__shell, .sb-viewer__chrome-top, .sb-viewer__chrome-bottom",
  );
}

/** GSAP doesn't tween `webkitBackdropFilter`; keep the prefixed style in sync. */
function syncBackdropFilter(el: HTMLElement) {
  el.style.setProperty("-webkit-backdrop-filter", el.style.backdropFilter);
}

function lightboxBackdrop(lb: HTMLElement) {
  return lb.querySelector<HTMLElement>(".sb-viewer__backdrop");
}

const ArchiveStoryViewer = memo(function ArchiveStoryViewer({
  images,
  initialIndex,
  onClose,
  onChangeIndex,
  titleId,
}: {
  images: AssetImage[];
  initialIndex: number;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
  titleId: string;
}) {
  const { messages } = useLocale();
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [navDirection, setNavDirection] = useState<1 | -1>(1);
  /** Intrinsic aspect (w/h) of the active image — letterboxed inside a stable shell. */
  const [frameAspect, setFrameAspect] = useState(360 / 640);
  const aspectCacheRef = useRef<Map<string, number>>(new Map());
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const wheelAccumRef = useRef(0);
  const wheelLockRef = useRef(false);

  const goTo = useCallback(
    (next: number, dir: 1 | -1) => {
      setNavDirection(dir);
      setActiveIndex(next);
      onChangeIndex(next);
    },
    [onChangeIndex],
  );

  const goNext = useCallback(() => {
    goTo((activeIndex + 1) % images.length, 1);
  }, [activeIndex, goTo, images.length]);

  const goPrev = useCallback(() => {
    goTo((activeIndex - 1 + images.length) % images.length, -1);
  }, [activeIndex, goTo, images.length]);

  const requestClose = useCallback(() => {
    // Close immediately — a pre-fade on CLOSE let the open tween keep
    // driving shell opacity up, which read as a post-close flicker.
    onClose();
  }, [onClose]);

  // ── Progress ruler as a scrubber (mouse, touch and pen) ───────────────────────
  /** Index under the pointer while dragging; null when idle. */
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const scrubRef = useRef<HTMLDivElement>(null);
  const scrubPointerRef = useRef<number | null>(null);
  const shownIndexRef = useRef(initialIndex);
  const scrubTimerRef = useRef<number | null>(null);
  const scrubLastCommitRef = useRef(0);
  const scrubTargetRef = useRef<number | null>(null);

  useEffect(() => {
    shownIndexRef.current = activeIndex;
  }, [activeIndex]);

  const commitScrub = useCallback(
    (index: number) => {
      if (scrubTimerRef.current != null) {
        window.clearTimeout(scrubTimerRef.current);
        scrubTimerRef.current = null;
      }
      scrubLastCommitRef.current = performance.now();
      const from = shownIndexRef.current;
      if (index === from) return;
      shownIndexRef.current = index;
      goTo(index, index > from ? 1 : -1);
    },
    [goTo],
  );

  const indexFromPointer = useCallback(
    (clientX: number) => {
      const el = scrubRef.current;
      if (!el || images.length < 2) return shownIndexRef.current;
      const rect = el.getBoundingClientRect();
      // The playhead is 2px wide, so its centre travels from 1px to width - 1px.
      const ratio = (clientX - rect.left - 1) / Math.max(1, rect.width - 2);
      return Math.round(Math.min(1, Math.max(0, ratio)) * (images.length - 1));
    },
    [images.length],
  );

  const moveScrub = useCallback(
    (clientX: number) => {
      const index = indexFromPointer(clientX);
      // One light tick each time the playhead lands on a new line.
      // (Pressing on the line that's already showing is silent.)
      if (index !== (scrubTargetRef.current ?? shownIndexRef.current)) hapticTick();
      scrubTargetRef.current = index;
      setScrubIndex(index);
      // The playhead follows the pointer every frame; the photo (and the URL
      // that mirrors it) catch up at a steady rate so a fast drag across 100+
      // frames doesn't request every image in between.
      const wait = SCRUB_COMMIT_MS - (performance.now() - scrubLastCommitRef.current);
      if (wait <= 0) {
        commitScrub(index);
      } else if (scrubTimerRef.current == null) {
        scrubTimerRef.current = window.setTimeout(() => {
          scrubTimerRef.current = null;
          if (scrubTargetRef.current != null) commitScrub(scrubTargetRef.current);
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
      if (images.length < 2 || event.button > 0) return;
      // Keep the backdrop swipe-to-navigate from also starting.
      event.stopPropagation();
      scrubPointerRef.current = event.pointerId;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
      moveScrub(event.clientX);
    },
    [images.length, moveScrub],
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
      // Arrow keys are already handled for the whole viewer.
      if (event.key === "Home") {
        event.preventDefault();
        commitScrub(0);
      } else if (event.key === "End") {
        event.preventDefault();
        commitScrub(images.length - 1);
      }
    },
    [commitScrub, images.length],
  );

  useEffect(
    () => () => {
      if (scrubTimerRef.current != null) window.clearTimeout(scrubTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || images.length < 2) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (wheelLockRef.current) return;
      const delta =
        Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      if (!delta) return;
      wheelAccumRef.current += delta;
      if (Math.abs(wheelAccumRef.current) < LIGHTBOX_WHEEL_STEP_PX) return;
      wheelLockRef.current = true;
      if (wheelAccumRef.current > 0) goNext();
      else goPrev();
      wheelAccumRef.current = 0;
      window.setTimeout(() => {
        wheelLockRef.current = false;
      }, 420);
    };
    // Whole lightbox — backdrop, chrome, edges, and image all advance the gallery.
    panel.addEventListener("wheel", onWheel, { passive: false });
    return () => panel.removeEventListener("wheel", onWheel);
  }, [goNext, goPrev, images.length]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusables = panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      );
      if (!focusables.length) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNext, goPrev, requestClose]);

  useLayoutEffect(() => {
    const btn = closeBtnRef.current;
    if (!btn) return;
    gsap.set(btn, { autoAlpha: 1 });
    btn.focus({ preventScroll: true });
  }, []);

  const releaseSwipeCapture = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      swipeRef.current = null;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        /* ignore */
      }
    },
    [],
  );

  const handleSwipeDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    // Keep CLOSE / PREV / NEXT as plain clicks; allow swipe on backdrop + image.
    if (target.closest(".sb-viewer__close, .sb-viewer__scrub")) return;
    swipeRef.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  }, []);

  const handleSwipeUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const start = swipeRef.current;
      releaseSwipeCapture(e);
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.abs(dx) < 48 && Math.abs(dy) < 48) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        if (dy > 0) goNext();
        else goPrev();
      } else if (dx < 0) {
        goNext();
      } else {
        goPrev();
      }
    },
    [goNext, goPrev, releaseSwipeCapture],
  );

  const handleSwipeCancel = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      releaseSwipeCapture(e);
    },
    [releaseSwipeCapture],
  );

  const activeImage = images[activeIndex];
  const activeLabel = activeImage ? lightboxDisplayName(activeImage.name) : "";
  // Playhead position along the tick ruler: first image at the left end, last at the right.
  const progressIndex = scrubIndex ?? activeIndex;
  const progress =
    images.length > 1 ? Math.min(Math.max(progressIndex / (images.length - 1), 0), 1) : 0;

  const probeAspect = useCallback((image: AssetImage | undefined) => {
    if (!image) return;
    const cached = aspectCacheRef.current.get(image.id);
    if (cached) return;
    if (image.width && image.height) {
      aspectCacheRef.current.set(image.id, image.width / image.height);
      return;
    }
    const probe = new window.Image();
    probe.decoding = "async";
    probe.onload = () => {
      if (probe.naturalWidth && probe.naturalHeight) {
        aspectCacheRef.current.set(
          image.id,
          probe.naturalWidth / probe.naturalHeight,
        );
      }
    };
    probe.src = image.url;
  }, []);

  useLayoutEffect(() => {
    const image = images[activeIndex];
    if (!image) return;

    const cached = aspectCacheRef.current.get(image.id);
    if (cached) {
      setFrameAspect(cached);
    } else if (image.width && image.height) {
      const aspect = image.width / image.height;
      aspectCacheRef.current.set(image.id, aspect);
      setFrameAspect(aspect);
    }

    // Prefetch neighbors so aspect / decode are ready before the next slide.
    const len = images.length;
    if (len > 1) {
      probeAspect(images[(activeIndex + 1) % len]);
      probeAspect(images[(activeIndex - 1 + len) % len]);
    }

    if (cached || (image.width && image.height)) return;

    let cancelled = false;
    const probe = new window.Image();
    probe.decoding = "async";
    probe.onload = () => {
      if (cancelled || !probe.naturalWidth || !probe.naturalHeight) return;
      const aspect = probe.naturalWidth / probe.naturalHeight;
      aspectCacheRef.current.set(image.id, aspect);
      setFrameAspect(aspect);
    };
    probe.src = image.url;
    return () => {
      cancelled = true;
      probe.onload = null;
    };
  }, [activeIndex, images, probeAspect]);

  // Read the real viewport on the very first client render. The lightbox image
  // requests its `srcset` candidate when it mounts, so a placeholder box here
  // would fetch (and bill) a larger variant than the frame ever shows.
  const viewportBox = useSyncExternalStore(
    subscribeViewportBox,
    getViewportBoxSnapshot,
    getViewportBoxServerSnapshot,
  );

  // Frame hugs the image aspect within the viewport — no letterbox plate behind it.
  const frameStyle = useMemo(() => {
    const chromeH = 72;
    const maxW = Math.min(viewportBox.w - 24, 1100);
    const maxH = Math.min(viewportBox.h - chromeH - 48, 760);
    const aspect = frameAspect > 0.05 ? frameAspect : 360 / 640;
    let width = maxW;
    let height = width / aspect;
    if (height > maxH) {
      height = maxH;
      width = height * aspect;
    }
    return {
      width: `${Math.round(width)}px`,
      height: `${Math.round(height)}px`,
    };
  }, [frameAspect, viewportBox.h, viewportBox.w]);

  // Same fit as `frameStyle`, per image, so `srcset` selection follows the width
  // the photo really renders at (portraits are height-limited, far below 100vw).
  const lightboxSizesFor = useCallback(
    (image: AssetImage) => {
      const maxW = Math.min(viewportBox.w - 24, 1100);
      if (!image.width || !image.height) return `${Math.round(maxW)}px`;
      const maxH = Math.min(viewportBox.h - 72 - 48, 760);
      const aspect = image.width / image.height;
      const width = Math.min(maxW, maxH * aspect);
      return `${Math.max(1, Math.round(width))}px`;
    },
    [viewportBox.h, viewportBox.w],
  );

  return (
    <div
      ref={panelRef}
      className="sb-viewer"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      onPointerDown={handleSwipeDown}
      onPointerUp={handleSwipeUp}
      onPointerCancel={handleSwipeCancel}
      style={{ touchAction: "none" }}
    >
      <div className="sb-viewer__backdrop" aria-hidden />

      <div className="sb-viewer__chrome-top">
        <button
          ref={closeBtnRef}
          type="button"
          className="sb-viewer__close"
          onClick={requestClose}
        >
          {messages.mobileNav.close}
        </button>
      </div>

      <div className="sb-viewer__chrome-bottom">
        {images.length > 1 ? (
          <div
            ref={scrubRef}
            className="sb-viewer__scrub"
            data-scrubbing={scrubIndex != null ? "1" : undefined}
            role="slider"
            tabIndex={0}
            aria-label={messages.a11y.archivePosition}
            aria-orientation="horizontal"
            aria-valuemin={1}
            aria-valuemax={images.length}
            aria-valuenow={progressIndex + 1}
            aria-valuetext={formatMessage(messages.a11y.archiveValue, {
              current: progressIndex + 1,
              total: images.length,
            })}
            onPointerDown={handleScrubDown}
            onPointerMove={handleScrubMove}
            onPointerUp={(event) => endScrub(event, true)}
            onPointerCancel={(event) => endScrub(event, false)}
            onLostPointerCapture={(event) => endScrub(event, true)}
            onKeyDown={handleScrubKeyDown}
          >
            <TickProgress className="sb-viewer__progress" value={progress} />
          </div>
        ) : (
          <TickProgress className="sb-viewer__progress" value={progress} />
        )}
      </div>

      <div className="sb-viewer__shell" style={{ width: frameStyle.width }}>
        <div
          className="sb-viewer__frame"
          data-orientation={frameAspect > 1 ? "landscape" : "portrait"}
          style={frameStyle}
          data-aspect={frameAspect > 1 ? "landscape" : "portrait"}
        >
          <p id={titleId} className="sr-only" aria-live="polite">
            {activeLabel
              ? `${activeLabel}, image ${activeIndex + 1} of ${images.length}`
              : `Image ${activeIndex + 1} of ${images.length}`}
          </p>

          <div className="sb-viewer__stage">
            {images.length > 0 ? (
              <LightboxCrossfadeImage
                images={images}
                index={activeIndex}
                direction={navDirection}
                quality={LIGHTBOX_IMAGE_QUALITY}
                objectFitClassName="object-contain"
                transitionStyle="fade"
                sizesFor={lightboxSizesFor}
              />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
});

export function ArchiveExperience({
  images,
  initialImageId = null,
}: {
  images: AssetImage[];
  /** Server-provided `?image=` so this tree can SSR without useSearchParams. */
  initialImageId?: string | null;
}) {
  const router = useRouter();
  const viewerTitleId = useId();
  const [bootState, setBootState] = useState(resolveInitialBootState);
  const [preloaderDone, setPreloaderDone] = useState(false);
  const bootRevealRef = useRef<gsap.core.Tween | null>(null);
  const [queryImageId, setQueryImageId] = useState<string | null>(initialImageId);
  const onQueryImageId = useCallback((imageId: string | null) => {
    setQueryImageId(imageId);
  }, []);

  const initialDeepLinkIndex = useMemo(
    () => (initialImageId ? findArchiveImageIndex(images, initialImageId) : null),
    [images, initialImageId],
  );

  const [lightboxId, setLightboxId] = useState<string | null>(
    initialDeepLinkIndex != null ? images[initialDeepLinkIndex]?.id ?? null : null,
  );
  const [animateWorldIntro, setAnimateWorldIntro] = useState(
    () => initialDeepLinkIndex == null,
  );

  const archiveRootRef = useRef<HTMLElement>(null);
  const archiveMainLayerRef = useRef<HTMLDivElement>(null);
  const lightboxLayerRef = useRef<HTMLDivElement>(null);
  const lastOpenedIdRef = useRef<string | null>(null);
  /** Card the viewer was opened from; focus falls back here if the last-viewed card is off-world. */
  const openerIdRef = useRef<string | null>(null);
  const deepLinkHandledRef = useRef(false);
  const lightboxOpenedFromHomeRef = useRef(
    typeof window !== "undefined" && shouldSkipArchiveEnterAnimations(),
  );
  const lightboxTransitionTlRef = useRef<gsap.core.Timeline | null>(null);
  /** Blocks URL→state reopen while close finishes before router clears `?image=`. */
  const lightboxClosingRef = useRef(false);
  /**
   * openStory sets lightboxId before router.replace lands. Without this, the URL
   * effect sees lightboxId + empty searchParams and treats it as browser-back,
   * unmounting the viewer for one frame (the post-close / open flicker).
   */
  const lightboxOpeningRef = useRef(false);
  /** Survives React Strict remount so enter animation is not replayed mid-fade. */
  const lightboxEnteredRef = useRef(false);
  const reduceMotionRef = useRef(false);

  const lightboxIndex = useMemo(() => {
    if (!lightboxId) return null;
    const idx = images.findIndex((img) => img.id === lightboxId);
    return idx >= 0 ? idx : null;
  }, [lightboxId, images]);

  useLayoutEffect(() => {
    // Decide before paint. Server starts on "preloader"; skip paths flip to
    // content here so first useful paint is never an empty black frame.
    if (shouldSkipHomePreloader(initialImageId) || homeBootPhase === "done") {
      homeBootPhase = "done";
      markHomeIntroSeen();
      setBootState("content");
      return;
    }
    if (homeBootPhase !== "playing" && isSiteBooted()) resetSiteBoot();
    homeBootPhase = "playing";
    setBootState("preloader");
  }, [initialImageId]);

  const shouldPlayPreloader = bootState === "preloader" && !preloaderDone;
  // Do not mount the archive under the overlay — that mismatched SSR/client
  // trees and remounted SitePreloader mid-GSAP (blink / truncated intro).
  const showContent = bootState === "content" || preloaderDone;

  const handlePreloaderComplete = useCallback(() => {
    homeBootPhase = "done";
    markHomeIntroSeen();
    setPreloaderDone(true);
    setBootState("content");
    const reveal = () => {
      if (!isSiteBooted()) markSiteBooted({ pendingNavReveal: true });
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      reveal();
      return;
    }
    bootRevealRef.current?.kill();
    bootRevealRef.current = gsap.delayedCall(HOME_BOOT_REVEAL_DELAY_S, reveal);
  }, []);

  useEffect(() => {
    return () => {
      bootRevealRef.current?.kill();
    };
  }, []);

  // GlobalSiteHeader clears boot/pending on reload *after* skip-preloader
  // layout may have already marked them — re-assert once content is showing
  // so desktop nav cannot stay stuck in the preloading hidden state.
  useEffect(() => {
    if (!showContent) return;
    if (isSiteBooted()) return;
    markSiteBooted({ pendingNavReveal: true });
  }, [showContent]);

  useLayoutEffect(() => {
    reduceMotionRef.current = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const skipIntro =
      shouldSkipArchiveEnterAnimations() || initialDeepLinkIndex != null;
    if (skipIntro) {
      // Sync world intro flag before paint when deep-linking into a lightbox.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- layout gate before first interactive frame
      setAnimateWorldIntro(false);
      if (!isSiteBooted()) {
        markSiteBooted({ pendingNavReveal: true });
      }
    }
    document.body.setAttribute(ARCHIVE_BODY_ATTR, "1");
    setArchiveChromeBright(true);
    // Match Studio Blunt: document does not scroll; the matrix scroller does.
    const html = document.documentElement;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.body.removeAttribute(ARCHIVE_BODY_ATTR);
      clearArchiveChromeBright();
      html.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, [initialDeepLinkIndex]);

  useLayoutEffect(() => {
    setArchiveLightboxOpen(lightboxId !== null);
    return () => {
      clearArchiveLightboxOpen();
    };
  }, [lightboxId]);

  const syncUrl = useCallback(
    (imageId: string | null) => {
      const url = new URL(window.location.href);
      if (imageId) url.searchParams.set(ARCHIVE_LIGHTBOX_IMAGE_QUERY, imageId);
      else url.searchParams.delete(ARCHIVE_LIGHTBOX_IMAGE_QUERY);
      const next = `${url.pathname}${url.search}`;
      router.replace(next, { scroll: false });
    },
    [router],
  );

  useLayoutEffect(() => {
    const imageId = queryImageId;
    if (!imageId) {
      if (lightboxId !== null) {
        if (lightboxClosingRef.current || lightboxOpeningRef.current) {
          // Close outro in flight, or openStory ahead of router.replace.
          return;
        }
        // Browser back cleared the query — close without rewriting history again.
        lightboxTransitionTlRef.current?.kill();
        lightboxOpenedFromHomeRef.current = false;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- sync viewer to URL (browser back)
        setLightboxId(null);
        restoreSiteChromeVisibility();
      } else if (
        shouldDeferChromeReveal() &&
        !shouldSkipArchiveEnterAnimations()
      ) {
        // Stale lock after refresh/back with no open lightbox — restore nav.
        restoreSiteChromeVisibility();
      }
      lightboxClosingRef.current = false;
      return;
    }
    lightboxOpeningRef.current = false;
    // Stale `?image=` while close is finishing — do not remount the viewer.
    if (lightboxClosingRef.current) return;
    const idx = findArchiveImageIndex(images, imageId);
    if (idx === null) {
      consumeArchiveLightboxNavFromHome();
      return;
    }
    if (!deepLinkHandledRef.current) {
      deepLinkHandledRef.current = true;
      if (consumeArchiveLightboxNavFromHome()) {
        lightboxOpenedFromHomeRef.current = true;
      }
    }
    if (lightboxId === imageId) return;
    // Deep link / back-forward only. openStory already set state before syncUrl.
    lastOpenedIdRef.current = imageId;
    hideSiteChrome();
    setLightboxId(imageId);
  }, [images, queryImageId, lightboxId]);

  const openStory = useCallback(
    (imageId: string) => {
      lightboxClosingRef.current = false;
      lightboxOpeningRef.current = true;
      lastOpenedIdRef.current = imageId;
      openerIdRef.current = imageId;
      hideSiteChrome();
      setLightboxId(imageId);
      syncUrl(imageId);
    },
    [syncUrl],
  );

  const closeStory = useCallback(() => {
    const lb = lightboxLayerRef.current;
    lightboxTransitionTlRef.current?.kill();
    lightboxOpeningRef.current = false;
    // Clear `?image=` up front so the URL sync effect cannot remount the viewer
    // after setLightboxId(null) while searchParams is still stale.
    syncUrl(null);

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      lightboxClosingRef.current = false;
      lightboxOpenedFromHomeRef.current = false;
      // Hard-hide before React unmount so one commit cannot flash full CSS defaults.
      if (lb) gsap.set(lb, { autoAlpha: 0, pointerEvents: "none" });
      setLightboxId(null);
      requestAnimationFrame(() => {
        restoreSiteChromeVisibility();
        const cardFor = (id: string | null) => {
          if (!id) return null;
          const hit = `.sb-world-card__hit[data-image-id="${CSS.escape(id)}"]`;
          return (
            document.querySelector<HTMLElement>(`${hit}:not([tabindex="-1"])`) ??
            document.querySelector<HTMLElement>(hit)
          );
        };
        // The archive stays `inert` until React commits the close, which a
        // synchronous (reduced-motion) close can outrun — retry for a few frames.
        let attempts = 24;
        const restoreFocus = () => {
          const active = document.activeElement;
          // Someone already moved focus somewhere real — leave it alone.
          if (active && active !== document.body && !active.closest(".sb-viewer")) return;
          const card = cardFor(lastOpenedIdRef.current) ?? cardFor(openerIdRef.current);
          card?.focus({ preventScroll: true });
          if (card && document.activeElement === card) return;
          if (--attempts > 0) requestAnimationFrame(restoreFocus);
        };
        restoreFocus();
      });
    };

    // A second close while an outro is stuck must force the unmount.
    if (lightboxClosingRef.current) {
      finish();
      return;
    }
    lightboxClosingRef.current = true;

    if (reduceMotionRef.current || !lb) {
      finish();
      return;
    }

    const backdrop = lightboxBackdrop(lb);
    const chrome = lightboxChrome(lb);
    const dur = ARCHIVE_LIGHTBOX_FADE_S * 0.85;
    // GSAP can stall when the tab is backgrounded; never leave the viewer open.
    const safety = window.setTimeout(finish, Math.ceil(dur * 1000) + 320);
    const tl = gsap.timeline({
      defaults: { ease: "power2.inOut" },
      onComplete: () => {
        window.clearTimeout(safety);
        finish();
      },
    });
    lightboxTransitionTlRef.current = tl;
    if (chrome.length) tl.to(chrome, { autoAlpha: 0, duration: dur }, 0);
    if (backdrop) {
      // Keep blur locked while the wash fades out — clearing filter mid-fade
      // against the grid reads as a shimmer. Drop it only after unmount.
      tl.to(
        backdrop,
        {
          backgroundColor: lbBackdropClosed(),
          duration: dur,
        },
        0,
      );
    } else {
      tl.to(lb, { autoAlpha: 0, duration: dur }, 0);
    }
  }, [syncUrl]);

  const lightboxOpen = lightboxIndex !== null;

  useLayoutEffect(() => {
    if (!lightboxOpen) {
      lightboxEnteredRef.current = false;
      return;
    }
    const lb = lightboxLayerRef.current;
    if (!lb) return;

    const backdrop = lightboxBackdrop(lb);
    const chrome = lightboxChrome(lb);
    lightboxTransitionTlRef.current?.kill();

    const snapOpen = () => {
      if (backdrop) {
        gsap.set(backdrop, {
          backdropFilter: LB_BACKDROP_BLUR,
          backgroundColor: lbBackdropOpen(),
        });
        syncBackdropFilter(backdrop);
      }
      if (chrome.length) gsap.set(chrome, { autoAlpha: 1 });
    };

    if (reduceMotionRef.current) {
      snapOpen();
      lightboxEnteredRef.current = true;
      return;
    }

    // Strict Mode remounts once; replaying enter from opacity 0 flashes the viewer.
    if (lightboxEnteredRef.current) {
      snapOpen();
      return;
    }
    lightboxEnteredRef.current = true;

    // Blur is constant from frame 0 — tweening backdrop-filter over a moving /
    // mid-zoom grid makes the overlay shimmer. Only the dim wash + chrome fade.
    if (backdrop) {
      gsap.set(backdrop, {
        backdropFilter: LB_BACKDROP_BLUR,
        backgroundColor: lbBackdropClosed(),
      });
      syncBackdropFilter(backdrop);
    }
    if (chrome.length) gsap.set(chrome, { autoAlpha: 0 });

    const tl = gsap.timeline({ defaults: { ease: "power2.out" } });
    lightboxTransitionTlRef.current = tl;
    if (backdrop) {
      tl.to(
        backdrop,
        {
          backgroundColor: lbBackdropOpen(),
          duration: ARCHIVE_LIGHTBOX_FADE_S,
        },
        0,
      );
    }
    if (chrome.length) {
      tl.to(chrome, { autoAlpha: 1, duration: ARCHIVE_LIGHTBOX_FADE_S }, 0.04);
    }
    return () => {
      tl.kill();
    };
  }, [lightboxOpen]);

  useEffect(() => {
    type ArchiveLeaveDetail = { onComplete: () => void };
    const onLeaveOutro = (event: Event) => {
      const { onComplete } = (event as CustomEvent<ArchiveLeaveDetail>).detail ?? {};
      if (!onComplete) return;

      const archive = archiveRootRef.current ?? archiveMainLayerRef.current;
      const lb = lightboxLayerRef.current;
      const targets = [archive, lb].filter(Boolean) as HTMLElement[];
      if (!targets.length) {
        onComplete();
        return;
      }

      lightboxTransitionTlRef.current?.kill();
      gsap.killTweensOf(targets);

      if (reduceMotionRef.current) {
        gsap.to(targets, {
          autoAlpha: 0,
          duration: 0.18,
          ease: "power2.in",
          onComplete,
        });
        return;
      }

      gsap.set(targets, {
        filter: "blur(0px)",
        willChange: "filter, opacity",
      });
      gsap.to(targets, {
        autoAlpha: 0,
        filter: `blur(${ARCHIVE_LEAVE_BLUR_PX}px)`,
        duration: ARCHIVE_LEAVE_OUTRO_S,
        ease: "power2.inOut",
        onComplete: () => {
          gsap.set(targets, { clearProps: "filter,willChange" });
          onComplete();
        },
      });
    };
    window.addEventListener(ARCHIVE_LEAVE_OUTRO_EVENT, onLeaveOutro as EventListener);
    return () => {
      window.removeEventListener(ARCHIVE_LEAVE_OUTRO_EVENT, onLeaveOutro as EventListener);
    };
  }, []);

  const onViewerIndexChange = useCallback(
    (index: number) => {
      const img = images[index];
      if (!img) return;
      lastOpenedIdRef.current = img.id;
      setLightboxId(img.id);
      syncUrl(img.id);
    },
    [images, syncUrl],
  );

  return (
    <>
      {shouldPlayPreloader ? (
        <SitePreloader
          onComplete={handlePreloaderComplete}
          preloadImages={images.slice(0, PRELOADER_WARMUP_COUNT)}
        />
      ) : null}
      {showContent ? (
      <>
      <Suspense fallback={null}>
        <ArchiveImageQuerySync onImageId={onQueryImageId} />
      </Suspense>
      <main
        ref={archiveRootRef}
        className="sb-archive"
        data-page-content
        data-viewer={lightboxId ? "open" : "closed"}
        inert={lightboxId !== null ? true : undefined}
      >
        <div ref={archiveMainLayerRef} className="sb-archive__layer">
          <ArchiveInfiniteWorld
            images={images}
            onOpen={openStory}
            enabled={lightboxIndex === null}
            animateIntro={animateWorldIntro}
            onIntroComplete={() => {
              setAnimateWorldIntro(false);
              if (!isSiteBooted()) {
                markSiteBooted({ pendingNavReveal: true });
              }
            }}
          />
        </div>
      </main>
      {lightboxIndex !== null ? (
        <div ref={lightboxLayerRef} className="sb-viewer-layer">
          <ArchiveStoryViewer
            images={images}
            initialIndex={lightboxIndex}
            onClose={closeStory}
            onChangeIndex={onViewerIndexChange}
            titleId={viewerTitleId}
          />
        </div>
      ) : null}
      </>
      ) : null}
    </>
  );
}
