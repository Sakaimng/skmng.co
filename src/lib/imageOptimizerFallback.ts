/**
 * Recover the original asset URL from a Next/Vercel `/_next/image` request.
 *
 * Production has hit `OPTIMIZED_IMAGE_REQUEST_PAYMENT_REQUIRED` (HTTP 402) on
 * uncached transformations. Safari then paints its broken-image glyph (reads as
 * "?") instead of the photograph. Raw `/assets/...` files still return 200.
 */
export function recoverAssetUrlFromOptimizerSrc(
  src: string,
  base = "https://skmng.co",
): string | null {
  if (!src) return null;
  try {
    const url = new URL(src, base);
    if (!url.pathname.includes("/_next/image")) return null;
    const encoded = url.searchParams.get("url");
    if (!encoded) return null;
    const recovered = decodeURIComponent(encoded);
    if (!recovered.startsWith("/assets/")) return null;
    return recovered;
  } catch {
    return null;
  }
}

/**
 * If an `<img>` failed on an optimized URL, swap to the source asset once.
 * Clears srcset so the browser does not immediately retry other 402 variants.
 * Returns true when a fallback was applied.
 */
export function applyImageOptimizerFallback(img: HTMLImageElement): boolean {
  if (img.dataset.skmngImgFallback === "1") return false;
  const failed = img.currentSrc || img.getAttribute("src") || img.src || "";
  const recovered = recoverAssetUrlFromOptimizerSrc(
    failed,
    typeof window !== "undefined" ? window.location.origin : "https://skmng.co",
  );
  if (!recovered) return false;
  img.dataset.skmngImgFallback = "1";
  img.removeAttribute("srcset");
  img.removeAttribute("sizes");
  img.src = recovered;
  return true;
}

/** Hide irreparable broken images so Safari does not leave a "?" glyph. */
export function markImageLoadFailed(img: HTMLImageElement) {
  if (img.dataset.skmngImgFailed === "1") return;
  img.dataset.skmngImgFailed = "1";
  img.classList.add("skmng-img-failed");
}
