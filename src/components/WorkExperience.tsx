"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { gsap } from "gsap";

import dynamic from "next/dynamic";
import {
  WorkHoverBackground,
  type WorkHoverBackgroundHandle,
} from "@/components/WorkHoverBackground";
import { WORK_LEAVE_OUTRO_EVENT } from "@/components/PageTransitionProvider";

const ProjectGallery = dynamic(
  () =>
    import("@/components/ProjectGallery").then((m) => m.ProjectGallery),
  { ssr: false },
);

const WorkProjectScroll = dynamic(
  () =>
    import("@/components/WorkProjectScroll").then(
      (m) => m.WorkProjectScroll,
    ),
  { ssr: false },
);

import {
  clearWorkTitlePins,
  readWorkTitlePins,
  saveWorkTitlePins,
  type WorkTitlePins,
} from "@/lib/workTitlePin";
import {
  clearWorkActiveSlug,
  clearWorkEntryCover,
  consumeWorkReturnReveal,
  consumeWorkProjectTitleReveal,
  dispatchWorkProjectLoading,
  markWorkProjectEnter,
  markWorkProjectTitleReveal,
  markWorkReturnEnter,
  markWorkReturnReveal,
  readWorkActiveSlug,
  saveWorkActiveSlug,
  WORK_RETURN_DIRECTORY_EVENT,
} from "@/lib/workNavEvents";
import type { WorkProject } from "@/lib/works";
import { groupProjectsByCategory, workProjectPath } from "@/lib/works";
import { localizeHref } from "@/lib/localePath";
import { useLocale } from "@/components/LocaleProvider";
import { setWorkChrome } from "@/lib/workChrome";
import {
  resetWorkChromeRegistry,
  syncWorkChromeRegistry,
} from "@/lib/workChromeStore";
import { workTitleRefs } from "@/lib/workTitleRefs";

const WORK_CLIP_VISIBLE = "inset(0% 0% 0% 0%)";
/** Pre-reveal state: clipped from the top so the title reveals bottom→top (slides
 *  up) as the clip opens. Opacity stays 1 throughout — the clip alone hides it,
 *  so there's no opacity toggling (which caused the double-blink). */
const WORK_CLIP_REVEAL_HIDDEN = "inset(100% 0% 0% 0%)";
const WORK_TITLE_REVEAL_IN_S = 0.58;
const WORK_OVERLAY_IN_S = 0.32;
const WORK_OVERLAY_OUT_S = 0.32;
/** Brief cover hold — hero decode already gates the lift separately. */
const WORK_PROJECT_LOAD_HOLD_S = 0.2;
const WORK_LEAVE_OUTRO_S = 0.4;
const WORK_LEAVE_BLUR_PX = 14;
const WORK_RETURN_PAGE_FADE_S = 0.34;
const WORK_TITLE_LANDING_S = 0.38;
const WORK_TITLE_LANDING_STAGGER_S = 0.04;
const WORK_TITLE_LANDING_LEAD_S = 0.04;

type WorkExperienceProps = {
  projects: WorkProject[];
  selectedSlug: string | null;
};

function hideProjectTitleForReveal(el: HTMLElement) {
  gsap.killTweensOf(el);
  gsap.set(el, {
    clipPath: WORK_CLIP_REVEAL_HIDDEN,
    autoAlpha: 1,
    visibility: "visible",
    willChange: "clip-path",
  });
}

function finishProjectTitleReveal(el: HTMLElement) {
  gsap.set(el, {
    clipPath: WORK_CLIP_VISIBLE,
    clearProps: "opacity,visibility,willChange,clip-path",
  });
}

function countDirectoryLandingItems(groups: ReturnType<typeof groupProjectsByCategory>) {
  return groups.reduce(
    (count, group) => count + 1 + group.projects.length,
    0,
  );
}

function workDirectoryLandingDurationMs(itemCount: number) {
  if (itemCount <= 0) return 0;
  const lastDelay =
    (itemCount - 1) * WORK_TITLE_LANDING_STAGGER_S + WORK_TITLE_LANDING_LEAD_S;
  return (lastDelay + WORK_TITLE_LANDING_S) * 1000;
}

/** Drop project page from transition targets so GSAP cannot restore its opacity during /work enter. */
function detachProjectPageBeforeWorkReturn(root: HTMLDivElement | null) {
  if (!root) return;
  gsap.killTweensOf(root);
  gsap.set(root, { autoAlpha: 0, visibility: "hidden" });
  root.dataset.workLeaving = "1";
  root.removeAttribute("data-page-content");
}

