"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import { SiteHeader } from "@/components/SiteHeader";
import { ARCHIVE_LIGHTBOX_IMAGE_QUERY } from "@/lib/archiveLightboxLink";
import { HOME_INTRO_SEEN_KEY } from "@/lib/homeBoot";
import {
  isSiteBooted,
  markSiteBooted,
  PENDING_NAV_REVEAL_KEY,
  SITE_BOOT_EVENT,
  SITE_BOOT_STORAGE_KEY,
} from "@/lib/siteBoot";
import {
  clearStaleDeferChromeRevealOnReload,
  restoreSiteChromeVisibility,
} from "@/lib/siteChrome";
import { safeSessionStorage } from "@/lib/safeStorage";
import { stripLocalePrefix } from "@/lib/localePath";

/** Preloader ~3.6s + settle; if boot never arrives, force-show chrome. */
const BOOT_SAFETY_MS = 8000;

function isFullPageReload() {
  const nav = performance.getEntriesByType(
    "navigation",
  )[0] as PerformanceNavigationTiming | undefined;
  return nav?.type === "reload";
}

function hasLightboxDeepLink() {
  if (typeof window === "undefined") return false;
  return new URL(window.location.href).searchParams.has(
    ARCHIVE_LIGHTBOX_IMAGE_QUERY,
  );
}

export function GlobalSiteHeader() {
  const pathname = stripLocalePrefix(usePathname() ?? "/");
  const [isBooted, setIsBooted] = useState(() => {
    if (typeof window === "undefined") return pathname !== "/";
    if (isFullPageReload()) return false;
    return safeSessionStorage.getItem(SITE_BOOT_STORAGE_KEY) === "1";
  });
  const [playLandingReveal, setPlayLandingReveal] = useState(false);

  const handleLandingRevealDone = useCallback(() => {
    setPlayLandingReveal(false);
  }, []);

  useEffect(() => {
    let booted: boolean;

    if (isFullPageReload()) {
      safeSessionStorage.removeItem(SITE_BOOT_STORAGE_KEY);
      safeSessionStorage.removeItem(PENDING_NAV_REVEAL_KEY);
      // Allow the branded home intro to replay after reload.
      safeSessionStorage.removeItem(HOME_INTRO_SEEN_KEY);
      // Lightbox sessions persist a defer-chrome lock across reload; clear it
      // unless this URL is itself an open lightbox deep link.
      if (
        clearStaleDeferChromeRevealOnReload({
          keepForLightbox: hasLightboxDeepLink(),
        })
      ) {
        // Header mounts in the same commit — restore after paint targets exist.
        requestAnimationFrame(() => restoreSiteChromeVisibility());
      }
      booted = false;
    } else {
      booted = safeSessionStorage.getItem(SITE_BOOT_STORAGE_KEY) === "1";
      // Fresh document navigations can also inherit a stale defer lock.
      if (
        clearStaleDeferChromeRevealOnReload({
          keepForLightbox: hasLightboxDeepLink(),
        })
      ) {
        requestAnimationFrame(() => restoreSiteChromeVisibility());
      }
    }

    // Mirrors sessionStorage immediately after hydration/reload detection.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsBooted(booted);

    if (booted) {
      const pending =
        safeSessionStorage.getItem(PENDING_NAV_REVEAL_KEY) === "1";
      if (pending) {
        safeSessionStorage.removeItem(PENDING_NAV_REVEAL_KEY);
        setPlayLandingReveal(true);
      }
    }

    const syncBootState = () => {
      const nextBooted =
        safeSessionStorage.getItem(SITE_BOOT_STORAGE_KEY) === "1";
      setIsBooted(nextBooted);
      if (
        nextBooted &&
        safeSessionStorage.getItem(PENDING_NAV_REVEAL_KEY) === "1"
      ) {
        safeSessionStorage.removeItem(PENDING_NAV_REVEAL_KEY);
        setPlayLandingReveal(true);
      }
    };

    window.addEventListener(SITE_BOOT_EVENT, syncBootState);
    window.addEventListener("storage", syncBootState);

    return () => {
      window.removeEventListener(SITE_BOOT_EVENT, syncBootState);
      window.removeEventListener("storage", syncBootState);
    };
  }, []);

  // Reload clears boot so the preloader can replay — but skipped-preloader
  // paths can mark boot in layout *before* that clear runs, then never mark
  // again. Safety net: if home is still unbooted after the preloader window,
  // force the handoff so nav links cannot stay hidden.
  useEffect(() => {
    if (isBooted || pathname !== "/") return;
    const safety = window.setTimeout(() => {
      if (!isSiteBooted()) {
        markSiteBooted({ pendingNavReveal: true });
      }
    }, BOOT_SAFETY_MS);
    return () => window.clearTimeout(safety);
  }, [isBooted, pathname]);

  // Always render SiteHeader — the nav SKMNG is the real preloader SKMNG element.
  // isPreloading=true during the home-page preloader: raises header above the
  // preloader overlay so SKMNG is visible at its exact nav position, while nav
  // items remain hidden until the preloader is done.
  return (
    <SiteHeader
      currentPath={pathname}
      playLandingReveal={playLandingReveal}
      onLandingRevealDone={handleLandingRevealDone}
      isPreloading={pathname === "/" && !isBooted}
    />
  );
}
