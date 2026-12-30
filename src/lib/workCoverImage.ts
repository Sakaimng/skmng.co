import { getImageProps } from "next/image";

import { COVER_IMAGE_QUALITY } from "@/lib/imageQuality";
import { getAssetDerivativeUrl } from "@/lib/assetUrls";
import { recoverAssetUrlFromOptimizerSrc } from "@/lib/imageOptimizerFallback";

const COVER_SIZES = "100vw";

/** Responsive attributes shared by cover preloads and rendered cover images. */
export function getWorkCoverImageProps(assetUrl: string) {
  const displayUrl = getAssetDerivativeUrl(assetUrl, "mid", "webp");
  const { props } = getImageProps({
    alt: "",
    width: 1440,
    height: 960,
    sizes: COVER_SIZES,
    quality: COVER_IMAGE_QUALITY,
    src: displayUrl,
  });
  return {
    src: typeof props.src === "string" ? props.src : displayUrl,
    srcSet: props.srcSet,
    sizes: props.sizes,
  };
}

export function preloadWorkCover(
  assetUrl: string,
  fetchPriority: "high" | "low" | "auto" = "auto",
): Promise<void> {
  const { src, srcSet, sizes } = getWorkCoverImageProps(assetUrl);
  return new Promise((resolve) => {
    const img = new window.Image();
    const finish = () => {
      if (img.decode) {
        void img.decode().then(() => resolve()).catch(() => resolve());
        return;
      }
      resolve();
    };
    img.onload = finish;
    img.onerror = () => {
      const jpegMid = getAssetDerivativeUrl(assetUrl, "mid");
      const recovered =
        recoverAssetUrlFromOptimizerSrc(img.src) ??
        (img.src !== jpegMid
          ? jpegMid
          : assetUrl.startsWith("/assets/")
            ? assetUrl
            : null);
      if (recovered && img.src !== recovered && img.dataset.skmngImgFallback !== "1") {
        img.dataset.skmngImgFallback = "1";
        img.removeAttribute("srcset");
        img.removeAttribute("sizes");
        img.src = recovered;
        return;
      }
      resolve();
    };
    img.fetchPriority = fetchPriority;
    if (srcSet) img.srcset = srcSet;
    if (sizes) img.sizes = sizes;
    img.src = src;
    if (img.complete) finish();
  });
}

export function releaseWorkCoverAfterPaint(img: HTMLImageElement): Promise<void> {
  return new Promise((resolve) => {
    const afterPaint = () => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => resolve());
      });
    };

    if (img.decode) {
      void img.decode().then(afterPaint).catch(afterPaint);
      return;
    }

    afterPaint();
  });
}
