"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { gsap } from "gsap";

import {
  ARCHIVE_LIGHTBOX_IMAGE_QUERY,
  shouldSkipArchiveEnterAnimations,
} from "@/lib/archiveLightboxLink";
import {
  applyHardRefreshOutroInstant,
  isHardRefreshOutroRunning,
  isReloadKeyboardEvent,
  runHardRefreshOutro,
} from "@/lib/hardRefreshOutro";
import {
  beginSoftNavChromeHandoff,
  flushSoftNavChromeHandoff,
} from "@/lib/chromeHandoff";
import { hideSiteChrome } from "@/lib/siteChrome";
import {
  WORK_RETURN_DIRECTORY_EVENT,
  consumeWorkProjectEnter,
  consumeWorkReturnEnter,
} from "@/lib/workNavEvents";
import {
  clearGraphSoftEnter,
  markGraphSoftEnter,
} from "@/lib/graphNav";
import { NAV_ITEMS } from "@/lib/nav";
import { safeSessionStorage } from "@/lib/safeStorage";
import {
  isJapanesePath,
  localizeHref,
  stripLocalePrefix,
} from "@/lib/localePath";

const SITE_BOOT_STORAGE_KEY = "skmng-site-booted";

/** Soft-nav return to `/` — match archive leave blur for a mirrored enter. */
const HOME_ENTER_BLUR_PX = 14;
const HOME_ENTER_DURATION_S = 0.42;

/** Soft-nav into `/graph` — mirror the exhibition leave blur. */
const GRAPH_ENTER_BLUR_PX = 14;
const GRAPH_ENTER_DURATION_S = 0.48;

/** `ArchiveExperience` fades the grid, then calls `detail.onComplete`. */
export const ARCHIVE_LEAVE_OUTRO_EVENT = "skmng:archive-leave-outro";

/** `InfoExperience` blurs + fades page content, then calls `detail.onComplete`. */
export const INFO_LEAVE_OUTRO_EVENT = "skmng:info-leave-outro";

/** `WorkExperience` blurs + fades page content, then calls `detail.onComplete`. */
export const WORK_LEAVE_OUTRO_EVENT = "skmng:work-leave-outro";

/** `GraphExperience` blurs + fades the exhibition, then calls `detail.onComplete`. */
export const GRAPH_LEAVE_OUTRO_EVENT = "skmng:graph-leave-outro";

type LeaveOutroDetail = {
  onComplete?: () => void;
};

type PageTransitionContextValue = {
  navigate: (href: string) => void;
  prefetch: (href: string) => void;
};

const PageTransitionContext = createContext<PageTransitionContextValue | null>(null);

function getPageTargets() {
  return Array.from(
    document.querySelectorAll<HTMLElement>(
      '[data-page-content]:not([data-work-leaving="1"])',
    ),
  );
}

