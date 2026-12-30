"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";

import { PreloaderLogoWordmark } from "@/components/PreloaderLogoWordmark";
import { useLocale } from "@/components/LocaleProvider";
import type { AssetImage } from "@/lib/assets";
import { getArchiveGridSources } from "@/lib/assetUrls";
import {
  PRELOADER_COUNTER_DELAY_S,
  PRELOADER_EXIT_SETTLE_S,
  PRELOADER_FADE_IN_S,
  dispatchHomePreloaderStart,
  resetHomePreloaderStartFlag,
  shouldPreferFastHomeBoot,
} from "@/lib/homeBoot";
import {
  ARCHIVE_GRID_SIZES,
  GRID_IMAGE_QUALITY,
} from "@/lib/imageQuality";
import {
  buildPreloaderLogoIntro,
  buildPreloaderLogoOutro,
} from "@/lib/preloaderLogoAnimation";
import { SCRAMBLE_CHARS } from "@/lib/scrambleChars";

/** Full branded intro. Save-Data / 2G shorten via shouldPreferFastHomeBoot. */
const PRELOADER_DURATION_MS = 3600;
const PRELOADER_FAST_MS = 1600;
const PRELOADER_COUNTER_DURATION_S =
  PRELOADER_DURATION_MS / 1000 - PRELOADER_COUNTER_DELAY_S;
/** Preloader 100% takes the active type colour. */
const PRELOADER_COMPLETE_RED = "var(--foreground)";
const SCRAMBLE_POOL = SCRAMBLE_CHARS;
const SCRAMBLE_FRAMES = 28;

function formatPercent(value: number) {
  return `${String(value).padStart(3, "0")}%`;
}

/**
 * First-load overlay: wordmark draw, 000% → 100% counter, then fade into the page.
 * The nav SKMNG types in on `skmng:preloader-start`.
 */
