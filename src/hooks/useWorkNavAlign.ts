"use client";

import { useLayoutEffect, useRef } from "react";

const MOBILE_MQ = "(max-width: 767px)";
const WORK_NAV_LINK_SELECTOR = '[data-nav-href="/project"]';

/**
 * Pins work titles under the header nav on desktop (aligned with the Work link).
 * On mobile the mid-nav is a bottom dock, so the list starts at the vertical center
 * and uses the site gutter — clear of the language toggle.
 */
export function useWorkNavAlign(gapPx = 14, enabled = true) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!enabled) return;

    const list = ref.current;
    if (!list) return;

    const mobileMq = window.matchMedia(MOBILE_MQ);
    let raf = 0;

    const sync = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        list.style.position = "fixed";
        list.style.zIndex = "30";

        if (mobileMq.matches) {
          // Mid-page start: same visual hang as desktop, without the hidden center nav.
          const centerTop = window.innerHeight / 2 + gapPx;
          const gutter = getComputedStyle(document.documentElement)
            .getPropertyValue("--site-gutter-left")
            .trim();
          list.style.top = `${centerTop}px`;
          list.style.left = gutter || "2vw";
          list.style.right = "auto";
          return;
        }

        const headerNav = document.querySelector<HTMLElement>("header nav");
        if (!headerNav) return;

        const alignLink =
          headerNav.querySelector<HTMLElement>(WORK_NAV_LINK_SELECTOR) ??
          headerNav.querySelector<HTMLElement>(".nav-link");
        const navRect = headerNav.getBoundingClientRect();

        list.style.top = `${navRect.bottom + gapPx}px`;

        if (alignLink) {
          list.style.left = `${alignLink.getBoundingClientRect().left}px`;
          list.style.right = "auto";
          return;
        }

        const insetLeft = Math.max(window.innerWidth * 0.02, 16);
        list.style.left = `${insetLeft}px`;
        list.style.right = "auto";
      });
    };

    sync();

    const observer = new ResizeObserver(sync);
    const headerNav = document.querySelector<HTMLElement>("header nav");
    if (headerNav) observer.observe(headerNav);
    observer.observe(document.documentElement);
    window.addEventListener("resize", sync, { passive: true });
    mobileMq.addEventListener("change", sync);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("resize", sync);
      mobileMq.removeEventListener("change", sync);
      list.style.removeProperty("position");
      list.style.removeProperty("top");
      list.style.removeProperty("left");
      list.style.removeProperty("right");
      list.style.removeProperty("z-index");
    };
  }, [gapPx, enabled]);

  return ref;
}
