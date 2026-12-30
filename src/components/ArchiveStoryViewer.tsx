"use client";

import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { gsap } from "gsap";

import { useLocale } from "@/components/LocaleProvider";
import { formatMessage } from "@/lib/i18n/messages";
import type { AssetImage } from "@/lib/assets";
import { getLightboxDisplayUrl } from "@/lib/assetUrls";
import { LightboxCloseButton } from "@/components/LightboxCloseButton";
import { LightboxCrossfadeImage } from "@/components/LightboxCrossfadeImage";
import { LightboxProgressScrub } from "@/components/LightboxProgressScrub";
import { lightboxDisplayName } from "@/lib/lightboxLabel";
import { LIGHTBOX_IMAGE_QUALITY } from "@/lib/imageQuality";

const LIGHTBOX_WHEEL_STEP_PX = 48;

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

export const ArchiveStoryViewer = memo(function ArchiveStoryViewer({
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
  const displayImages = useMemo(
    () =>
      images.map((image) => ({
        ...image,
        url: getLightboxDisplayUrl(image.id),
      })),
    [images],
  );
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
    // Parent owns the shared lightbox outro (shell + CLOSE + progress).
    onClose();
  }, [onClose]);

  const onScrubChange = useCallback(
    (next: number) => {
      goTo(next, next > activeIndex ? 1 : -1);
    },
    [activeIndex, goTo],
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
    // Keep CLOSE / progress scrub as plain clicks; allow swipe on backdrop + image.
    if (target.closest(".lightbox-close, .lightbox-progress__scrub")) return;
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
      if (!start || images.length < 2) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      // Slightly lower threshold on touch so short mobile swipes still advance.
      const min = e.pointerType === "touch" ? 36 : 48;
      if (Math.abs(dx) < min && Math.abs(dy) < min) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        if (dy > 0) goNext();
        else goPrev();
      } else if (dx < 0) {
        goNext();
      } else {
        goPrev();
      }
    },
    [goNext, goPrev, images.length, releaseSwipeCapture],
  );

  const handleSwipeCancel = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      releaseSwipeCapture(e);
    },
    [releaseSwipeCapture],
  );

  const activeImage = images[activeIndex];
  const activeLabel = activeImage ? lightboxDisplayName(activeImage.name) : "";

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
    probe.src = getLightboxDisplayUrl(image.id);
  }, []);

  useLayoutEffect(() => {
    const image = displayImages[activeIndex];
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
    const len = displayImages.length;
    if (len > 1) {
      probeAspect(displayImages[(activeIndex + 1) % len]);
      probeAspect(displayImages[(activeIndex - 1 + len) % len]);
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
  }, [activeIndex, displayImages, probeAspect]);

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

      <LightboxCloseButton
        ref={closeBtnRef}
        className="sb-viewer__close"
        onClick={requestClose}
      />

      <LightboxProgressScrub
        count={images.length}
        index={activeIndex}
        onChangeIndex={onScrubChange}
        ariaLabel={messages.a11y.archivePosition}
        ariaValueText={(current, total) =>
          formatMessage(messages.a11y.archiveValue, { current, total })
        }
      />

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
                images={displayImages}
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
