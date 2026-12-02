/**
 * Shared Next/Image quality tiers. Every value used anywhere must be listed in
 * `next.config.ts` `images.qualities` (currently `[60, 70]`) — each extra value
 * multiplies the transformations Vercel can bill for the same source image.
 */
/** Archive grid cards and the 96px project thumbnail rail (small, ~10–30 KB). */
export const GRID_IMAGE_QUALITY = 60;
/** Archive lightbox (large, viewed individually). */
export const LIGHTBOX_IMAGE_QUALITY = 70;
/** Full-bleed project covers and case-study frames. */
export const COVER_IMAGE_QUALITY = 70;
/** Screen-space card width at idle scale — keep warmup + grid on the same variant. */
export const ARCHIVE_GRID_SIZES = "238px";
/** Project rail thumbnail width in CSS px. */
export const PROJECT_THUMB_SIZES = "96px";
