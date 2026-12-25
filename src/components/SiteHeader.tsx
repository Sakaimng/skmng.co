"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";

import { usePageTransition } from "@/components/PageTransitionProvider";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useLocale } from "@/components/LocaleProvider";
import { MobileNavDock } from "@/components/MobileNavDock";
import { SoundToggle } from "@/components/SoundToggle";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  getRouteLocaleFromPathname,
  localizePath,
  stripLocalePrefix,
} from "@/lib/i18n/routing";
import { NAV_ITEMS } from "@/lib/nav";
import { SCRAMBLE_CHARS } from "@/lib/scrambleChars";
import {
  hasHomePreloaderStarted,
  HOME_PRELOADER_START_EVENT,
  PRELOADER_COUNTER_DELAY_S,
} from "@/lib/homeBoot";
import { ARCHIVE_LIGHTBOX_IMAGE_QUERY } from "@/lib/archiveLightboxLink";
import {
  clearStaleDeferChromeRevealOnReload,
  hideSiteChrome,
  restoreSiteChromeVisibility,
  shouldDeferChromeReveal,
} from "@/lib/siteChrome";
import { clearWorkChrome, setWorkChrome } from "@/lib/workChrome";
import { WORK_PROJECT_LOADING_EVENT, WORK_NAV_LOADING_FADE_OUT_S } from "@/lib/workNavEvents";

const navItems = NAV_ITEMS;

const WORK_NAV_LOADING_FADE_IN_S = 0.22;
const WORK_NAV_LOADING_OPACITY = 0.88;
const MOBILE_MQ = "(max-width: 767px)";

/** The desktop (grid) or mobile (centred) loading label — whichever is on screen. */
function pickWorkLoadingEl(
  desktop: React.RefObject<HTMLSpanElement | null>,
  mobile: React.RefObject<HTMLSpanElement | null>,
) {
  return isMobileViewport() ? mobile.current : desktop.current;
}

function isMobileViewport() {
  return typeof window !== "undefined" && window.matchMedia(MOBILE_MQ).matches;
}

function resetNavTargetText(targets: HTMLElement[], itemLabels: string[]) {
  const labels = ["SKMNG", ...itemLabels];
  targets.forEach((el, i) => {
    const text = labels[i];
    if (text === undefined) return;
    el.replaceChildren(document.createTextNode(text));
  });
}

function resetNavItemText(els: HTMLElement[], itemLabels: string[]) {
  els.forEach((el, i) => {
    const text = itemLabels[i];
    if (text !== undefined) el.replaceChildren(document.createTextNode(text));
  });
}

// ─── Scramble ────────────────────────────────────────────────────────────────

function getForegroundColor(): string {
  if (typeof document === "undefined") return "#ffffff";
  const v = getComputedStyle(document.documentElement).getPropertyValue("--foreground").trim();
  return v || "#ffffff";
}

/** Fade inline nav red back to theme foreground, then drop inline color for `text-foreground`. */
function fadeNavLabelColorOut(el: HTMLElement) {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el.style.removeProperty("color");
    return;
  }
  gsap.killTweensOf(el);
  const fg = getForegroundColor();
  gsap.to(el, {
    color: fg,
    duration: 0.32,
    ease: "power2.out",
    onComplete: () => {
      el.style.removeProperty("color");
    },
  });
}

