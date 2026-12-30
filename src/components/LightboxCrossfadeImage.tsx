"use client";

import Image, { getImageProps } from "next/image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";

import type { AssetImage } from "@/lib/assets";
import { getAssetDerivativeUrl, getAssetUrl } from "@/lib/assetUrls";
import { recoverAssetUrlFromOptimizerSrc } from "@/lib/imageOptimizerFallback";

const CROSSFADE_S = 0.42;
const SLIDE_IN_VW = 10;
const SLIDE_OUT_VW = 6;

/** Full-viewport fallback when the caller cannot say how large the frame renders. */
const DEFAULT_SIZES = "(max-width: 767px) 100vw, min(1100px, 100vw)";

function LightboxImage({
  image,
  quality,
  sizes,
  objectFitClassName,
}: {
  image: AssetImage;
  quality: number;
  sizes: string;
  objectFitClassName: string;
}) {
  return (
    <Image
      key={`${image.name}:${image.url}`}
      src={image.url}
      alt=""
      fill
      loading="eager"
      fetchPriority="high"
      quality={quality}
      sizes={sizes}
      className={objectFitClassName}
      draggable={false}
      style={{ transform: "translateZ(0)", backfaceVisibility: "hidden" }}
      onError={(event) => {
        const img = event.currentTarget;
        const jpeg = getAssetDerivativeUrl(image.id, "mid");
        const master = getAssetUrl(image.id);
        const current = img.currentSrc || img.src;
        if (!current.includes(jpeg) && img.dataset.skmngDerivFallback !== "1") {
          img.dataset.skmngDerivFallback = "1";
          img.src = jpeg;
          return;
        }
        if (!current.includes("/assets/")) {
          img.src = master;
        }
      }}
    />
  );
}

/**
 * Crossfade + directional slide when `index` changes.
 * Two persistent layers (A/B) avoid mount/unmount flicker between slides.
 */
async function whenImageReady(img: HTMLImageElement | null) {
  if (!img) return;
  if (!img.complete || img.naturalWidth === 0) {
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    });
  }
  try {
    if (typeof img.decode === "function") await img.decode();
  } catch {
    /* decode can reject for broken images — still proceed */
  }
}

