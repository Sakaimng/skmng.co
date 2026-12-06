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
import { hideSiteChrome } from "@/lib/siteChrome";
import {
  WORK_RETURN_DIRECTORY_EVENT,
  consumeWorkProjectEnter,
  consumeWorkReturnEnter,
} from "@/lib/workNavEvents";
import { safeSessionStorage } from "@/lib/safeStorage";

const SITE_BOOT_STORAGE_KEY = "skmng-site-booted";

/** Soft-nav return to `/` — match archive leave blur for a mirrored enter. */
const HOME_ENTER_BLUR_PX = 14;
const HOME_ENTER_DURATION_S = 0.42;

/** `ArchiveExperience` fades the grid, then calls `detail.onComplete`. */
export const ARCHIVE_LEAVE_OUTRO_EVENT = "skmng:archive-leave-outro";

/** @deprecated Old home gallery leave — kept so stray listeners do not throw. */
export const HOME_LEAVE_OUTRO_EVENT = "skmng:home-leave-outro";

/** `InfoExperience` blurs + fades page content, then calls `detail.onComplete`. */
export const INFO_LEAVE_OUTRO_EVENT = "skmng:info-leave-outro";

/** `WorkExperience` blurs + fades page content, then calls `detail.onComplete`. */
export const WORK_LEAVE_OUTRO_EVENT = "skmng:work-leave-outro";

type LeaveOutroDetail = {
  onComplete?: () => void;
};

type PageTransitionContextValue = {
  navigate: (href: string) => void;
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
  const pathname = usePathname();
  const overlayRef = useRef<HTMLDivElement>(null);
  const pageShellRef = useRef<HTMLDivElement>(null);
  const currentPathRef = useRef(pathname);
  const navigatingRef = useRef(false);

  useEffect(() => {
    if (pathname !== "/") {
      safeSessionStorage.setItem(SITE_BOOT_STORAGE_KEY, "1");
    }
  }, [pathname]);

  useLayoutEffect(() => {
    if (currentPathRef.current === pathname) return;

    currentPathRef.current = pathname;

    if (!navigatingRef.current) return;

    const targets = getPageTargets();
    if (!targets.length) {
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

    if (/^\/project\/[^/]+$/.test(pathname) && consumeWorkProjectEnter()) {
      gsap.killTweensOf(targets);
      gsap.set(targets, { autoAlpha: 1 });
      navigatingRef.current = false;
      return;
    }

    if (pathname === "/project" && consumeWorkReturnEnter()) {
      gsap.killTweensOf(targets);
      gsap.set(targets, { autoAlpha: 1 });
      navigatingRef.current = false;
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
  }, [pathname]);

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

    const onReloadKey = (event: KeyboardEvent) => {
      if (!isReloadKeyboardEvent(event)) return;
      event.preventDefault();
      runHardRefreshOutro(pageShell, overlay, () => {
        window.location.reload();
      });
    };

    const onPageHide = () => {
      if (isHardRefreshOutroRunning()) return;
      applyHardRefreshOutroInstant(pageShell, overlay);
    };

    window.addEventListener("keydown", onReloadKey);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("keydown", onReloadKey);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, []);

  const navigate = useCallback(
    (href: string) => {
      if (href === currentPathRef.current || navigatingRef.current) return;
      navigatingRef.current = true;
      // Fetch the next RSC payload while the existing leave animation runs.
      router.prefetch(href);
      const targets = getPageTargets();

      if (!targets.length) {
        navigatingRef.current = false;
        router.push(href);
        return;
      }

      if (currentPathRef.current === "/" && href !== "/") {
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
                router.push(href);
              },
            },
          }),
        );
        return;
      }

      if (
        (currentPathRef.current === "/info-contact" && href !== "/info-contact") ||
        (currentPathRef.current.startsWith("/journal") && !href.startsWith("/journal"))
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
                router.push(href);
              },
            },
          }),
        );
        return;
      }

      if (
        /^\/project\/[^/]+$/.test(currentPathRef.current) &&
        href === "/project"
      ) {
        window.dispatchEvent(
          new CustomEvent<LeaveOutroDetail>(WORK_RETURN_DIRECTORY_EVENT, {
            detail: {
              onComplete: () => {
                router.push(href);
              },
            },
          }),
        );
        return;
      }

      if (
        currentPathRef.current.startsWith("/project") &&
        !href.startsWith("/project")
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
                router.push(href);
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
          router.push(href);
        },
      });
    },
    [router],
  );

  const value = useMemo(() => ({ navigate }), [navigate]);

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