export function PageTransitionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const rawPathname = usePathname() ?? "/";
  const pathname = stripLocalePrefix(rawPathname);
  const overlayRef = useRef<HTMLDivElement>(null);
  const pageShellRef = useRef<HTMLDivElement>(null);
  const currentPathRef = useRef(pathname);
  const rawPathRef = useRef(rawPathname);
  const navigatingRef = useRef(false);

  useEffect(() => {
    if (pathname !== "/") {
      safeSessionStorage.setItem(SITE_BOOT_STORAGE_KEY, "1");
    }
  }, [pathname]);

  useLayoutEffect(() => {
    if (currentPathRef.current === pathname) return;

    currentPathRef.current = pathname;
    rawPathRef.current = rawPathname;

    if (!navigatingRef.current) {
      // Hard navigations / back-forward still need a pending chrome flush if
      // something left the soft-nav lock on (should be rare).
      flushSoftNavChromeHandoff();
      return;
    }

    // Destination layout effects (SiteHeader work chrome, page archive bright)
    // have already run (children before parent). Flush deferred clears so we
    // never sit a frame with mix-blend snapped off, then back on.
    flushSoftNavChromeHandoff();

    const targets = getPageTargets();
    if (!targets.length) {
      clearGraphSoftEnter();
      navigatingRef.current = false;
      return;
    }

    // Soft-nav into `/` owns the page-content enter (blur fade). Do not kill
    // stage-local intro tweens on a cold first paint — that path never sets
    // navigatingRef, so this block does not run then.
    gsap.killTweensOf(targets);

    if (pathname === "/") {
      const hasLightboxQuery =
        typeof window !== "undefined" &&
        new URL(window.location.href).searchParams.has(ARCHIVE_LIGHTBOX_IMAGE_QUERY);
      if (shouldSkipArchiveEnterAnimations() || hasLightboxQuery) {
        hideSiteChrome();
        gsap.set(targets, { autoAlpha: 1, clearProps: "filter,willChange" });
        navigatingRef.current = false;
        return;
      }

      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      if (reduceMotion) {
        gsap.fromTo(
          targets,
          { autoAlpha: 0 },
          {
            autoAlpha: 1,
            duration: 0.2,
            ease: "power2.out",
            clearProps: "opacity,visibility,filter,willChange",
            onComplete: () => {
              navigatingRef.current = false;
            },
          },
        );
        return;
      }

      gsap.fromTo(
        targets,
        {
          autoAlpha: 0,
          filter: `blur(${HOME_ENTER_BLUR_PX}px)`,
          willChange: "filter, opacity",
        },
        {
          autoAlpha: 1,
          filter: "blur(0px)",
          duration: HOME_ENTER_DURATION_S,
          ease: "power2.out",
          clearProps: "opacity,visibility,filter,willChange",
          onComplete: () => {
            navigatingRef.current = false;
          },
        },
      );
      return;
    }

    if (/^\/series\/[^/]+$/.test(pathname) && consumeWorkProjectEnter()) {
      gsap.killTweensOf(targets);
      gsap.set(targets, { autoAlpha: 1 });
      navigatingRef.current = false;
      return;
    }

    if (pathname === "/series" && consumeWorkReturnEnter()) {
      gsap.killTweensOf(targets);
      gsap.set(targets, { autoAlpha: 1 });
      navigatingRef.current = false;
      return;
    }

    if (pathname === "/graph") {
      const finishGraphEnter = () => {
        clearGraphSoftEnter();
        navigatingRef.current = false;
        // If the enter tween was killed mid-blur, clearProps never ran —
        // force a clean slate so posters do not keep a light AA halo.
        const live = getPageTargets();
        if (live.length) {
          gsap.set(live, {
            autoAlpha: 1,
            clearProps: "filter,opacity,visibility,willChange",
          });
        }
      };
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      if (reduceMotion) {
        gsap.fromTo(
          targets,
          { autoAlpha: 0 },
          {
            autoAlpha: 1,
            duration: 0.2,
            ease: "power2.out",
            clearProps: "opacity,visibility,filter,willChange",
            onComplete: finishGraphEnter,
          },
        );
        // Safety: never leave navigatingRef stuck if the tween is killed.
        window.setTimeout(finishGraphEnter, 400);
        return;
      }

      gsap.fromTo(
        targets,
        {
          autoAlpha: 0,
          filter: `blur(${GRAPH_ENTER_BLUR_PX}px)`,
          willChange: "filter, opacity",
        },
        {
          autoAlpha: 1,
          filter: "blur(0px)",
          duration: GRAPH_ENTER_DURATION_S,
          ease: "power2.out",
          clearProps: "opacity,visibility,filter,willChange",
          onComplete: finishGraphEnter,
        },
      );
      window.setTimeout(finishGraphEnter, GRAPH_ENTER_DURATION_S * 1000 + 200);
      return;
    }

    gsap.fromTo(
      targets,
      { autoAlpha: 0, y: 10 },
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.28,
        ease: "power2.out",
        clearProps: "opacity,visibility,transform",
        onComplete: () => {
          navigatingRef.current = false;
        },
      },
    );
  }, [pathname, rawPathname]);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;

    gsap.set(overlay, { autoAlpha: 0 });
    return () => {
      gsap.killTweensOf(overlay);
    };
  }, []);

  useEffect(() => {
    const overlay = overlayRef.current;
    const pageShell = pageShellRef.current;

    const reloadSite = () => {
      if (isHardRefreshOutroRunning()) return;
      runHardRefreshOutro(pageShell, overlay, () => {
        window.location.reload();
      });
    };

    const onReloadKey = (event: KeyboardEvent) => {
      if (!isReloadKeyboardEvent(event)) return;
      event.preventDefault();
      reloadSite();
    };

    const onPageHide = () => {
      if (isHardRefreshOutroRunning()) return;
      applyHardRefreshOutroInstant(pageShell, overlay);
    };

    // Layout is measured at load. A settled viewport change rebuilds it.
    // Height-only shifts under 120px are left alone so a mobile browser bar
    // does not reload the page.
    const startWidth = window.innerWidth;
    const startHeight = window.innerHeight;
    let resizeTimer = 0;

    const onViewportResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        const widthChanged = window.innerWidth !== startWidth;
        const heightChanged =
          Math.abs(window.innerHeight - startHeight) >= 120;
        if (!widthChanged && !heightChanged) return;
        reloadSite();
      }, 220);
    };

    window.addEventListener("keydown", onReloadKey);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("resize", onViewportResize);
    return () => {
      window.clearTimeout(resizeTimer);
      window.removeEventListener("keydown", onReloadKey);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("resize", onViewportResize);
    };
  }, []);

  const localizeDest = useCallback((href: string) => {
    const destBare = stripLocalePrefix(href);
    const japanese =
      isJapanesePath(rawPathRef.current) ||
      (typeof document !== "undefined" &&
        document.documentElement.dataset.locale === "ja");
    return japanese ? localizeHref(destBare, "ja") : destBare;
  }, []);

  const prefetch = useCallback(
    (href: string) => {
      const dest = localizeDest(href);
      if (stripLocalePrefix(dest) === currentPathRef.current) return;
      router.prefetch(dest);
    },
    [localizeDest, router],
  );

  useEffect(() => {
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      prefetch("/");
      for (const item of NAV_ITEMS) prefetch(item.href);
    };
    const idleId = window.setTimeout(run, 1400);
    return () => {
      cancelled = true;
      window.clearTimeout(idleId);
    };
  }, [prefetch]);

  const navigate = useCallback(
    (href: string) => {
      const destBare = stripLocalePrefix(href);
      const dest = localizeDest(href);
      if (destBare === currentPathRef.current || navigatingRef.current) return;
      navigatingRef.current = true;
      // Hold light-mode chrome blend flags across the route swap (no one-frame snap).
      beginSoftNavChromeHandoff();
      // Soft-nav into /graph: provider owns enter — GraphExperience peeks this flag.
      if (destBare === "/graph") {
        markGraphSoftEnter();
      }
      // Fetch the next RSC payload while the existing leave animation runs.
      router.prefetch(dest);
      const targets = getPageTargets();

      if (!targets.length) {
        clearGraphSoftEnter();
        flushSoftNavChromeHandoff();
        navigatingRef.current = false;
        router.push(dest);
        return;
      }

      if (currentPathRef.current === "/" && destBare !== "/") {
        window.dispatchEvent(
          new CustomEvent<LeaveOutroDetail>(ARCHIVE_LEAVE_OUTRO_EVENT, {
            detail: {
              onComplete: () => {
                const leaveTargets = getPageTargets();
                if (leaveTargets.length) {
                  gsap.killTweensOf(leaveTargets);
                  gsap.set(leaveTargets, {
                    autoAlpha: 0,
                    filter: "none",
                    clearProps: "filter,willChange",
                  });
                }
                router.push(dest);
              },
            },
          }),
        );
        return;
      }

      if (
        (currentPathRef.current === "/info-contact" && destBare !== "/info-contact") ||
        (currentPathRef.current.startsWith("/journal") && !destBare.startsWith("/journal"))
      ) {
        window.dispatchEvent(
          new CustomEvent<LeaveOutroDetail>(INFO_LEAVE_OUTRO_EVENT, {
            detail: {
              onComplete: () => {
                const leaveTargets = getPageTargets();
                if (leaveTargets.length) {
                  gsap.killTweensOf(leaveTargets);
                  gsap.set(leaveTargets, { autoAlpha: 0, filter: "none" });
                }
                router.push(dest);
              },
            },
          }),
        );
        return;
      }

      if (currentPathRef.current === "/graph" && destBare !== "/graph") {
        let finished = false;
        const finishLeave = () => {
          if (finished) return;
          finished = true;
          const leaveTargets = getPageTargets();
          if (leaveTargets.length) {
            gsap.killTweensOf(leaveTargets);
            gsap.set(leaveTargets, { autoAlpha: 0, filter: "none" });
          }
          router.push(dest);
        };
        window.dispatchEvent(
          new CustomEvent<LeaveOutroDetail>(GRAPH_LEAVE_OUTRO_EVENT, {
            detail: { onComplete: finishLeave },
          }),
        );
        // If the leave listener never responds, do not trap navigation.
        window.setTimeout(finishLeave, 700);
        return;
      }

      if (
        /^\/series\/[^/]+$/.test(currentPathRef.current) &&
        destBare === "/series"
      ) {
        window.dispatchEvent(
          new CustomEvent<LeaveOutroDetail>(WORK_RETURN_DIRECTORY_EVENT, {
            detail: {
              onComplete: () => {
                router.push(dest);
              },
            },
          }),
        );
        return;
      }

      if (
        currentPathRef.current.startsWith("/series") &&
        !destBare.startsWith("/series")
      ) {
        window.dispatchEvent(
          new CustomEvent<LeaveOutroDetail>(WORK_LEAVE_OUTRO_EVENT, {
            detail: {
              onComplete: () => {
                const leaveTargets = getPageTargets();
                if (leaveTargets.length) {
                  gsap.killTweensOf(leaveTargets);
                  gsap.set(leaveTargets, { autoAlpha: 0, filter: "none" });
                }
                router.push(dest);
              },
            },
          }),
        );
        return;
      }

      gsap.killTweensOf(targets);
      gsap.to(targets, {
        duration: 0.18,
        startAt: { autoAlpha: 1 },
        autoAlpha: 0,
        ease: "power2.inOut",
        onComplete: () => {
          router.push(dest);
        },
      });
    },
    [localizeDest, router],
  );

  const value = useMemo(() => ({ navigate, prefetch }), [navigate, prefetch]);

  return (
    <PageTransitionContext.Provider value={value}>
      <div ref={pageShellRef} data-page-shell className="min-h-full">
        {children}
      </div>
      <div
        ref={overlayRef}
        data-hard-refresh-overlay
        className="pointer-events-none fixed inset-0 z-[9999] bg-background opacity-0 invisible"
        aria-hidden
      />
    </PageTransitionContext.Provider>
  );
}

export function usePageTransition() {
  const context = useContext(PageTransitionContext);

  if (!context) {
    throw new Error("usePageTransition must be used within PageTransitionProvider");
  }

  return context;
}
