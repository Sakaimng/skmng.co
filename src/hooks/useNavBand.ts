"use client";

import { useLayoutEffect, useState } from "react";

export type NavBand = {
  /** Distance from the page root top to the open space above the nav. */
  aboveBottom: number;
  /** Distance from the page root top to the start of the space below the nav. */
  belowTop: number;
  ready: boolean;
};

const FALLBACK_HALF = 24;

/**
 * Measures the fixed mid-page nav band so page content can sit above and below it
 * without covering the links. Pass the page root element that owns the layout.
 */
export function useNavBand(
  rootRef: { current: HTMLElement | null },
  clearancePx = 20,
): NavBand {
  const [band, setBand] = useState<NavBand>({
    aboveBottom: 0,
    belowTop: 0,
    ready: false,
  });

  useLayoutEffect(() => {
    const measure = () => {
      const root = rootRef.current;
      if (!root) return;

      const rootRect = root.getBoundingClientRect();
      const header = document.querySelector<HTMLElement>(".site-header-grid");
      const headerRect = header?.getBoundingClientRect();
      // Ignore the desktop mid-nav while it is hidden (mobile dock layout).
      const headerReady = Boolean(
        header &&
          headerRect &&
          headerRect.height > 0 &&
          headerRect.width > 0 &&
          getComputedStyle(header).display !== "none",
      );

      const navTop = headerReady
        ? headerRect!.top
        : window.innerHeight / 2 - FALLBACK_HALF;
      const navBottom = headerReady
        ? headerRect!.bottom
        : window.innerHeight / 2 + FALLBACK_HALF;

      const aboveBottom = Math.max(0, navTop - rootRect.top - clearancePx);
      const belowTop = Math.max(0, navBottom - rootRect.top + clearancePx);

      setBand((prev) => {
        if (
          prev.ready &&
          prev.aboveBottom === aboveBottom &&
          prev.belowTop === belowTop
        ) {
          return prev;
        }
        return { aboveBottom, belowTop, ready: true };
      });
    };

    measure();
    const root = rootRef.current;
    const ro = new ResizeObserver(() => measure());
    if (root) ro.observe(root);

    const watchHeader = () => {
      const header = document.querySelector(".site-header-grid");
      if (header) ro.observe(header);
    };
    watchHeader();

    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("scroll", measure);

    const mo = new MutationObserver(() => {
      const header = document.querySelector(".site-header-grid");
      if (!header || header.getBoundingClientRect().height <= 0) return;
      watchHeader();
      measure();
      mo.disconnect();
    });
    mo.observe(document.body, { childList: true, subtree: true });

    const frame = requestAnimationFrame(() => {
      watchHeader();
      measure();
    });

    return () => {
      cancelAnimationFrame(frame);
      mo.disconnect();
      ro.disconnect();
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("scroll", measure);
    };
  }, [clearancePx, rootRef]);

  return band;
}
