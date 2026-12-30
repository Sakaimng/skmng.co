"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { gsap } from "gsap";

import dynamic from "next/dynamic";
import { GRAPH_LEAVE_OUTRO_EVENT } from "@/components/PageTransitionProvider";
import { useLocale } from "@/components/LocaleProvider";
import type { GraphPoster } from "@/lib/graph";
import { clearGraphSoftEnter, peekGraphSoftEnter } from "@/lib/graphNav";

const GraphPosterGallery = dynamic(
  () =>
    import("@/components/GraphPosterGallery").then(
      (m) => m.GraphPosterGallery,
    ),
  { ssr: false },
);

const GRAPH_LEAVE_OUTRO_S = 0.4;
const GRAPH_LEAVE_BLUR_PX = 14;
const GRAPH_HARD_INTRO_S = 0.55;
const GRAPH_HARD_INTRO_BLUR_PX = 14;

type GraphExperienceProps = {
  posters: GraphPoster[];
};

/**
 * Exhibition shell for `/graph`.
 * - Soft-nav enter: PageTransitionProvider blur-fades `[data-page-content]`
 * - Soft-nav leave: GRAPH_LEAVE_OUTRO_EVENT blur fade
 * - Hard load / refresh: local blur intro (never kills in-flight provider tweens)
 */
export function GraphExperience({ posters }: GraphExperienceProps) {
  const { messages } = useLocale();
  const rootRef = useRef<HTMLDivElement>(null);
  const leaveTlRef = useRef<gsap.core.Timeline | null>(null);
  const introTweenRef = useRef<gsap.core.Tween | null>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    // Soft-nav: provider owns the enter — do not start a competing intro.
    // Recover if the provider tween was killed mid-blur (halo / white edges).
    if (peekGraphSoftEnter()) {
      const recover = window.setTimeout(() => {
        gsap.set(root, {
          autoAlpha: 1,
          clearProps: "filter,opacity,visibility,willChange",
        });
        clearGraphSoftEnter();
      }, GRAPH_HARD_INTRO_S * 1000 + 280);
      return () => window.clearTimeout(recover);
    }

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (reduceMotion) {
      gsap.fromTo(
        root,
        { autoAlpha: 0 },
        {
          autoAlpha: 1,
          duration: 0.2,
          ease: "power2.out",
          clearProps: "opacity,visibility",
        },
      );
      return;
    }

    // fromTo only — never killTweensOf here (can cancel the soft-nav enter).
    introTweenRef.current = gsap.fromTo(
      root,
      {
        autoAlpha: 0,
        filter: `blur(${GRAPH_HARD_INTRO_BLUR_PX}px)`,
        willChange: "filter, opacity",
      },
      {
        autoAlpha: 1,
        filter: "blur(0px)",
        duration: GRAPH_HARD_INTRO_S,
        ease: "power2.out",
        clearProps: "filter,opacity,visibility,willChange",
        onComplete: () => {
          introTweenRef.current = null;
        },
      },
    );

    return () => {
      // Kill + clear — leave no mid-blur inline styles after Strict Mode remount.
      introTweenRef.current?.kill();
      introTweenRef.current = null;
      gsap.set(root, {
        clearProps: "filter,opacity,visibility,willChange",
      });
    };
  }, []);

  useEffect(() => {
    const onLeaveOutro = (event: Event) => {
      const { onComplete } =
        (event as CustomEvent<{ onComplete?: () => void }>).detail ?? {};
      if (!onComplete) return;

      const root = rootRef.current;
      if (!root) {
        onComplete();
        return;
      }

      introTweenRef.current?.kill();
      introTweenRef.current = null;
      leaveTlRef.current?.kill();
      leaveTlRef.current = null;
      gsap.killTweensOf(root);

      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;

      let completed = false;
      const finish = () => {
        if (completed) return;
        completed = true;
        onComplete();
      };

      if (reduceMotion) {
        gsap.to(root, {
          autoAlpha: 0,
          duration: 0.18,
          ease: "power2.in",
          onComplete: finish,
        });
        return;
      }

      gsap.set(root, { filter: "blur(0px)", willChange: "filter, opacity" });

      leaveTlRef.current = gsap.timeline({
        defaults: { ease: "power2.inOut" },
        onComplete: () => {
          gsap.set(root, { clearProps: "filter,willChange" });
          leaveTlRef.current = null;
          finish();
        },
      });

      leaveTlRef.current.to(
        root,
        {
          autoAlpha: 0,
          filter: `blur(${GRAPH_LEAVE_BLUR_PX}px)`,
          duration: GRAPH_LEAVE_OUTRO_S,
        },
        0,
      );

      // If unmount kills the timeline before onComplete, still unblock nav.
      window.setTimeout(finish, GRAPH_LEAVE_OUTRO_S * 1000 + 120);
    };

    window.addEventListener(GRAPH_LEAVE_OUTRO_EVENT, onLeaveOutro as EventListener);
    return () => {
      window.removeEventListener(
        GRAPH_LEAVE_OUTRO_EVENT,
        onLeaveOutro as EventListener,
      );
      leaveTlRef.current?.kill();
      leaveTlRef.current = null;
    };
  }, []);

  return (
    <div
      ref={rootRef}
      data-page-content
      className="relative h-full w-full overflow-hidden"
    >
      {!posters.length ? (
        <div className="graph-empty" role="status">
          {messages.graph.empty}
        </div>
      ) : (
        <GraphPosterGallery posters={posters} />
      )}
    </div>
  );
}
