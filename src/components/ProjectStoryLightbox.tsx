"use client";

import { useCallback, useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { gsap } from "gsap";

import { ArchiveStoryViewer } from "@/components/ArchiveStoryViewer";
import type { AssetImage } from "@/lib/assets";
import {
  hideSiteChrome,
  restoreSiteChromeVisibility,
} from "@/lib/siteChrome";

const FADE_S = 0.28;
const BACKDROP_BLUR = "blur(var(--glass-blur-regular, 28px))";

function backdropRgb() {
  return document.documentElement.classList.contains("dark")
    ? "0, 0, 0"
    : "255, 255, 255";
}

function syncBackdropFilter(el: HTMLElement) {
  el.style.setProperty("-webkit-backdrop-filter", el.style.backdropFilter);
}

/**
 * The home-page lightbox, opened over a project. Same viewer, blur, ruler,
 * and fade. Chrome hides while it is open and returns when it closes.
 */
export function ProjectStoryLightbox({
  images,
  initialIndex,
  onClose,
}: {
  images: AssetImage[];
  initialIndex: number;
  onClose: () => void;
}) {
  const titleId = useId();
  const layerRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const reduceMotionRef = useRef(false);

  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useLayoutEffect(() => {
    reduceMotionRef.current = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    hideSiteChrome();
    const lb = layerRef.current;
    const backdrop = lb?.querySelector<HTMLElement>(".sb-viewer__backdrop");
    const chrome = lb?.querySelectorAll<HTMLElement>(
      ".sb-viewer__shell, .lightbox-close, .lightbox-progress",
    );
    const openColor = `rgba(${backdropRgb()}, 0.58)`;

    const snapOpen = () => {
      if (backdrop) {
        gsap.set(backdrop, {
          backdropFilter: BACKDROP_BLUR,
          backgroundColor: openColor,
        });
        syncBackdropFilter(backdrop);
      }
      if (chrome?.length) gsap.set(chrome, { autoAlpha: 1 });
    };

    if (reduceMotionRef.current || !backdrop) {
      snapOpen();
      return () => {
        restoreSiteChromeVisibility();
      };
    }

    gsap.set(backdrop, {
      backdropFilter: BACKDROP_BLUR,
      backgroundColor: `rgba(${backdropRgb()}, 0)`,
    });
    syncBackdropFilter(backdrop);
    if (chrome?.length) gsap.set(chrome, { autoAlpha: 0 });

    const tl = gsap.timeline({ defaults: { ease: "power2.out" } });
    tl.to(backdrop, { backgroundColor: openColor, duration: FADE_S }, 0);
    if (chrome?.length) tl.to(chrome, { autoAlpha: 1, duration: FADE_S }, 0.04);

    return () => {
      tl.kill();
      restoreSiteChromeVisibility();
    };
  }, []);

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    const lb = layerRef.current;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (lb) gsap.set(lb, { autoAlpha: 0, pointerEvents: "none" });
      onCloseRef.current();
    };

    if (reduceMotionRef.current || !lb) {
      finish();
      return;
    }

    const backdrop = lb.querySelector<HTMLElement>(".sb-viewer__backdrop");
    const chrome = lb.querySelectorAll<HTMLElement>(
      ".sb-viewer__shell, .lightbox-close, .lightbox-progress",
    );
    lb.querySelector(".lightbox-close")?.classList.add("is-leaving");
    const dur = FADE_S * 0.85;
    const safety = window.setTimeout(finish, Math.ceil(dur * 1000) + 320);
    const tl = gsap.timeline({
      defaults: { ease: "power2.inOut" },
      onComplete: () => {
        window.clearTimeout(safety);
        finish();
      },
    });
    if (chrome.length) tl.to(chrome, { autoAlpha: 0, duration: dur }, 0);
    if (backdrop) {
      tl.to(
        backdrop,
        { backgroundColor: `rgba(${backdropRgb()}, 0)`, duration: dur },
        0,
      );
    } else {
      tl.to(lb, { autoAlpha: 0, duration: dur }, 0);
    }
  }, []);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div ref={layerRef} className="sb-viewer-layer">
      <ArchiveStoryViewer
        images={images}
        initialIndex={initialIndex}
        onClose={requestClose}
        onChangeIndex={() => {}}
        titleId={titleId}
      />
    </div>,
    document.body,
  );
}