/** Type in `text` one character at a time; each new glyph scrambles briefly then locks (preloader SKMNG). */
function runTypewriterScrambleReveal(
  el: HTMLElement,
  text: string,
  options?: {
    /**
     * When true, fades an inline colour back to theme foreground after typing.
     * Brand SKMNG passes false and never sets inline colour — CSS
     * `--site-chrome-text` owns colour so the post-preloader handoff cannot blink.
     */
    fadeToForegroundWhenDone?: boolean;
    onDone?: () => void;
  },
): () => void {
  const fadeToForegroundWhenDone = options?.fadeToForegroundWhenDone === true;
  const onDone = options?.onDone;

  if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el.textContent = text;
    el.style.removeProperty("color");
    onDone?.();
    return () => {};
  }

  let cancelled = false;
  const timers: ReturnType<typeof setTimeout>[] = [];

  const clearAllTimers = () => {
    timers.forEach(clearTimeout);
    timers.length = 0;
  };

  const schedule = (fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    timers.push(id);
  };

  /** Pause after each settled character (typewriter cadence). */
  const CHAR_PAUSE_MS = 52;
  const SCRAMBLE_TICK_MS = 28;
  const SCRAMBLE_TICKS_PER_CHAR = 5;

  el.textContent = "";
  // Let CSS `--site-chrome-text` drive colour unless a caller opts into inline fade.
  if (fadeToForegroundWhenDone) {
    el.style.color = getForegroundColor();
  } else {
    el.style.removeProperty("color");
  }

  const finish = () => {
    if (cancelled) return;
    el.textContent = text;
    if (fadeToForegroundWhenDone) {
      el.style.color = getForegroundColor();
      fadeNavLabelColorOut(el);
    } else {
      el.style.removeProperty("color");
    }
    onDone?.();
  };

  const runChar = (i: number) => {
    if (cancelled) return;
    if (i >= text.length) {
      finish();
      return;
    }

    const ch = text[i]!;
    if (ch === " ") {
      el.textContent = text.slice(0, i + 1);
      schedule(() => runChar(i + 1), CHAR_PAUSE_MS);
      return;
    }

    let tick = 0;
    const scrambleStep = () => {
      if (cancelled) return;
      tick++;
      const prefix = text.slice(0, i);
      if (tick <= SCRAMBLE_TICKS_PER_CHAR) {
        const randomCh = SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]!;
        el.textContent = prefix + randomCh;
        schedule(scrambleStep, SCRAMBLE_TICK_MS);
      } else {
        el.textContent = text.slice(0, i + 1);
        schedule(() => runChar(i + 1), CHAR_PAUSE_MS);
      }
    };

    schedule(scrambleStep, SCRAMBLE_TICK_MS);
  };

  schedule(() => runChar(0), 0);

  return () => {
    cancelled = true;
    clearAllTimers();
    gsap.killTweensOf(el);
    el.textContent = text;
    el.style.removeProperty("color");
  };
}

// ─── Component ───────────────────────────────────────────────────────────────

