/**
 * Shared Next/Image quality tiers. Every value used anywhere must be listed in
 * `next.config.ts` `images.qualities` (currently `[60, 70]`).
 *
 * Note: `images.unoptimized` is currently `true` in `next.config.ts` to avoid
 * Vercel `OPTIMIZED_IMAGE_REQUEST_PAYMENT_REQUIRED` (HTTP 402) failures. Quality
 * / sizes still flow through next/image for API compatibility; they do not
 * generate billed transformations while unoptimized. Re-enable optimization
 * only after Image Optimization quota is healthy — each extra quality then
 * multiplies transformations Vercel can bill for the same source image.
 */
/** Archive grid cards and the 96px project thumbnail rail (small, ~10–30 KB). */
export const GRID_IMAGE_QUALITY = 60;
/** Archive lightbox (large, viewed individually). */
export const LIGHTBOX_IMAGE_QUALITY = 70;
/** Full-bleed project covers and case-study frames. */
export const COVER_IMAGE_QUALITY = 70;
/** Screen-space card width at idle scale — keep warmup + grid on the same variant. */
export const ARCHIVE_GRID_SIZES = "238px";
/**
 * Project rail thumbnail, after the rail's `scale: 0.6`.
 * Layout width is ~7.7vw; 0.6 × that is ~4.6vw (~60px at 1280, ~90px at 1920).
 * `96px` made every browser pick the 256px file — about 4× the pixels drawn at 1x.
 */
export const PROJECT_THUMB_SIZES = "4.7vw";
/** Case-study columns / directory planes — paired with `mid` derivatives (~1440px). */
export const PROJECT_FRAME_SIZES =
  "(max-width: 767px) 96vw, (max-width: 1200px) 58vw, 58vw";
