import { safeLocalStorage } from "@/lib/safeStorage";

/** Permanent dismiss — show the landing book promo once per browser. */
export const BOOK_POPUP_SEEN_KEY = "skmng-book-popup-seen";

/**
 * Dev lock: keep the landing book dialog open for style editing.
 * Flip to `false` before shipping.
 */
export const FORCE_BOOK_POPUP_OPEN = false;

export const BOOK_COVER_PATH = "/book/a-journey-of-solitude-cover.jpg" as const;
export const BOOK_COVER_SIZE = { width: 594, height: 738 } as const;

export function hasSeenBookPopup() {
  if (FORCE_BOOK_POPUP_OPEN) return false;
  return safeLocalStorage.getItem(BOOK_POPUP_SEEN_KEY) === "1";
}

export function markBookPopupSeen() {
  if (FORCE_BOOK_POPUP_OPEN) return;
  safeLocalStorage.setItem(BOOK_POPUP_SEEN_KEY, "1");
}