export function LightboxCrossfadeImage({
  images,
  index,
  direction,
  quality,
  /** Default keeps prior mobile cover crop; archive viewer passes contain. */
  objectFitClassName = "object-contain max-md:object-cover",
  /** `fade` avoids slide gaps that read as blinks in the archive viewer. */
  transitionStyle = "slide",
  /**
   * `sizes` for an image, from the width the frame actually renders it at.
   * Keeps the chosen `srcset` candidate (and so the number of cached
   * transformations) tied to the real layout instead of the whole viewport.
   */
  sizesFor,
}: {
  images: AssetImage[];
  index: number;
  direction: 1 | -1;
  quality: number;
  objectFitClassName?: string;
  transitionStyle?: "slide" | "fade";
  sizesFor?: (image: AssetImage) => string;
}) {
  const sizesForRef = useRef(sizesFor);
  useEffect(() => {
    sizesForRef.current = sizesFor;
  }, [sizesFor]);
  const resolveSizes = (image: AssetImage) =>
    sizesFor?.(image) ?? DEFAULT_SIZES;
  const frontLayerRef = useRef<"a" | "b">("a");
  const [indexA, setIndexA] = useState(index);
  const [indexB, setIndexB] = useState(index);
  const indexARef = useRef(indexA);
  const indexBRef = useRef(indexB);
  const layerARef = useRef<HTMLDivElement>(null);
  const layerBRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<() => void>(() => {});
  const pendingAnimRef = useRef<{ direction: 1 | -1 } | null>(null);

  useEffect(() => {
    indexARef.current = indexA;
    indexBRef.current = indexB;
  }, [indexA, indexB]);

  const shownIndex = () =>
    frontLayerRef.current === "a" ? indexARef.current : indexBRef.current;

  useLayoutEffect(() => {
    const a = layerARef.current;
    const b = layerBRef.current;
    if (!a || !b) return;
    gsap.set(a, { x: 0, autoAlpha: 1, zIndex: 1, visibility: "visible" });
    gsap.set(b, { x: 0, autoAlpha: 0, zIndex: 0, visibility: "hidden" });
  }, []);

  useLayoutEffect(() => {
    const len = images.length;
    if (!len) return;

    // Warm only the slide in the direction of travel. Warming both neighbours
    // doubled the speculative transformations for every step, and the one
    // behind the viewer is rarely the next one wanted.
    const ahead = (index + direction + len) % len;
    const image = images[ahead];
    if (!image || ahead === index) return;
    const { props } = getImageProps({
      src: image.url,
      alt: "",
      fill: true,
      quality,
      sizes: sizesForRef.current?.(image) ?? DEFAULT_SIZES,
    });
    const img = new window.Image();
    img.fetchPriority = "low";
    img.onerror = () => {
      const failed = img.currentSrc || img.src;
      const jpeg = getAssetDerivativeUrl(image.id, "mid");
      const master = getAssetUrl(image.id);
      const recovered =
        recoverAssetUrlFromOptimizerSrc(failed) ??
        (img.src !== jpeg ? jpeg : master);
      if (recovered && img.src !== recovered) {
        img.removeAttribute("srcset");
        img.removeAttribute("sizes");
        img.src = recovered;
      }
    };
    if (props.srcSet) img.srcset = props.srcSet;
    if (props.sizes) img.sizes = props.sizes;
    img.src = props.src;
  }, [index, direction, images, quality]);

  // Stage the incoming image on the back layer (async commit — no flushSync).
  useLayoutEffect(() => {
    if (index === shownIndex()) return;

    const front = frontLayerRef.current;
    const back = front === "a" ? "b" : "a";
    pendingAnimRef.current = { direction };

    if (back === "a") setIndexA(index);
    else setIndexB(index);
  }, [index, direction]);

  // Run the transition after React commits the back-layer image.
  useLayoutEffect(() => {
    const pending = pendingAnimRef.current;
    if (!pending) return;

    const front = frontLayerRef.current;
    const back = front === "a" ? "b" : "a";
    const frontEl = front === "a" ? layerARef.current : layerBRef.current;
    const backEl = back === "a" ? layerARef.current : layerBRef.current;
    const backIndex = back === "a" ? indexA : indexB;
    const animDirection = pending.direction;

    if (backIndex !== index) return;

    pendingAnimRef.current = null;

    if (!frontEl || !backEl) {
      frontLayerRef.current = back;
      return;
    }

    let cancelled = false;

    const finishLayers = () => {
      frontLayerRef.current = back;
      gsap.set(frontEl, {
        autoAlpha: 0,
        zIndex: 0,
        visibility: "hidden",
        clearProps: "transform",
      });
      gsap.set(backEl, {
        x: 0,
        autoAlpha: 1,
        zIndex: 1,
        visibility: "visible",
        clearProps: "transform",
      });
    };

    const runTransition = () => {
      if (cancelled) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        finishLayers();
        return;
      }

      cancelRef.current();
      gsap.killTweensOf([frontEl, backEl]);

      const useFade = transitionStyle === "fade";
      const slideIn = animDirection * SLIDE_IN_VW;
      const slideOut = animDirection * -SLIDE_OUT_VW;

      // Keep the outgoing frame fully visible until the incoming paint is ready,
      // then crossfade on top — avoids a black interstitial blink.
      gsap.set(frontEl, { x: 0, autoAlpha: 1, zIndex: 1, visibility: "visible" });
      gsap.set(backEl, {
        x: useFade ? 0 : `${slideIn}vw`,
        autoAlpha: 0,
        zIndex: 2,
        visibility: "visible",
      });

      const tl = gsap.timeline({
        onComplete: () => {
          finishLayers();
          cancelRef.current = () => {};
        },
      });

      if (useFade) {
        tl.to(
          backEl,
          {
            autoAlpha: 1,
            duration: CROSSFADE_S,
            ease: "power2.out",
          },
          0,
        ).to(
          frontEl,
          {
            autoAlpha: 0,
            duration: CROSSFADE_S * 0.85,
            ease: "power2.in",
          },
          CROSSFADE_S * 0.15,
        );
      } else {
        tl.to(
          frontEl,
          {
            x: `${slideOut}vw`,
            autoAlpha: 0,
            duration: CROSSFADE_S,
            ease: "power2.inOut",
          },
          0,
        ).to(
          backEl,
          {
            x: 0,
            autoAlpha: 1,
            duration: CROSSFADE_S,
            ease: "power2.inOut",
          },
          0,
        );
      }

      cancelRef.current = () => {
        tl.kill();
        gsap.killTweensOf([frontEl, backEl]);
        finishLayers();
      };
    };

    const backImg = backEl.querySelector("img");
    void whenImageReady(backImg).then(() => {
      if (!cancelled) runTransition();
    });

    return () => {
      cancelled = true;
      cancelRef.current();
    };
  }, [indexA, indexB, index, transitionStyle]);

  const imageA = images[indexA];
  const imageB = images[indexB];

  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        ref={layerARef}
        className="absolute inset-0"
        style={{ willChange: "transform, opacity" }}
      >
        {imageA ? (
          <LightboxImage
            image={imageA}
            quality={quality}
            sizes={resolveSizes(imageA)}
            objectFitClassName={objectFitClassName}
          />
        ) : null}
      </div>
      <div
        ref={layerBRef}
        className="absolute inset-0"
        style={{ willChange: "transform, opacity" }}
      >
        {imageB ? (
          <LightboxImage
            image={imageB}
            quality={quality}
            sizes={resolveSizes(imageB)}
            objectFitClassName={objectFitClassName}
          />
        ) : null}
      </div>
    </div>
  );
}
