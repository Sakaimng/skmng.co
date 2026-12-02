import { safeSessionStorage } from "@/lib/safeStorage";

export const HOME_PRELOADER_START_EVENT = "skmng:preloader-start";

/**
 * Survives soft nav + full reload within the same tab session so the branded
 * intro does not block repeat visits. Cleared only when the tab closes.
 */
export const HOME_INTRO_SEEN_KEY = "skmng-home-intro-seen";

/** Matches preloader counter + logo intro delay in HomeExperience. */
export const PRELOADER_COUNTER_DELAY_S = 0.35;

/** Preloader root fade-in after theme gate handoff. */
export const PRELOADER_FADE_IN_S = 0.52;

/** Pause after preloader exit fade before home content + nav handoff. */
export const PRELOADER_EXIT_SETTLE_S = 0.14;

/** Pause after home content mounts before nav landing reveal. */
export const HOME_BOOT_REVEAL_DELAY_S = 0.1;

declare global {
  interface Window {
    __skmngPreloaderStarted?: boolean;
  }
}

export function markHomeIntroSeen() {
  if (typeof window === "undefined") return;
  try {
    safeSessionStorage.setItem(HOME_INTRO_SEEN_KEY, "1");
  } catch {
    /* private mode */
  }
}

export function hasSeenHomeIntro(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return safeSessionStorage.getItem(HOME_INTRO_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

/** Skip / shorten the branded intro on constrained networks. */
export function shouldPreferFastHomeBoot(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
  const conn = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  const type = conn.effectiveType;
  return type === "slow-2g" || type === "2g";
}

export function resetHomePreloaderStartFlag() {
  if (typeof window === "undefined") return;
  window.__skmngPreloaderStarted = false;
}

export function dispatchHomePreloaderStart() {
  if (typeof window === "undefined") return;
  window.__skmngPreloaderStarted = true;
  window.dispatchEvent(new Event(HOME_PRELOADER_START_EVENT));
}

export function hasHomePreloaderStarted() {
  return typeof window !== "undefined" && window.__skmngPreloaderStarted === true;
}
