import { safeSessionStorage } from "@/lib/safeStorage";

export const SITE_BOOT_STORAGE_KEY = "skmng-site-booted";
export const SITE_BOOT_EVENT = "skmng:site-booted";
export const PENDING_NAV_REVEAL_KEY = "skmng-pending-nav-reveal";

/** Mark first-paint boot complete and optionally queue the nav landing reveal. */
export function markSiteBooted(options?: { pendingNavReveal?: boolean }) {
  if (typeof window === "undefined") return;
  safeSessionStorage.setItem(SITE_BOOT_STORAGE_KEY, "1");
  if (options?.pendingNavReveal) {
    safeSessionStorage.setItem(PENDING_NAV_REVEAL_KEY, "1");
  }
  window.dispatchEvent(new Event(SITE_BOOT_EVENT));
}

/**
 * The home preloader is about to play on a document load that isn't a reload
 * (address-bar Enter in Safari, arriving from another page) — drop the boot flag
 * so the header raises the SKMNG label above the overlay again.
 */
export function resetSiteBoot() {
  if (typeof window === "undefined") return;
  safeSessionStorage.removeItem(SITE_BOOT_STORAGE_KEY);
  safeSessionStorage.removeItem(PENDING_NAV_REVEAL_KEY);
  window.dispatchEvent(new Event(SITE_BOOT_EVENT));
}

export function isSiteBooted(): boolean {
  if (typeof window === "undefined") return false;
  return safeSessionStorage.getItem(SITE_BOOT_STORAGE_KEY) === "1";
}
