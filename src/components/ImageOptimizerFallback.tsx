"use client";

import { useEffect } from "react";

import {
  applyImageOptimizerFallback,
  markImageLoadFailed,
} from "@/lib/imageOptimizerFallback";

/**
 * Capture-phase listener for `<img>` load failures.
 * When Vercel Image Optimization returns 402, swap to the raw `/assets` URL
 * so Safari never leaves its broken-image "?" glyph in place of a photograph.
 */
export function ImageOptimizerFallback() {
  useEffect(() => {
    const onError = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLImageElement)) return;
      if (applyImageOptimizerFallback(target)) return;
      // Already fell back, or was never an optimizer URL — suppress the glyph.
      if (target.complete && target.naturalWidth === 0) {
        markImageLoadFailed(target);
      }
    };

    document.addEventListener("error", onError, true);
    return () => document.removeEventListener("error", onError, true);
  }, []);

  return null;
}
