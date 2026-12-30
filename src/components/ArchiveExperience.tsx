"use client";

import {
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
import { useRouter, useSearchParams } from "next/navigation";
import { gsap } from "gsap";

import type { AssetImage } from "@/lib/assets";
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
  setArchiveLightboxClickGuard,
  setArchiveLightboxOpen,
} from "@/lib/archiveLightboxChrome";
import dynamic from "next/dynamic";
import { BookLandingPopup } from "@/components/BookLandingPopup";
import { ARCHIVE_LEAVE_OUTRO_EVENT } from "@/components/PageTransitionProvider";
import { SitePreloader } from "@/components/SitePreloader";
import { FORCE_BOOK_POPUP_OPEN, hasSeenBookPopup } from "@/lib/bookPopup";
import {
  HOME_BOOT_REVEAL_DELAY_S,
  markHomeIntroSeen,
} from "@/lib/homeBoot";
import { isSiteBooted, markSiteBooted, resetSiteBoot } from "@/lib/siteBoot";

/** Heavy infinite grid — separate chunk from chrome/preloader. */
const ArchiveInfiniteWorld = dynamic(
  () =>
    import("@/components/ArchiveInfiniteWorld").then(
      (m) => m.ArchiveInfiniteWorld,
    ),
  { ssr: false },
);

const ArchiveStoryViewer = dynamic(
  () =>
    import("@/components/ArchiveStoryViewer").then(
      (m) => m.ArchiveStoryViewer,
    ),
  { ssr: false },
);

/** Beat after radial intro settles before the book dialog rises. */
const BOOK_POPUP_DELAY_MS = 520;

const ARCHIVE_LIGHTBOX_FADE_S = 0.42;
const ARCHIVE_LIGHTBOX_GALLERY_BLUR_PX = 18;
const ARCHIVE_LEAVE_OUTRO_S = 0.4;
const ARCHIVE_LEAVE_BLUR_PX = 14;
/** Block card opens after CLOSE while the dismiss tap can still retarget. */
const ARCHIVE_LIGHTBOX_REOPEN_GUARD_MS = 480;
const ARCHIVE_BODY_ATTR = "data-archive-page";
const HOME_PRELOADER_BYPASS_QUERY = "no-preloader";
/**
 * "playing" survives a Strict/dev remount so the overlay is not skipped mid-run.
 * "done" skips it on later soft visits in the same page load.
 */
let homeBootPhase: "playing" | "done" | null = null;

/**
 * Preloader network budget: apex + 4 orthogonal neighbours (~5 × grid tile).
 * A full Chebyshev ring (9) delayed Slow-4G FCP in lab; WorldCard still eagers
 * the full first ring once the archive mounts.
 */
function archiveWarmupImages(images: AssetImage[]) {
  if (!images.length) return [] as AssetImage[];
  const count = images.length;
  const cols =
    count <= 6 ? Math.max(2, count) : count <= 24 ? 4 : count <= 60 ? 6 : 8;
  const rows = Math.max(1, Math.ceil(count / cols));
  const seen = new Set<string>();
  const out: AssetImage[] = [];
  // Apex first (fetchPriority=high), then cardinals for the wave start.
  const cells: Array<[number, number]> = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [gx, gy] of cells) {
    const localCol = ((gx % cols) + cols) % cols;
    const localRow = ((gy % rows) + rows) % rows;
    const index = localRow * cols + localCol;
    if (index >= images.length) continue;
    const image = images[index]!;
    if (seen.has(image.id)) continue;
    seen.add(image.id);
    out.push(image);
  }
  return out;
}
/** Soft-nav back to home must not replay the radial gallery intro. */
let worldIntroPlayed = false;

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
const LB_BACKDROP_BLUR_PX = 28;
const lbBackdropBlur = (px: number) => `blur(${px}px)`;
/** Backdrop tint follows the active theme (black in dark mode, white in light mode). */
function lbBackdropRgb(): string {
  if (typeof document === "undefined") return "0, 0, 0";
  return document.documentElement.classList.contains("dark") ? "0, 0, 0" : "255, 255, 255";
}
const lbBackdropOpen = () => `rgba(${lbBackdropRgb()}, 0.58)`;
const lbBackdropClosed = () => `rgba(${lbBackdropRgb()}, 0)`;

