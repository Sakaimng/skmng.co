"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { gsap } from "gsap";

import {
  isProjectCoverLocked,
  WORK_NAV_LOADING_FADE_OUT_S,
  WORK_PROJECT_LOADING_EVENT,
} from "@/lib/workNavEvents";

/**
 * Layout-level solid veil that survives /project → /project/[slug] remounts.
 * The per-page overlay dies with WorkExperience; without this, one frame of the
 * case study (or a blank page) flashes during the handoff.
 */
const VEIL_SAFETY_MS = 5000;

export function WorkTransitionVeil() {
  const veilRef = useRef<HTMLDivElement>(null);
  const tweenRef = useRef<gsap.core.Tween | null>(null);
  const safetyRef = useRef<number | null>(null);

  // Re-assert before paint. The route swap can wipe inline opacity for one frame
  // and reveal the incoming image blocks.
  useLayoutEffect(() => {
    const veil = veilRef.current;
    if (!veil || !isProjectCoverLocked()) return;
    gsap.set(veil, { autoAlpha: 1, visibility: "visible" });
  });

  useEffect(() => {
    const veil = veilRef.current;
    if (!veil) return;

    const clearSafety = () => {
      if (safetyRef.current != null) {
        window.clearTimeout(safetyRef.current);
        safetyRef.current = null;
      }
    };

    const hideVeil = (duration: number) => {
      clearSafety();
      tweenRef.current?.kill();
      tweenRef.current = null;

      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      if (reduceMotion || duration <= 0.02) {
        gsap.set(veil, { autoAlpha: 0, visibility: "hidden" });
        return;
      }

      gsap.set(veil, { visibility: "visible" });
      tweenRef.current = gsap.to(veil, {
        autoAlpha: 0,
        duration,
        ease: "power2.inOut",
        onComplete: () => {
          gsap.set(veil, { visibility: "hidden" });
          tweenRef.current = null;
        },
      });
    };

    const onLoading = (event: Event) => {
      const { loading, fadeOutDuration } =
        (event as CustomEvent<{ loading?: boolean; fadeOutDuration?: number }>)
          .detail ?? {};
      const next = Boolean(loading);
      tweenRef.current?.kill();
      tweenRef.current = null;
      clearSafety();

      if (next) {
        gsap.set(veil, { autoAlpha: 1, visibility: "visible" });
        // Never leave the solid veil up if hero-ready never fires.
        safetyRef.current = window.setTimeout(() => {
          hideVeil(WORK_NAV_LOADING_FADE_OUT_S);
        }, VEIL_SAFETY_MS);
        return;
      }

      hideVeil(
        typeof fadeOutDuration === "number"
          ? fadeOutDuration
          : WORK_NAV_LOADING_FADE_OUT_S,
      );
    };

    window.addEventListener(
      WORK_PROJECT_LOADING_EVENT,
      onLoading as EventListener,
    );
    return () => {
      window.removeEventListener(
        WORK_PROJECT_LOADING_EVENT,
        onLoading as EventListener,
      );
      clearSafety();
      tweenRef.current?.kill();
      tweenRef.current = null;
    };
  }, []);

  // ClassName must stay identical on server + client. Z-index lives in CSS
  // (`.work-transition-veil`) — do not put Tailwind z-* here (hydration drift).
  return (
    <div
      ref={veilRef}
      className="work-transition-veil pointer-events-none fixed inset-0 bg-background opacity-0 invisible"
      aria-hidden
    />
  );
}