export function SitePreloader({
  onComplete,
  preloadImages,
}: {
  onComplete: () => void;
  preloadImages: AssetImage[];
}) {
  const { messages } = useLocale();
  const rootRef = useRef<HTMLDivElement>(null);
  const pctInnerRef = useRef<HTMLDivElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);
  const logoRevealRef = useRef<HTMLDivElement>(null);
  const introTlRef = useRef<gsap.core.Timeline | null>(null);
  const onCompleteRef = useRef(onComplete);
  const [sequenceReady, setSequenceReady] = useState(false);

  useLayoutEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    let cancelled = false;
    resetHomePreloaderStartFlag();
    root.removeAttribute("data-preloader-active");

    if (pctInnerRef.current) {
      gsap.set(pctInnerRef.current, { yPercent: 110, autoAlpha: 0 });
    }
    if (logoRevealRef.current) {
      gsap.set(logoRevealRef.current, { autoAlpha: 0 });
    }
    if (pctRef.current) {
      pctRef.current.textContent = formatPercent(0);
    }

    // Keep the solid brand field opaque from first paint. Hiding the root here
    // (autoAlpha 0 → fade in) punched a one-frame hole through the overlay.
    gsap.set(root, { autoAlpha: 1, clearProps: "opacity,visibility" });

    const beginSequence = () => {
      if (cancelled) return;
      root.setAttribute("data-preloader-active", "1");
      setSequenceReady(true);
      dispatchHomePreloaderStart();
    };

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduceMotion) {
      beginSequence();
      return () => {
        cancelled = true;
      };
    }

    // Preserve prior timing without fading the shell away.
    const settle = gsap.delayedCall(PRELOADER_FADE_IN_S, beginSequence);

    return () => {
      cancelled = true;
      settle.kill();
    };
  }, []);

  useLayoutEffect(() => {
    if (!sequenceReady) return;

    const logoRoot = logoRevealRef.current;
    if (!logoRoot) return;

    const fastBoot = shouldPreferFastHomeBoot();
    const counterDuration = fastBoot
      ? Math.max(0.9, PRELOADER_FAST_MS / 1000 - PRELOADER_COUNTER_DELAY_S)
      : PRELOADER_COUNTER_DURATION_S;

    introTlRef.current?.kill();
    const introTl = buildPreloaderLogoIntro(logoRoot, {
      delay: PRELOADER_COUNTER_DELAY_S,
      counterDuration,
    });
    introTlRef.current = introTl;

    return () => {
      introTlRef.current?.kill();
      introTlRef.current = null;
    };
  }, [sequenceReady]);

  useEffect(() => {
    if (!sequenceReady) return;

    const pctEl = pctRef.current;
    const root = rootRef.current;
    let cancelled = false;
    let scrambleRafId = 0;
    let postTl: ReturnType<typeof gsap.timeline> | null = null;
    const fastBoot = shouldPreferFastHomeBoot();
    const counterDuration = fastBoot
      ? Math.max(0.9, PRELOADER_FAST_MS / 1000 - PRELOADER_COUNTER_DELAY_S)
      : PRELOADER_COUNTER_DURATION_S;

    const finishPreloader = () => {
      if (cancelled) return;
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      const target = root ?? "[data-preloader-root]";
      gsap.to(target, {
        autoAlpha: 0,
        duration: reduceMotion ? 0.12 : 0.42,
        ease: "power2.inOut",
        onComplete: () => {
          if (cancelled) return;
          gsap.delayedCall(reduceMotion ? 0 : PRELOADER_EXIT_SETTLE_S, () => {
            onCompleteRef.current();
          });
        },
      });
    };

    const runScrambleOut = () => {
      if (!pctEl || cancelled) {
        finishPreloader();
        return;
      }
      const target = "100%";
      let frame = 0;
      const step = () => {
        if (cancelled) return;
        frame++;
        if (frame < SCRAMBLE_FRAMES) {
          pctEl.textContent = [...target]
            .map((ch) =>
              ch === "%"
                ? "%"
                : SCRAMBLE_POOL[Math.floor(Math.random() * SCRAMBLE_POOL.length)]!,
            )
            .join("");
          const fadeStart = Math.floor(SCRAMBLE_FRAMES * 0.62);
          if (frame >= fadeStart) {
            const t = (frame - fadeStart) / (SCRAMBLE_FRAMES - fadeStart);
            pctEl.style.opacity = String(Math.max(0, 1 - t));
          }
          scrambleRafId = requestAnimationFrame(step);
        } else {
          pctEl.textContent = "";
          pctEl.style.opacity = "";
          gsap.set(pctEl, { clearProps: "opacity,color" });
          finishPreloader();
        }
      };
      scrambleRafId = requestAnimationFrame(step);
    };

    const playCompleteSequence = () => {
      if (!pctEl || cancelled) {
        finishPreloader();
        return;
      }
      pctEl.textContent = "100%";
      pctEl.style.color = PRELOADER_COMPLETE_RED;
      gsap.set(pctEl, { opacity: 1 });

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        gsap.to(pctEl, {
          opacity: 0,
          duration: 0.2,
          onComplete: () => {
            if (!cancelled) finishPreloader();
          },
        });
        return;
      }

      postTl = gsap.timeline({ onComplete: runScrambleOut });
      const logoEl = logoRevealRef.current;
      if (logoEl) {
        const outro = buildPreloaderLogoOutro(logoEl);
        const letters = [
          ...logoEl.querySelectorAll<SVGGElement>("[data-preloader-letter]"),
        ];
        if (letters.length > 0 && outro) {
          postTl.to(letters, outro, 0);
        } else if (outro) {
          postTl.to(logoEl, outro, 0);
        }
      }

      const flickers = 4;
      for (let i = 0; i < flickers; i++) {
        postTl.to(pctEl, { opacity: 0.14, duration: 0.052, ease: "power1.inOut" });
        postTl.to(pctEl, { opacity: 1, duration: 0.052, ease: "power1.inOut" });
      }
    };

    if (pctInnerRef.current) {
      gsap.set(pctInnerRef.current, { yPercent: 110, autoAlpha: 0 });
      gsap.to(pctInnerRef.current, {
        yPercent: 0,
        autoAlpha: 1,
        duration: 0.52,
        ease: "power3.out",
        delay: PRELOADER_COUNTER_DELAY_S,
      });
    }

    let lastPctValue = -1;
    const counter = { value: 0 };
    const tween = gsap.to(counter, {
      value: 100,
      duration: counterDuration,
      delay: PRELOADER_COUNTER_DELAY_S,
      ease: "none",
      onUpdate() {
        const v = Math.min(100, Math.floor(counter.value / 10) * 10);
        if (v === lastPctValue) return;
        lastPctValue = v;
        if (pctEl) {
          pctEl.textContent = formatPercent(v);
          if (v < 100) pctEl.style.color = "";
        }
      },
      onComplete() {
        if (cancelled) return;
        playCompleteSequence();
      },
    });

    return () => {
      cancelled = true;
      tween.kill();
      postTl?.kill();
      cancelAnimationFrame(scrambleRafId);
    };
  }, [sequenceReady]);

  return (
    <div
      ref={rootRef}
      data-preloader-root
      className="fixed inset-0 z-[120] overflow-hidden bg-background max-md:overflow-visible md:overflow-x-visible md:overflow-y-hidden"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={messages.a11y.loadingSite}
    >
      <div className="pointer-events-none absolute inset-0 h-full min-h-0 max-md:relative max-md:block md:grid md:grid-cols-[1fr_1fr_1fr] md:items-center md:gap-x-0 md:px-0 md:py-0">
        <div
          className="pointer-events-none absolute left-0 top-0 size-px overflow-hidden opacity-0"
          data-preloader-warmup
          aria-hidden
        >
          {preloadImages.map((image, index) => (
            <span key={image.id} className="relative block size-px">
              <Image
                src={getArchiveGridSources(image.name).webp}
                alt=""
                fill
                quality={GRID_IMAGE_QUALITY}
                sizes={ARCHIVE_GRID_SIZES}
                loading="eager"
                fetchPriority={index === 0 ? "high" : "auto"}
                decoding="async"
              />
            </span>
          ))}
        </div>

        <div className="navMLeft hidden min-h-0 items-center md:flex md:min-w-0">
          <span className="invisible select-none whitespace-nowrap" aria-hidden>
            SKMNG
          </span>
        </div>

        <div className="max-md:absolute max-md:inset-0 max-md:z-0 max-md:flex max-md:items-center max-md:justify-center max-md:overflow-visible md:relative md:z-auto md:col-start-2 md:flex md:h-screen md:min-h-0 md:min-w-0 md:w-full md:items-center md:justify-center md:overflow-visible md:py-0">
          <div
            ref={logoRevealRef}
            className="preloader-logo-stage relative shrink-0"
            aria-hidden
          >
            <PreloaderLogoWordmark className="block h-full w-full" />
          </div>
        </div>

        <div className="relative z-[5] max-md:absolute max-md:inset-x-0 max-md:top-1/2 max-md:z-[2] max-md:-translate-y-1/2 md:col-start-3 md:min-w-0 md:flex md:justify-self-start md:self-center">
          <div className="max-md:grid max-md:w-full max-md:grid-cols-[1fr_1fr_1fr] max-md:items-center md:contents">
            <div className="max-md:col-start-3 max-md:flex max-md:justify-end max-md:pr-[var(--site-gutter-right)] md:contents">
              <div className="overflow-hidden" data-preloader-counter>
                <div
                  ref={pctInnerRef}
                  className="inline-block uppercase leading-none text-foreground"
                >
                  <span ref={pctRef} className="inline-block uppercase leading-none">
                    000%
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