function lightboxChrome(lb: HTMLElement) {
  return lb.querySelectorAll<HTMLElement>(
    ".sb-viewer__shell, .lightbox-close, .lightbox-progress",
  );
}

/** Inline both prefixes — the CSS build can drop the unprefixed property. */
function applyBackdropBlur(el: HTMLElement, px: number) {
  const value = lbBackdropBlur(px);
  el.style.backdropFilter = value;
  el.style.setProperty("-webkit-backdrop-filter", value);
}

function lightboxBackdrop(lb: HTMLElement) {
  return lb.querySelector<HTMLElement>(".sb-viewer__backdrop");
}

function restoreArchiveGallery(gallery: HTMLElement | null) {
  if (!gallery) return;
  gsap.killTweensOf(gallery);
  gsap.set(gallery, {
    autoAlpha: 1,
    filter: "blur(0px)",
    clearProps: "filter,willChange,opacity,visibility",
  });
}

function hideArchiveGallery(gallery: HTMLElement | null) {
  if (!gallery) return;
  gsap.killTweensOf(gallery);
  gsap.set(gallery, {
    autoAlpha: 0,
    filter: `blur(${ARCHIVE_LIGHTBOX_GALLERY_BLUR_PX}px)`,
  });
}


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
    () => initialDeepLinkIndex == null && !worldIntroPlayed,
  );
  const [bookPopupOpen, setBookPopupOpen] = useState(FORCE_BOOK_POPUP_OPEN);
  /** Set when a full radial intro will play; cleared when the dialog is scheduled. */
  const bookPopupEligibleRef = useRef(false);
  const bookPopupTimerRef = useRef(0);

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
  /** `performance.now()` until which card opens are ignored after a close. */
  const reopenGuardUntilRef = useRef(0);
  const reopenGuardTimerRef = useRef(0);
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

  const skipHomePreloader = useSyncExternalStore(
    () => () => {},
    () => shouldSkipHomePreloader(initialImageId) || homeBootPhase === "done",
    () => false,
  );

  useLayoutEffect(() => {
    // Decide before paint. Server starts on "preloader"; skip paths resolve
    // after hydrate so first useful paint is never an empty black frame.
    if (shouldSkipHomePreloader(initialImageId) || homeBootPhase === "done") {
      homeBootPhase = "done";
      markHomeIntroSeen();
      return;
    }
    if (homeBootPhase !== "playing" && isSiteBooted()) resetSiteBoot();
    homeBootPhase = "playing";
  }, [initialImageId]);

  const shouldPlayPreloader =
    !skipHomePreloader && bootState === "preloader" && !preloaderDone;
  // Do not mount the archive under the overlay — that mismatched SSR/client
  // trees and remounted SitePreloader mid-GSAP (blink / truncated intro).
  const showContent =
    skipHomePreloader || bootState === "content" || preloaderDone;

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
    // Fetch the world chunk during the branded preloader. Do not mount it
    // under the overlay — that remounted SitePreloader mid-GSAP.
    void import("@/components/ArchiveInfiniteWorld");
    return () => {
      bootRevealRef.current?.kill();
      if (bookPopupTimerRef.current) {
        window.clearTimeout(bookPopupTimerRef.current);
        bookPopupTimerRef.current = 0;
      }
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
      worldIntroPlayed = true;
      bookPopupEligibleRef.current = false;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- layout gate before first interactive frame
      setAnimateWorldIntro(false);
      if (!isSiteBooted()) {
        markSiteBooted({ pendingNavReveal: true });
      }
    } else if (
      animateWorldIntro &&
      !hasSeenBookPopup() &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      bookPopupEligibleRef.current = true;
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
  }, [animateWorldIntro, initialDeepLinkIndex]);

  useLayoutEffect(() => {
    setArchiveLightboxOpen(lightboxId !== null);
    return () => {
      clearArchiveLightboxOpen();
    };
  }, [lightboxId]);

  useEffect(() => {
    return () => {
      if (reopenGuardTimerRef.current) {
        window.clearTimeout(reopenGuardTimerRef.current);
        reopenGuardTimerRef.current = 0;
      }
      setArchiveLightboxClickGuard(false);
    };
  }, []);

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
        restoreArchiveGallery(archiveRootRef.current);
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
    if (performance.now() < reopenGuardUntilRef.current) return;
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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- deep link / history must open the viewer before paint
    setLightboxId(imageId);
  }, [images, queryImageId, lightboxId]);

  const openStory = useCallback(
    (imageId: string) => {
      // Closing / post-close guard: a retargeted CLOSE tap must not reopen.
      if (lightboxClosingRef.current) return;
      if (performance.now() < reopenGuardUntilRef.current) return;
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
      restoreArchiveGallery(archiveRootRef.current);
      reopenGuardUntilRef.current =
        performance.now() + ARCHIVE_LIGHTBOX_REOPEN_GUARD_MS;
      setArchiveLightboxClickGuard(true);
      if (reopenGuardTimerRef.current) {
        window.clearTimeout(reopenGuardTimerRef.current);
      }
      reopenGuardTimerRef.current = window.setTimeout(() => {
        reopenGuardTimerRef.current = 0;
        setArchiveLightboxClickGuard(false);
      }, ARCHIVE_LIGHTBOX_REOPEN_GUARD_MS);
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
        // Wait out the reopen guard before focusing a card — focusing under a
        // still-settling dismiss tap can activate the button on mobile.
        const focusDelay = Math.max(0, ARCHIVE_LIGHTBOX_REOPEN_GUARD_MS - 80);
        window.setTimeout(() => {
          let attempts = 24;
          const restoreFocus = () => {
            const active = document.activeElement;
            // Someone already moved focus somewhere real — leave it alone.
            if (
              active &&
              active !== document.body &&
              !active.closest(".sb-viewer")
            ) {
              return;
            }
            const card =
              cardFor(lastOpenedIdRef.current) ?? cardFor(openerIdRef.current);
            card?.focus({ preventScroll: true });
            if (card && document.activeElement === card) return;
            if (--attempts > 0) requestAnimationFrame(restoreFocus);
          };
          restoreFocus();
        }, focusDelay);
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
    const gallery = archiveRootRef.current;
    lb.querySelector(".lightbox-close")?.classList.add("is-leaving");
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
    if (gallery) {
      gsap.killTweensOf(gallery);
      gsap.set(gallery, { willChange: "filter, opacity" });
      tl.to(
        gallery,
        {
          autoAlpha: 1,
          filter: "blur(0px)",
          duration: dur,
        },
        0,
      );
    }
    if (backdrop) {
      const blur = { px: LB_BACKDROP_BLUR_PX };
      tl.to(
        backdrop,
        {
          backgroundColor: lbBackdropClosed(),
          duration: dur,
        },
        0,
      );
      tl.to(
        blur,
        {
          px: 0,
          duration: dur,
          onUpdate: () => applyBackdropBlur(backdrop, blur.px),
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

    let cancelled = false;
    let started = false;
    let observer: MutationObserver | null = null;
    let tl: gsap.core.Timeline | null = null;

    const gallery = archiveRootRef.current;

    const snapOpen = (
      backdrop: HTMLElement | null,
      chrome: NodeListOf<HTMLElement>,
    ) => {
      if (backdrop) {
        applyBackdropBlur(backdrop, LB_BACKDROP_BLUR_PX);
        gsap.set(backdrop, { backgroundColor: lbBackdropOpen() });
      }
      if (chrome.length) gsap.set(chrome, { autoAlpha: 1 });
      hideArchiveGallery(gallery);
    };

    if (
      gallery &&
      !reduceMotionRef.current &&
      !lightboxEnteredRef.current
    ) {
      gsap.killTweensOf(gallery);
      gsap.set(gallery, {
        autoAlpha: 1,
        filter: "blur(0px)",
        willChange: "filter, opacity",
      });
      gsap.to(gallery, {
        autoAlpha: 0,
        filter: `blur(${ARCHIVE_LIGHTBOX_GALLERY_BLUR_PX}px)`,
        duration: ARCHIVE_LIGHTBOX_FADE_S,
        ease: "power2.out",
        onComplete: () => hideArchiveGallery(gallery),
      });
    } else if (
      gallery &&
      (reduceMotionRef.current || lightboxEnteredRef.current)
    ) {
      hideArchiveGallery(gallery);
    }

    const start = () => {
      if (cancelled || started) return;
      const lb = lightboxLayerRef.current;
      const backdrop = lb ? lightboxBackdrop(lb) : null;
      // Viewer is a dynamic chunk — the backdrop can mount after this effect.
      if (!lb || !backdrop) {
        if (lb && !observer) {
          observer = new MutationObserver(() => start());
          observer.observe(lb, { childList: true, subtree: true });
        }
        return;
      }
      started = true;
      observer?.disconnect();
      observer = null;

      const chrome = lightboxChrome(lb);
      lightboxTransitionTlRef.current?.kill();

      if (reduceMotionRef.current) {
        snapOpen(backdrop, chrome);
        lightboxEnteredRef.current = true;
        return;
      }

      // Strict Mode remounts once; replaying enter from opacity 0 flashes the viewer.
      if (lightboxEnteredRef.current) {
        snapOpen(backdrop, chrome);
        return;
      }
      lightboxEnteredRef.current = true;

      // Grid motion is frozen before this runs, so the blur can ease in with the wash.
      applyBackdropBlur(backdrop, 0);
      gsap.set(backdrop, { backgroundColor: lbBackdropClosed() });
      if (chrome.length) gsap.set(chrome, { autoAlpha: 0 });

      tl = gsap.timeline({ defaults: { ease: "power2.out" } });
      lightboxTransitionTlRef.current = tl;
      const blur = { px: 0 };
      tl.to(
        backdrop,
        {
          backgroundColor: lbBackdropOpen(),
          duration: ARCHIVE_LIGHTBOX_FADE_S,
        },
        0,
      );
      tl.to(
        blur,
        {
          px: LB_BACKDROP_BLUR_PX,
          duration: ARCHIVE_LIGHTBOX_FADE_S,
          onUpdate: () => applyBackdropBlur(backdrop, blur.px),
        },
        0,
      );
      if (chrome.length) {
        tl.to(chrome, { autoAlpha: 1, duration: ARCHIVE_LIGHTBOX_FADE_S }, 0.04);
      }
    };

    start();
    return () => {
      cancelled = true;
      observer?.disconnect();
      tl?.kill();
      if (gallery) gsap.killTweensOf(gallery);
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
          preloadImages={archiveWarmupImages(images)}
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
        inert={lightboxId !== null || bookPopupOpen ? true : undefined}
      >
        <div ref={archiveMainLayerRef} className="sb-archive__layer">
          <ArchiveInfiniteWorld
            images={images}
            onOpen={openStory}
            enabled={lightboxIndex === null}
            animateIntro={animateWorldIntro}
            onIntroComplete={() => {
              worldIntroPlayed = true;
              setAnimateWorldIntro(false);
              if (!isSiteBooted()) {
                markSiteBooted({ pendingNavReveal: true });
              }
              if (!bookPopupEligibleRef.current) return;
              bookPopupEligibleRef.current = false;
              if (bookPopupTimerRef.current) {
                window.clearTimeout(bookPopupTimerRef.current);
              }
              bookPopupTimerRef.current = window.setTimeout(() => {
                bookPopupTimerRef.current = 0;
                setBookPopupOpen(true);
              }, BOOK_POPUP_DELAY_MS);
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
      {bookPopupOpen && lightboxIndex === null ? (
        <BookLandingPopup onClose={() => setBookPopupOpen(false)} />
      ) : null}
      </>
      ) : null}
    </>
  );
}