export function WorkExperience({ projects, selectedSlug }: WorkExperienceProps) {
  const router = useRouter();
  const { locale } = useLocale();
  const rootRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const standaloneTitleRef = useRef<HTMLParagraphElement>(null);
  const titleRevealTlRef = useRef<gsap.core.Timeline | null>(null);
  const titleRevealInProgressRef = useRef(false);
  const overlayOutTlRef = useRef<gsap.core.Tween | null>(null);
  const bgRef = useRef<WorkHoverBackgroundHandle>(null);
  const titlePinRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const leaveTlRef = useRef<gsap.core.Timeline | null>(null);
  const selectingRef = useRef(false);
  const returningToDirectoryRef = useRef(false);
  const returnDirectoryChromeRef = useRef(false);
  const hoverSlugRef = useRef<string | null>(null);

  // NOTE: pins + pending-reveal must start null/false to match the server render
  // (sessionStorage is client-only — reading it in the initial state caused a
  // hydration mismatch on the directory). They're populated in layout effects
  // below, post-hydration.
  const [titlePins, setTitlePins] = useState<WorkTitlePins | null>(null);
  const [activeSlug, setActiveSlug] = useState<string | null>(selectedSlug ?? null);
  const [returningToDirectory, setReturningToDirectory] = useState(false);
  const [returnLandingActive, setReturnLandingActive] = useState(false);
  // NOTE: pending-reveal must start false to match the server render
  // (sessionStorage is client-only). The layout veil covers the handoff;
  // this flag is synced in a layout effect before paint.
  const [pendingProjectTitleReveal, setPendingProjectTitleReveal] = useState(false);
  const [titleRevealInProgress, setTitleRevealInProgress] = useState(false);
  const [entryBridgeSlug, setEntryBridgeSlug] = useState<string | null>(null);
  // Seed from the route slug. Soft-nav remounts this page already on
  // /series/[slug], so the slug-change sync below never runs and a null
  // start would leave hero-ready deferred — overlay + LOADING stuck.
  const [titleRevealSyncSlug, setTitleRevealSyncSlug] = useState<string | null>(
    selectedSlug ?? null,
  );

  const titleRevealSynced =
    !selectedSlug || titleRevealSyncSlug === selectedSlug;

  const categoryGroups = useMemo(
    () => groupProjectsByCategory(projects),
    [projects],
  );

  const displaySlug = activeSlug ?? selectedSlug;
  const activeProject =
    displaySlug != null
      ? projects.find((project) => project.slug === displaySlug) ?? null
      : null;

  /** The directory is the project gallery; hover plates only serve legacy paths. */
  const showWorkBackground = false;
  const showGallery = Boolean(selectedSlug && !returningToDirectory);
  const showDirectory = !selectedSlug || returningToDirectory;

  useLayoutEffect(() => {
    setWorkChrome(true);
  }, []);

  const getActiveProjectTitleEl = useCallback(() => {
    const slug = displaySlug ?? selectedSlug;
    if (slug && workTitleRefs.current.get(slug)) {
      return workTitleRefs.current.get(slug) ?? null;
    }
    return standaloneTitleRef.current;
  }, [displaySlug, selectedSlug]);

  const finishInitialHeroReady = useCallback(
    (options?: { syncOverlayFadeOut?: boolean }) => {
      setEntryBridgeSlug(null);
      clearWorkEntryCover();
      dispatchWorkProjectLoading(false, {
        fadeOutDuration: options?.syncOverlayFadeOut
          ? WORK_OVERLAY_OUT_S
          : undefined,
      });
    },
    [],
  );

  const fadeOverlayOut = useCallback(
    (onComplete?: () => void) => {
      const overlay = overlayRef.current;
      if (!overlay) {
        finishInitialHeroReady({ syncOverlayFadeOut: true });
        onComplete?.();
        return;
      }

      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;

      overlayOutTlRef.current?.kill();
      titleRevealTlRef.current?.kill();
      titleRevealTlRef.current = null;

      if (reduceMotion) {
        gsap.set(overlay, { autoAlpha: 0, visibility: "hidden" });
        overlayOutTlRef.current = null;
        finishInitialHeroReady();
        onComplete?.();
        return;
      }

      gsap.killTweensOf(overlay);
      // Case study is already in its final layout underneath this cover.
      gsap.set(overlay, { autoAlpha: 1, visibility: "visible" });
      overlayOutTlRef.current = gsap.to(overlay, {
        autoAlpha: 0,
        duration: WORK_OVERLAY_OUT_S,
        ease: "power2.inOut",
        onStart: () => {
          finishInitialHeroReady({ syncOverlayFadeOut: true });
        },
        onComplete: () => {
          gsap.set(overlay, { visibility: "hidden" });
          overlayOutTlRef.current = null;
          onComplete?.();
        },
      });
    },
    [finishInitialHeroReady],
  );

  const revealProjectTitleOutro = useCallback(() => {
    const overlay = overlayRef.current;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const runReveal = (titleEl: HTMLElement | null) => {
      titleRevealTlRef.current?.kill();
      titleRevealTlRef.current = null;
      overlayOutTlRef.current?.kill();
      overlayOutTlRef.current = null;

      if (!overlay) {
        titleRevealInProgressRef.current = false;
        finishInitialHeroReady();
        setPendingProjectTitleReveal(false);
        setTitleRevealInProgress(false);
        return;
      }

      // Case study pages have no floating title — fade the overlay out instead
      // of snapping it off (the snap caused a blank-frame blink before intro).
      if (reduceMotion || !titleEl) {
        titleRevealInProgressRef.current = false;
        setPendingProjectTitleReveal(false);
        setTitleRevealInProgress(false);
        if (titleEl) finishProjectTitleReveal(titleEl);
        if (reduceMotion) {
          gsap.set(overlay, { autoAlpha: 0, visibility: "hidden" });
          finishInitialHeroReady();
          return;
        }
        fadeOverlayOut();
        return;
      }

      titleRevealInProgressRef.current = true;
      setTitleRevealInProgress(true);

      gsap.killTweensOf(overlay);
      gsap.set(overlay, { autoAlpha: 1, visibility: "visible" });
      hideProjectTitleForReveal(titleEl);

      titleRevealTlRef.current = gsap.timeline({
        onComplete: () => {
          gsap.set(overlay, { autoAlpha: 0, visibility: "hidden" });
          finishProjectTitleReveal(titleEl);
          titleRevealInProgressRef.current = false;
          setPendingProjectTitleReveal(false);
          setTitleRevealInProgress(false);
          titleRevealTlRef.current = null;
        },
      });

      titleRevealTlRef.current.to(
        overlay,
        {
          autoAlpha: 0,
          duration: WORK_OVERLAY_OUT_S,
          onStart: () => {
            finishInitialHeroReady({ syncOverlayFadeOut: true });
          },
          ease: "power2.inOut",
        },
        0,
      );

      titleRevealTlRef.current.to(
        titleEl,
        {
          clipPath: WORK_CLIP_VISIBLE,
          duration: WORK_TITLE_REVEAL_IN_S,
          ease: "power3.out",
        },
        ">",
      );
    };

    runReveal(getActiveProjectTitleEl());
  }, [fadeOverlayOut, finishInitialHeroReady, getActiveProjectTitleEl]);

  const [seenSelectedSlug, setSeenSelectedSlug] = useState(selectedSlug);
  if (selectedSlug !== seenSelectedSlug) {
    setSeenSelectedSlug(selectedSlug);
    if (!selectedSlug) {
      setTitleRevealSyncSlug(null);
      setPendingProjectTitleReveal(false);
      setTitleRevealInProgress(false);
      setReturningToDirectory(false);
      setReturnLandingActive(false);
    } else {
      setTitleRevealSyncSlug(selectedSlug);
      setReturningToDirectory(false);
      setReturnLandingActive(false);
    }
  }

  useLayoutEffect(() => {
    if (!selectedSlug) {
      titleRevealInProgressRef.current = false;
      return;
    }

    const pendingReveal = consumeWorkProjectTitleReveal();
    // Session flag is consumed here so the overlay can lock before paint.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- title reveal must match the incoming slug before paint
    setPendingProjectTitleReveal(pendingReveal);

    const overlay = overlayRef.current;
    if (pendingReveal) {
      // Lock the layout veil before this commit paints the incoming case study.
      dispatchWorkProjectLoading(true);
      if (overlay) gsap.set(overlay, { autoAlpha: 1, visibility: "visible" });
    }
  }, [selectedSlug]);

  useLayoutEffect(() => {
    if (
      !pendingProjectTitleReveal ||
      !selectedSlug ||
      titleRevealInProgress ||
      titleRevealInProgressRef.current
    ) {
      return;
    }

    const titleEl = getActiveProjectTitleEl();
    if (!titleEl || gsap.isTweening(titleEl)) return;

    hideProjectTitleForReveal(titleEl);
  }, [
    getActiveProjectTitleEl,
    pendingProjectTitleReveal,
    selectedSlug,
    titleRevealInProgress,
  ]);

  useLayoutEffect(() => {
    if (selectedSlug) {
      selectingRef.current = false;
      returningToDirectoryRef.current = false;
      // Pins live in sessionStorage and must restore before the directory paints.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore pinned titles before paint
      setTitlePins(readWorkTitlePins());
      setActiveSlug(selectedSlug);
      saveWorkActiveSlug(selectedSlug);
      // Case study opens under the solid overlay — never restore the full-bleed
      // thumbnail bridge on the detail page (it reads as a one-frame flash).
      setEntryBridgeSlug(null);
      clearWorkEntryCover();
      return;
    }

    selectingRef.current = false;
    setEntryBridgeSlug(null);
    clearWorkEntryCover();
    // Directory remounts must not inherit a stuck project-loading veil.
    dispatchWorkProjectLoading(false, { fadeOutDuration: 0.01 });

    const storedPins = readWorkTitlePins();
    const storedActiveSlug = readWorkActiveSlug();
    if (storedPins) {
      setTitlePins(storedPins);
    }
    if (storedActiveSlug) {
      setActiveSlug(storedActiveSlug);
    }

    if (storedPins && consumeWorkReturnReveal()) {
      setReturnLandingActive(true);
    }

    if (returningToDirectoryRef.current || storedPins) {
      returningToDirectoryRef.current = false;
      if (returningToDirectory) setReturningToDirectory(false);
      return;
    }

    if (!selectingRef.current) {
      clearWorkTitlePins();
      clearWorkActiveSlug();
      setTitlePins(null);
      setActiveSlug(null);
    }

  }, [returningToDirectory, selectedSlug]);

  useEffect(() => {
    if (!returnLandingActive || selectedSlug) return;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduceMotion) {
      const frame = requestAnimationFrame(() => setReturnLandingActive(false));
      return () => cancelAnimationFrame(frame);
    }

    const durationMs = workDirectoryLandingDurationMs(
      countDirectoryLandingItems(categoryGroups),
    );
    const timer = window.setTimeout(() => {
      setReturnLandingActive(false);
    }, durationMs);

    return () => window.clearTimeout(timer);
  }, [categoryGroups, returnLandingActive, selectedSlug]);

  const handleProjectTransition = useCallback(
    (fromSlug: string, toSlug: string, commit: () => void) => {
      if (fromSlug === toSlug) {
        commit();
        return;
      }

      const nextPath = localizeHref(workProjectPath(toSlug), locale);
      router.prefetch(nextPath);
      const overlay = overlayRef.current;
      const fromTitle = workTitleRefs.current.get(fromSlug);
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const navigate = () => {
        saveWorkActiveSlug(toSlug);
        commit();
        markWorkProjectEnter();
        markWorkProjectTitleReveal();
        router.push(nextPath);
      };

      if (reduceMotion || !overlay) {
        navigate();
        return;
      }

      dispatchWorkProjectLoading(true);
      gsap.killTweensOf([overlay, fromTitle].filter(Boolean) as HTMLElement[]);
      gsap.set(overlay, { autoAlpha: 0, visibility: "visible" });

      const tl = gsap.timeline({ onComplete: navigate });

      tl.to(
        overlay,
        { autoAlpha: 1, duration: WORK_OVERLAY_IN_S, ease: "power2.inOut" },
        0,
      );

      if (fromTitle) {
        // Outgoing title slides DOWN and hides (top edge sweeps down), the
        // mirror of the incoming title's slide-up reveal. Opacity stays 1.
        gsap.set(fromTitle, {
          clipPath: WORK_CLIP_VISIBLE,
          autoAlpha: 1,
          willChange: "clip-path",
        });
        tl.to(
          fromTitle,
          {
            clipPath: WORK_CLIP_REVEAL_HIDDEN,
            duration: WORK_OVERLAY_IN_S,
            ease: "power3.inOut",
          },
          0,
        );
      }

      tl.to({}, { duration: WORK_PROJECT_LOAD_HOLD_S });
    },
    [locale, router],
  );

  const captureTitlePins = useCallback(() => {
    const pins: WorkTitlePins = {};
    titlePinRefs.current.forEach((anchor, slug) => {
      const rect = anchor.getBoundingClientRect();
      pins[slug] = { top: rect.top, left: rect.left };
    });
    return pins;
  }, []);

  useLayoutEffect(() => {
    if (selectedSlug) {
      returnDirectoryChromeRef.current = false;
      return;
    }
    if (!titlePins || returnDirectoryChromeRef.current) return;

    returnDirectoryChromeRef.current = true;

    hoverSlugRef.current = null;
    bgRef.current?.setActive(null, true);

    let outerRaf = 0;
    let innerRaf = 0;
    const syncPins = () => {
      const next = captureTitlePins();
      if (Object.keys(next).length === 0) return;
      saveWorkTitlePins(next);
      setTitlePins(next);
    };

    outerRaf = requestAnimationFrame(() => {
      innerRaf = requestAnimationFrame(syncPins);
    });

    return () => {
      cancelAnimationFrame(outerRaf);
      cancelAnimationFrame(innerRaf);
    };
  }, [captureTitlePins, selectedSlug, titlePins]);

  const setHoverSlug = useCallback(
    (slug: string | null) => {
      if (
        selectedSlug ||
        selectingRef.current ||
        entryBridgeSlug ||
        hoverSlugRef.current === slug
      ) {
        return;
      }
      hoverSlugRef.current = slug;
      bgRef.current?.setActive(slug);
    },
    [entryBridgeSlug, selectedSlug],
  );

  const enterProject = useCallback(
    (slug: string) => {
      if (selectingRef.current || selectedSlug) return;

      const nextPath = localizeHref(workProjectPath(slug), locale);
      router.prefetch(nextPath);
      selectingRef.current = true;
      setEntryBridgeSlug(null);
      // Solid overlay only — a full-screen thumbnail bridge flashes on open.
      clearWorkEntryCover();

      hoverSlugRef.current = slug;
      bgRef.current?.setActive(slug, true);

      // The gallery directory has no pinned title geometry — clear legacy pins.
      clearWorkTitlePins();
      setTitlePins(null);
      setActiveSlug(slug);
      saveWorkActiveSlug(slug);

      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const root = rootRef.current;
      const overlay = overlayRef.current;

      const navigate = () => {
        markWorkProjectEnter();
        markWorkProjectTitleReveal();
        router.push(nextPath);
      };

      // Cover remount with the layout veil after the leave (same handoff as before).
      const finishLeave = () => {
        dispatchWorkProjectLoading(true);
        if (overlay) gsap.set(overlay, { autoAlpha: 1, visibility: "visible" });
        navigate();
      };

      // Match homepage archive leave: blur + fade the directory, then push.
      if (reduceMotion || !root) {
        if (root) gsap.set(root, { autoAlpha: 0 });
        finishLeave();
        return;
      }

      leaveTlRef.current?.kill();
      gsap.killTweensOf(root);
      gsap.set(root, { filter: "blur(0px)", willChange: "filter, opacity" });
      leaveTlRef.current = gsap.timeline({
        defaults: { ease: "power2.inOut" },
        onComplete: () => {
          gsap.set(root, { clearProps: "filter,willChange" });
          leaveTlRef.current = null;
          finishLeave();
        },
      });
      leaveTlRef.current.to(
        root,
        {
          autoAlpha: 0,
          filter: `blur(${WORK_LEAVE_BLUR_PX}px)`,
          duration: WORK_LEAVE_OUTRO_S,
        },
        0,
      );
    },
    [locale, router, selectedSlug],
  );

  useEffect(() => {
    const onReturnDirectory = (event: Event) => {
      const { onComplete } =
        (event as CustomEvent<{ onComplete?: () => void }>).detail ?? {};
      if (!onComplete || !selectedSlug) {
        onComplete?.();
        return;
      }

      returningToDirectoryRef.current = true;

      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const finishReturn = () => {
        detachProjectPageBeforeWorkReturn(rootRef.current);
        markWorkReturnReveal();
        markWorkReturnEnter();
        onComplete();
      };

      const scroll = rootRef.current?.querySelector<HTMLElement>(
        ".work-project-scroll",
      );
      if (!scroll || reduceMotion) {
        finishReturn();
        return;
      }

      gsap.killTweensOf(scroll);
      gsap.set(scroll, { willChange: "opacity" });
      gsap.to(scroll, {
        autoAlpha: 0,
        duration: WORK_RETURN_PAGE_FADE_S,
        ease: "power2.inOut",
        onComplete: () => {
          gsap.set(scroll, { clearProps: "willChange" });
          finishReturn();
        },
      });
    };

    const onLeaveOutro = (event: Event) => {
      const { onComplete } =
        (event as CustomEvent<{ onComplete?: () => void }>).detail ?? {};
      if (!onComplete) return;

      clearWorkTitlePins();
      clearWorkActiveSlug();
      clearWorkEntryCover();
      resetWorkChromeRegistry();

      const root = rootRef.current;
      if (!root) {
        onComplete();
        return;
      }

      leaveTlRef.current?.kill();
      leaveTlRef.current = null;
      gsap.killTweensOf(root);

      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (reduceMotion) {
        gsap.to(root, {
          autoAlpha: 0,
          duration: 0.18,
          ease: "power2.in",
          onComplete,
        });
        return;
      }

      gsap.set(root, { filter: "blur(0px)", willChange: "filter, opacity" });

      leaveTlRef.current = gsap.timeline({
        defaults: { ease: "power2.inOut" },
        onComplete: () => {
          gsap.set(root, { clearProps: "filter,willChange" });
          leaveTlRef.current = null;
          onComplete();
        },
      });

      leaveTlRef.current.to(
        root,
        {
          autoAlpha: 0,
          filter: `blur(${WORK_LEAVE_BLUR_PX}px)`,
          duration: WORK_LEAVE_OUTRO_S,
        },
        0,
      );
    };

    window.addEventListener(
      WORK_RETURN_DIRECTORY_EVENT,
      onReturnDirectory as EventListener,
    );
    window.addEventListener(WORK_LEAVE_OUTRO_EVENT, onLeaveOutro as EventListener);
    return () => {
      window.removeEventListener(
        WORK_RETURN_DIRECTORY_EVENT,
        onReturnDirectory as EventListener,
      );
      window.removeEventListener(WORK_LEAVE_OUTRO_EVENT, onLeaveOutro as EventListener);
      leaveTlRef.current?.kill();
      leaveTlRef.current = null;
      titleRevealTlRef.current?.kill();
      titleRevealTlRef.current = null;
      titleRevealInProgressRef.current = false;
    };
  }, [selectedSlug]);

  useLayoutEffect(() => {
    syncWorkChromeRegistry({
      projects,
      interactive: !selectedSlug && showDirectory,
      clipHidden: Boolean(pendingProjectTitleReveal && selectedSlug),
      titleRevealInProgress,
      onSelect: enterProject,
      onHover: setHoverSlug,
    });
  }, [
    enterProject,
    pendingProjectTitleReveal,
    projects,
    selectedSlug,
    setHoverSlug,
    showDirectory,
    titleRevealInProgress,
  ]);

  const directoryList = (
    <ProjectGallery
      projects={projects}
      onSelect={enterProject}
      enabled={showDirectory && !selectedSlug}
    />
  );

  return (
    <>
      <div
        ref={rootRef}
        data-page-content
        className={[
          "relative min-h-[100dvh] bg-background",
          selectedSlug && !returningToDirectory
            ? "h-[100dvh] overflow-x-hidden overflow-y-auto overscroll-y-none"
            : "overflow-hidden",
        ].join(" ")}
      >
        {showWorkBackground ? (
          <WorkHoverBackground ref={bgRef} projects={projects} />
        ) : null}

        <div
          ref={overlayRef}
          className="work-project-transition-overlay pointer-events-none fixed inset-0 bg-background opacity-0 invisible"
          aria-hidden
        />

        {showGallery ? (
          <>
            {activeProject ? (
              <WorkProjectScroll
                key={selectedSlug}
                project={activeProject}
                projects={projects}
                scrollRootRef={rootRef}
                onAdvanceToNext={handleProjectTransition}
                onInitialHeroReady={() => {
                  if (pendingProjectTitleReveal) {
                    revealProjectTitleOutro();
                    return;
                  }

                  fadeOverlayOut();
                }}
                deferHeroReady={!titleRevealSynced}
              />
            ) : null}
          </>
        ) : null}

        {showDirectory ? directoryList : null}
      </div>
    </>
  );
}
