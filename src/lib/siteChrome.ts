import { gsap } from "gsap";
import { safeSessionStorage } from "@/lib/safeStorage";

export const DEFER_CHROME_REVEAL_KEY = "skmng-defer-chrome-reveal";

export function getNavChromeTargets(): HTMLElement[] {
  if (typeof document === "undefined") return [];
  return Array.from(
    document.querySelectorAll<HTMLElement>(
      "header.fixed, .live-indicator-wrap, .chrome-toggles-wrap, .theme-toggle-wrap",
    ),
  );
}

export function getScrollHintTargets(): HTMLElement[] {
  if (typeof document === "undefined") return [];
  return Array.from(document.querySelectorAll<HTMLElement>(".scroll-hint-wrap"));
}

export function getSiteChromeTargets(): HTMLElement[] {
  return [...getNavChromeTargets(), ...getScrollHintTargets()];
}

function shouldShowScrollHint(): boolean {
  return false;
}

export function markDeferChromeReveal() {
  if (typeof window === "undefined") return;
  safeSessionStorage.setItem(DEFER_CHROME_REVEAL_KEY, "1");
  document.body.dataset.deferChromeReveal = "1";
}

export function shouldDeferChromeReveal(): boolean {
  if (typeof window === "undefined") return false;
  return safeSessionStorage.getItem(DEFER_CHROME_REVEAL_KEY) === "1";
}

export function clearDeferChromeReveal() {
  if (typeof window === "undefined") return;
  safeSessionStorage.removeItem(DEFER_CHROME_REVEAL_KEY);
  delete document.body.dataset.deferChromeReveal;
}

/** Remove the CSS emergency hide so GSAP can tween chrome in. */
export function liftDeferChromeCssLock() {
  if (typeof document === "undefined") return;
  delete document.body.dataset.deferChromeReveal;
}

/**
 * sessionStorage survives reloads and address-bar navigations — a prior
 * lightbox can leave chrome locked hidden with nothing left to restore it.
 * Clear that stale lock unless this load is itself a lightbox deep link.
 */
export function clearStaleDeferChromeRevealOnReload(options?: {
  keepForLightbox?: boolean;
}) {
  if (typeof window === "undefined") return false;
  if (options?.keepForLightbox) return false;
  if (!shouldDeferChromeReveal()) {
    delete document.body.dataset.deferChromeReveal;
    return false;
  }
  clearDeferChromeReveal();
  return true;
}

/** Force site chrome hidden without clearing prior tweens' end state. */
export function hideSiteChrome() {
  if (typeof window !== "undefined") {
    safeSessionStorage.setItem(DEFER_CHROME_REVEAL_KEY, "1");
    document.body.dataset.deferChromeReveal = "1";
  }
  const chrome = getSiteChromeTargets();
  if (!chrome.length) return;
  gsap.killTweensOf(chrome);
  gsap.set(chrome, { autoAlpha: 0 });
}

export function restoreSiteChromeVisibility() {
  const navChrome = getNavChromeTargets();
  const scrollHint = getScrollHintTargets();
  const targets = [...navChrome, ...scrollHint];
  if (!targets.length) return;

  gsap.killTweensOf(targets);

  if (navChrome.length) {
    gsap.set(navChrome, { autoAlpha: 1, clearProps: "opacity,visibility" });
  }

  if (scrollHint.length) {
    if (shouldShowScrollHint()) {
      gsap.set(scrollHint, { autoAlpha: 1, clearProps: "opacity,visibility" });
    } else {
      gsap.set(scrollHint, { autoAlpha: 0 });
    }
  }

  clearDeferChromeReveal();
}
