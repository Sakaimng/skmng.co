/**
 * INPRNT on-site shop embed — single place for snippet values.
 *
 * Snippet from inprnt.com/embed/settings (public embed key is safe to commit):
 *   <div data-inprnt-shop="pk_…"></div>
 *   <script src="https://www.inprnt.com/embed/v1/shop.js" async></script>
 *
 * Optional container attributes (see shop.js header comment): data-accent,
 * data-columns, data-rows, data-type, data-cart, etc.
 */
export const inprntShop = {
  /** Public publishable key from INPRNT “Set Up Your Shop”. */
  publicKey: "pk_a73d789565bf7e3269497de4",
  /** Embed loader — load only on `/shop`. */
  scriptSrc: "https://www.inprnt.com/embed/v1/shop.js",
  /**
   * Iframe alternative documented by shop.js (builders that only accept iframes).
   * Prefer the script + `data-inprnt-shop` mount; keep this URL for reference.
   */
  frameSrc: "https://www.inprnt.com/embed/v1/pk_a73d789565bf7e3269497de4/frame/",
  /** Artist gallery (fallback + outbound link). */
  galleryUrl: "https://www.inprnt.com/gallery/skmng.co/",
  /** Stable id so we never inject the script twice in one session. */
  scriptElementId: "inprnt-shop-embed-v1",
} as const;

export type InprntShopConfig = typeof inprntShop;
