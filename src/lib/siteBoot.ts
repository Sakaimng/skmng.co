export const SITE_BOOT_STORAGE_KEY = "skmng-site-booted";
export const SITE_BOOT_EVENT = "skmng:site-booted";
export const PENDING_NAV_REVEAL_KEY = "skmng-pending-nav-reveal";

/** Mark first-paint boot complete and optionally queue the nav landing reveal. */
export function markSiteBooted(options?: { pendingNavReveal?: boolean }) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(SITE_BOOT_STORAGE_KEY, "1");
  if (options?.pendingNavReveal) {
    window.sessionStorage.setItem(PENDING_NAV_REVEAL_KEY, "1");
  }
  window.dispatchEvent(new Event(SITE_BOOT_EVENT));
}

export function isSiteBooted(): boolean {
  if (typeof window === "undefined") return false;
  return window.sessionStorage.getItem(SITE_BOOT_STORAGE_KEY) === "1";
}