export function SiteHeader({
  currentPath,
  playLandingReveal = false,
  onLandingRevealDone,
  isPreloading = false,
}: {
  currentPath: string;
  playLandingReveal?: boolean;
  onLandingRevealDone?: () => void;
  isPreloading?: boolean;
}) {
  const headerRef = useRef<HTMLElement>(null);
  const navBlurRef = useRef<HTMLElement>(null);
  const scrollHintWrapRef = useRef<HTMLDivElement>(null);
  const chromeTogglesWrapRef = useRef<HTMLDivElement>(null);
  const scrollHintTweenRef = useRef<gsap.core.Tween | null>(null);
  const workLoadingRef = useRef<HTMLSpanElement>(null);
  /** Mobile has no header grid (the nav lives in the dock) — own centred label. */
  const workLoadingMobileRef = useRef<HTMLSpanElement>(null);
  const workLoadingTweenRef = useRef<gsap.core.Tween | null>(null);
  const workLoadingFadeOutActiveRef = useRef(false);
  /** True once the label has faded in for the current loading session — prevents
   *  a re-fade flicker when the route changes (project→project) mid-load. */
  const workLoadingShownRef = useRef(false);
  const navRevealActiveRef = useRef(false);
  const { navigate } = usePageTransition();
  const { messages } = useLocale();
  const routeLocale = getRouteLocaleFromPathname(currentPath);
  const barePath = stripLocalePrefix(currentPath);
  const homeHref = localizePath("/", routeLocale);
  const navLabels = navItems.map((item) => messages.nav[item.key]);
  const navLabelsKey = navLabels.join("|");
  const navLabelsRef = useRef<string[]>(navLabels);
  const [workProjectLoading, setWorkProjectLoading] = useState(false);
  const [showWorkLoadingLabel, setShowWorkLoadingLabel] = useState(false);

  const isNavInteractive = !isPreloading;

  const workChromeDifference = /^\/project(\/|$)/.test(barePath);

  const pointerNavigationLockRef = useRef<string | null>(null);

  const activateNav = useCallback(
    (href: string) => {
      if (!isNavInteractive) return;
      navigate(href);
    },
    [isNavInteractive, navigate],
  );

  const handleNavPointerDown = useCallback(
    (href: string) => (event: React.PointerEvent<HTMLButtonElement>) => {
      if (!isNavInteractive) {
        event.preventDefault();
        return;
      }
      if (event.button !== 0) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

      pointerNavigationLockRef.current = href;
      event.preventDefault();
      activateNav(href);
    },
    [activateNav, isNavInteractive],
  );

  const handleNavClick = useCallback(
    (href: string) => () => {
      if (!isNavInteractive) return;
      if (pointerNavigationLockRef.current === href) {
        pointerNavigationLockRef.current = null;
        return;
      }

      activateNav(href);
    },
    [activateNav, isNavInteractive],
  );

  const cancelSkmngIntroRef = useRef<() => void>(() => {});
  /** Once the preloader typewriter has locked SKMNG, never hide/rewrite it again. */
  const skmngTypedRef = useRef(false);

  // ── Unmount cleanup ───────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      cancelSkmngIntroRef.current();
    };
  }, []);

  useEffect(() => {
    pointerNavigationLockRef.current = null;
  }, [currentPath]);

  useLayoutEffect(() => {
    const onWork = /^\/project(\/|$)/.test(barePath);
    if (onWork) {
      setWorkChrome(true);
      return;
    }
    clearWorkChrome();
  }, [barePath]);

  useEffect(() => {
    const fadeOutWorkLoadingLabel = (duration: number) => {
      const el = pickWorkLoadingEl(workLoadingRef, workLoadingMobileRef);
      if (!el) return;

      workLoadingFadeOutActiveRef.current = true;
      workLoadingShownRef.current = false;
      workLoadingTweenRef.current?.kill();

      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;

      if (reduceMotion) {
        gsap.set(el, { autoAlpha: 0 });
        workLoadingFadeOutActiveRef.current = false;
        setShowWorkLoadingLabel(false);
        return;
      }

      gsap.set(el, { visibility: "visible" });
      workLoadingTweenRef.current = gsap.to(el, {
        autoAlpha: 0,
        duration,
        ease: "power2.inOut",
        onComplete: () => {
          workLoadingTweenRef.current = null;
          workLoadingFadeOutActiveRef.current = false;
          setShowWorkLoadingLabel(false);
        },
      });
    };

    const onWorkLoading = (event: Event) => {
      const { loading, fadeOutDuration } =
        (event as CustomEvent<{ loading: boolean; fadeOutDuration?: number }>)
          .detail ?? {};
      const next = Boolean(loading);

      if (next) {
        workLoadingFadeOutActiveRef.current = false;
        // New loading session — fade in fresh (the route-change re-run holds steady).
        workLoadingShownRef.current = false;
        setWorkProjectLoading(true);
        setShowWorkLoadingLabel(true);
        return;
      }

      setWorkProjectLoading(false);

      fadeOutWorkLoadingLabel(
        typeof fadeOutDuration === "number"
          ? fadeOutDuration
          : WORK_NAV_LOADING_FADE_OUT_S,
      );
    };

    window.addEventListener(WORK_PROJECT_LOADING_EVENT, onWorkLoading as EventListener);
    return () => {
      window.removeEventListener(
        WORK_PROJECT_LOADING_EVENT,
        onWorkLoading as EventListener,
      );
    };
  }, []);

  useLayoutEffect(() => {
    if (!workProjectLoading || workLoadingFadeOutActiveRef.current) return;
    const el = pickWorkLoadingEl(workLoadingRef, workLoadingMobileRef);
    if (!el || !/^\/project\/[^/]+$/.test(barePath)) return;

    // Already faded in this loading session (route changed mid-load on a
    // project→project switch): hold at target opacity, never re-fade — re-running
    // fromTo({autoAlpha:0}) here snapped the visible label back to 0 (flicker).
    if (workLoadingShownRef.current) {
      workLoadingTweenRef.current?.kill();
      workLoadingTweenRef.current = null;
      gsap.set(el, { autoAlpha: WORK_NAV_LOADING_OPACITY });
      return;
    }

    workLoadingShownRef.current = true;
    workLoadingTweenRef.current?.kill();
    workLoadingTweenRef.current = null;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduceMotion) {
      gsap.set(el, { autoAlpha: WORK_NAV_LOADING_OPACITY });
      return;
    }

    workLoadingTweenRef.current = gsap.fromTo(
      el,
      { autoAlpha: 0 },
      {
        autoAlpha: WORK_NAV_LOADING_OPACITY,
        duration: WORK_NAV_LOADING_FADE_IN_S,
        ease: "power2.out",
      },
    );
  }, [barePath, workProjectLoading]);

  useEffect(() => {
    if (!/^\/project\/[^/]+$/.test(barePath)) {
      setWorkProjectLoading(false);
    }
  }, [barePath]);

  useEffect(() => {
    return () => {
      workLoadingTweenRef.current?.kill();
      workLoadingTweenRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const el = scrollHintWrapRef.current;
    if (!el) return;
    scrollHintTweenRef.current?.kill();
    scrollHintTweenRef.current = null;
    gsap.set(el, { autoAlpha: 0 });
  }, [currentPath, isPreloading]);

  useLayoutEffect(() => {
    const nav = navBlurRef.current;
    const scrollHint = scrollHintWrapRef.current;
    const chromeToggles = chromeTogglesWrapRef.current;
    if (!nav || !scrollHint) return;

    const mobileMq = window.matchMedia(MOBILE_MQ);

    const syncChromeX = () => {
      const firstNavLink = nav.querySelector<HTMLElement>(".nav-link");

      if (mobileMq.matches) {
        scrollHint.style.removeProperty("left");
        chromeToggles?.style.removeProperty("left");
      } else if (firstNavLink) {
        const left = `${firstNavLink.getBoundingClientRect().left}px`;
        scrollHint.style.left = left;
        if (chromeToggles) chromeToggles.style.left = left;
      } else {
        scrollHint.style.removeProperty("left");
        chromeToggles?.style.removeProperty("left");
      }
    };

    syncChromeX();

    const observer = new ResizeObserver(syncChromeX);
    observer.observe(nav);
    window.addEventListener("resize", syncChromeX);
    mobileMq.addEventListener("change", syncChromeX);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", syncChromeX);
      mobileMq.removeEventListener("change", syncChromeX);
    };
  }, [currentPath, isPreloading, playLandingReveal, isNavInteractive]);

  // ── Link hover — soft opacity fade (header chrome only; not contact links) ─
  // Stable deps: rebinding on every route change + clearProps caused a one-frame
  // nav label flicker on the first soft navigations.
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const HOVER_OPACITY = 0.46;
    const cleanups: Array<() => void> = [];

    header
      .querySelectorAll<HTMLElement>(".nav-split-target, .glitch-hover-target")
      .forEach((spanEl) => {
        if (spanEl.closest(".nav-link") || spanEl.closest(".scroll-hint-label")) return;

        const triggerEl =
          (spanEl.closest(
            'a, button, [role="button"], [role="link"], [data-glitch-hover-target]'
          ) as HTMLElement | null) ?? spanEl;

        gsap.set(spanEl, { opacity: 1, y: 0 });

        const onEnter = () => {
          if (navRevealActiveRef.current) return;
          gsap.killTweensOf(spanEl);
          if (reduceMotion) {
            gsap.set(spanEl, { opacity: HOVER_OPACITY });
            return;
          }
          gsap.to(spanEl, {
            opacity: HOVER_OPACITY,
            y: -0.5,
            duration: 0.48,
            ease: "power1.out",
          });
        };

        const onLeave = () => {
          gsap.killTweensOf(spanEl);
          if (reduceMotion) {
            gsap.set(spanEl, { opacity: 1, y: 0 });
            return;
          }
          gsap.to(spanEl, {
            opacity: 1,
            y: 0,
            duration: 0.58,
            ease: "power2.inOut",
          });
        };

        triggerEl.addEventListener("pointerenter", onEnter);
        triggerEl.addEventListener("pointerleave", onLeave);
        cleanups.push(() => {
          gsap.killTweensOf(spanEl);
          gsap.set(spanEl, { opacity: 1, y: 0 });
          triggerEl.removeEventListener("pointerenter", onEnter);
          triggerEl.removeEventListener("pointerleave", onLeave);
        });
      });

    return () => cleanups.forEach((fn) => fn());
  }, []);

  // Home → archive lightbox: keep chrome hidden across route change until the
  // archive lightbox fade brings it back (prevents one-frame nav flash).
  // Full reloads can leave a stale defer lock in sessionStorage — clear it
  // unless this load is a lightbox deep link.
  useLayoutEffect(() => {
    const keepForLightbox =
      typeof window !== "undefined" &&
      new URL(window.location.href).searchParams.has(
        ARCHIVE_LIGHTBOX_IMAGE_QUERY,
      );
    if (clearStaleDeferChromeRevealOnReload({ keepForLightbox })) {
      restoreSiteChromeVisibility();
      return;
    }
    if (!shouldDeferChromeReveal()) return;
    hideSiteChrome();
  }, [currentPath]);

  // Language switch: the nav words are rewritten imperatively by the reveal
  // animation, so push the new labels into the DOM without replaying it.
  useLayoutEffect(() => {
    const previous = navLabelsRef.current.join("|");
    navLabelsRef.current = navLabelsKey.split("|");
    if (previous === navLabelsKey) return;

    const header = headerRef.current;
    if (!header || isPreloading || navRevealActiveRef.current) return;
    const [, ...navTargets] = Array.from(
      header.querySelectorAll<HTMLElement>(".nav-split-target"),
    );
    resetNavItemText(navTargets, navLabelsRef.current);
  }, [navLabelsKey, isPreloading]);

  // ── Nav reveal ────────────────────────────────────────────────────────────
  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    const allTargets = Array.from(
      header.querySelectorAll<HTMLElement>(".nav-split-target"),
    );
    if (!allTargets.length) return;
    const [skmngTarget, ...navTargets] = allTargets;

    // ── Case 1: preloader is active ────────────────────────────────────────
    // Desktop: SKMNG is the real nav element, shown above the overlay. Nav
    // items stay hidden until the preloader finishes. The typewriter starts
    // with the counter. Mobile: no SKMNG nav label — only the preloader mark.
    if (isPreloading) {
      navTargets.forEach((el) => gsap.set(el, { autoAlpha: 0 }));

      if (skmngTarget && !isMobileViewport()) {
        // Already typed (Strict Mode / effect re-entry) — keep it on screen.
        if (skmngTypedRef.current) {
          gsap.set(skmngTarget, { autoAlpha: 1 });
          skmngTarget.style.removeProperty("color");
          return;
        }

        gsap.set(skmngTarget, { autoAlpha: 0 });
        cancelSkmngIntroRef.current();

        const startSkmngIntro = () => {
          gsap.set(skmngTarget, { autoAlpha: 1 });
          cancelSkmngIntroRef.current();
          cancelSkmngIntroRef.current = runTypewriterScrambleReveal(skmngTarget, "SKMNG", {
            fadeToForegroundWhenDone: false,
            onDone: () => {
              skmngTypedRef.current = true;
            },
          });
        };

        let introDelay: gsap.core.Tween | null = null;
        const onPreloaderStart = () => {
          introDelay?.kill();
          introDelay = gsap.delayedCall(PRELOADER_COUNTER_DELAY_S, startSkmngIntro);
        };

        window.addEventListener(HOME_PRELOADER_START_EVENT, onPreloaderStart);
        if (hasHomePreloaderStarted()) onPreloaderStart();

        return () => {
          window.removeEventListener(HOME_PRELOADER_START_EVENT, onPreloaderStart);
          introDelay?.kill();
          // Finish the visible word if we interrupt mid-type — do not hide it.
          cancelSkmngIntroRef.current();
          cancelSkmngIntroRef.current = () => {};
          if (skmngTarget.isConnected) {
            skmngTarget.textContent = "SKMNG";
            skmngTarget.style.removeProperty("color");
            gsap.set(skmngTarget, { autoAlpha: 1 });
            skmngTypedRef.current = true;
          }
        };
      }

      return;
    }

    // ── Case 2: no landing reveal (internal navigation, etc.) ─────────────
    if (!playLandingReveal) {
      // Preserve a preloader-typed SKMNG — rewriting it causes a one-frame blink.
      if (skmngTypedRef.current && skmngTarget) {
        resetNavItemText(navTargets, navLabelsRef.current);
        gsap.set(navTargets, { autoAlpha: 1 });
        gsap.set(skmngTarget, { autoAlpha: 1 });
      } else {
        resetNavTargetText(allTargets, navLabelsRef.current);
        gsap.set(allTargets, { autoAlpha: 1 });
      }
      if (shouldDeferChromeReveal()) {
        hideSiteChrome();
      }
      return;
    }

    // ── Case 3: post-preloader landing reveal ──────────────────────────────
    // SKMNG already finished typing in case 1 — do not rewrite, tween, or
    // clear styles on it. Any touch here shows up as a desktop blink.
    if (skmngTarget) {
      cancelSkmngIntroRef.current();
      cancelSkmngIntroRef.current = () => {};
      skmngTypedRef.current = true;
    }

    if (!navTargets.length) return;

    // CRITICAL: reset parent span opacity/visibility before wrapping the words.
    // Case 1 left navTargets at autoAlpha:0 via inline style. If we wrap and
    // animate them without resetting the parent, the animated words are visible
    // but their invisible parent container swallows them entirely.
    navTargets.forEach((el) => gsap.set(el, { autoAlpha: 1 }));
    resetNavItemText(navTargets, navLabelsRef.current);

    const allWords = navTargets.map((el, index) => {
      const word = document.createElement("span");
      word.className = "nav-split-word";
      word.textContent = navLabelsRef.current[index] ?? "";
      el.replaceChildren(word);
      return word;
    });

    navRevealActiveRef.current = true;

    gsap.set(allWords, { autoAlpha: 0, yPercent: 110 });
    gsap.to(allWords, {
      autoAlpha: 1,
      yPercent: 0,
      duration: 0.9,
      ease: "power3.out",
      stagger: 0.1,
      onComplete: () => {
        navRevealActiveRef.current = false;
        resetNavItemText(navTargets, navLabelsRef.current);
        gsap.set(navTargets, { autoAlpha: 1 });
        onLandingRevealDone?.();
      },
    });

    return () => {
      gsap.killTweensOf(allWords);
      navRevealActiveRef.current = false;
      // Always restore visible labels — interrupted tweens used to leave
      // Project/Journal/Info at autoAlpha 0 after refresh races.
      resetNavItemText(navTargets, navLabelsRef.current);
      gsap.set(navTargets, { autoAlpha: 1 });
    };
  }, [onLandingRevealDone, playLandingReveal, isPreloading]);

  return (
    <>
      {/* Language — fixed top-left (all viewports) */}
      <div
        ref={chromeTogglesWrapRef}
        className={`chrome-toggles-wrap fixed top-[var(--site-chrome-edge)] left-0 z-40 pointer-events-auto select-none pl-[var(--site-gutter-left)] max-md:hidden md:pl-0 ${
          workChromeDifference ? "work-chrome-difference" : ""
        } ${isPreloading ? "pointer-events-none opacity-0" : "opacity-100"}`}
      >
        <LanguageToggle />
      </div>

      {/* LIVE — top right */}
      <div
        className={`live-indicator-wrap fixed right-[var(--site-gutter-right)] top-[var(--site-chrome-edge)] z-40 flex items-center pointer-events-none select-none ${
          workChromeDifference ? "work-chrome-difference " : ""
        }${isPreloading ? "opacity-0" : "opacity-100"}`}
      >
        <span className="live-indicator flex items-center gap-2" aria-label={messages.a11y.live}>
          <span className="live-indicator-dot" aria-hidden />
          <span className="site-chrome-text font-semibold uppercase leading-none tracking-[0.14em]">
            {messages.chrome.online}
          </span>
        </span>
      </div>

      {/* Sound + light / dark — bottom right */}
      <div
        className={`theme-toggle-wrap fixed z-[70] pointer-events-none select-none ${
          workChromeDifference ? "work-chrome-difference" : ""
        } ${isPreloading ? "opacity-0" : "opacity-100"}`}
      >
        <SoundToggle />
        <ThemeToggle />
      </div>

      {/* Bottom-left scroll / swipe hint — home gallery; fades out on route change (stay mounted for CSS transition) */}
      <div
        ref={scrollHintWrapRef}
        className="scroll-hint-wrap fixed bottom-[var(--scroll-hint-bottom)] left-0 z-[60] flex flex-col gap-1.5 pointer-events-none max-md:left-[var(--site-gutter-left)] max-md:right-auto max-md:w-full max-md:max-w-[calc(100vw-4vw)] md:right-[var(--site-gutter-right)]"
        aria-hidden
      >
        <span className="scroll-hint-label site-chrome-text block w-fit font-semibold leading-none tracking-[0.14em]">
          {messages.chrome.scrollHint}
        </span>
        <div className="scroll-hint-track">
          <div className="scroll-hint-beam" />
        </div>
      </div>

      {/* Header — raised above preloader (z-[130]) while the preloader is active
          so the SKMNG nav element is visible at its final position throughout. */}
      <header
        ref={headerRef}
        data-nav-interactive={isNavInteractive ? "1" : "0"}
        data-preloading={isPreloading ? "1" : undefined}
        className={`fixed inset-0 pointer-events-none ${
          workChromeDifference ? "work-chrome-difference" : ""
        } ${isPreloading ? "z-[130]" : "z-50"}`}
      >
        {showWorkLoadingLabel ? (
          <span
            ref={workLoadingMobileRef}
            className="work-nav-loading site-chrome-text pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 uppercase leading-none tracking-[0.14em] md:hidden"
            aria-live="polite"
          >
            {messages.chrome.loading}
          </span>
        ) : null}
        {/* Desktop-only chrome grid. Mobile uses MobileNavDock; never surface
            the SKMNG nav label on small viewports (including preloader). */}
        <div className="absolute left-1/2 top-1/2 w-full -translate-x-1/2 -translate-y-1/2 max-md:hidden">
          <div className="siteWideGrid site-header-grid items-center">
            <button
              type="button"
              onPointerDown={handleNavPointerDown(homeHref)}
              onClick={handleNavClick(homeHref)}
              className={`nav-link site-chrome-text w-fit shrink-0 cursor-auto whitespace-nowrap leading-none transition md:col-start-1 md:justify-self-end ${
                isNavInteractive ? "pointer-events-auto" : "pointer-events-none"
              }`}
              aria-disabled={!isNavInteractive}
              aria-label={messages.a11y.homeLink}
              data-nav-href={homeHref}
            >
              <span className="nav-split-target inline-block overflow-hidden uppercase leading-none">
                SKMNG
              </span>
            </button>

            {showWorkLoadingLabel ? (
              <span
                ref={workLoadingRef}
                className="work-nav-loading site-chrome-text pointer-events-none uppercase leading-none tracking-[0.14em] max-md:hidden md:col-start-2 md:justify-self-center md:self-center"
                aria-live="polite"
              >
                {messages.chrome.loading}
              </span>
            ) : null}

            <nav
              ref={navBlurRef}
              className={`site-chrome-text flex w-max min-w-0 shrink items-center gap-3 md:col-start-3 md:justify-self-start ${
                isNavInteractive ? "pointer-events-auto" : "pointer-events-none"
              }`}
              aria-label={messages.a11y.mainNav}
            >
              {navItems.map((item) => {
                const itemHref = localizePath(item.href, routeLocale);
                const isCurrent =
                  barePath === item.href ||
                  barePath.startsWith(`${item.href}/`);
                return (
                  <button
                    key={item.href}
                    type="button"
                    onPointerDown={handleNavPointerDown(itemHref)}
                    onClick={handleNavClick(itemHref)}
                    aria-label={messages.nav[item.key]}
                    aria-current={isCurrent ? "page" : undefined}
                    aria-disabled={!isNavInteractive}
                    data-nav-href={itemHref}
                    className="nav-link site-chrome-text w-fit shrink-0 cursor-auto whitespace-nowrap leading-none transition"
                  >
                    <span
                      className={`nav-split-target nav-item-label inline-block overflow-hidden leading-none ${
                        isPreloading ? "opacity-0" : ""
                      }`}
                    >
                      {messages.nav[item.key]}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      <MobileNavDock
        currentPath={currentPath}
        interactive={isNavInteractive}
        hidden={isPreloading}
      />
    </>
  );
}
