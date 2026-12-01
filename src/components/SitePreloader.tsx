"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";

import { PreloaderLogoWordmark } from "@/components/PreloaderLogoWordmark";
import type { AssetImage } from "@/lib/assets";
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

/** Branded intro ceiling — can finish earlier once warmup images decode. */
const PRELOADER_DURATION_MS = 2400;
const PRELOADER_MIN_MS = 1200;
const PRELOADER_FAST_MS = 900;
const PRELOADER_COUNTER_DURATION_S =
  PRELOADER_DURATION_MS / 1000 - PRELOADER_COUNTER_DELAY_S;
/** Same red as `.live-indicator-dot` (globals.css) */
const PRELOADER_COMPLETE_RED = "#e02020";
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

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    gsap.set(root, { autoAlpha: reduceMotion ? 1 : 0 });

    const beginSequence = () => {
      root.setAttribute("data-preloader-active", "1");
      setSequenceReady(true);
      dispatchHomePreloaderStart();
    };

    if (reduceMotion) {
      beginSequence();
      return;
    }

    gsap.to(root, {
      autoAlpha: 1,
      duration: PRELOADER_FADE_IN_S,
      ease: "power3.out",
      onComplete: beginSequence,
    });
  }, []);

  useLayoutEffect(() => {
    if (!sequenceReady) return;

    const logoRoot = logoRevealRef.current;
    if (!logoRoot) return;

    introTlRef.current?.kill();
    const introTl = buildPreloaderLogoIntro(logoRoot, {
      delay: PRELOADER_COUNTER_DELAY_S,
      counterDuration: PRELOADER_COUNTER_DURATION_S,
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
    let completed = false;
    let scrambleRafId = 0;
    let postTl: ReturnType<typeof gsap.timeline> | null = null;
    let ceilingTimer = 0;
    let minHoldTimer = 0;
    const startedAt = performance.now();
    const fastBoot = shouldPreferFastHomeBoot();
    const minHoldMs = fastBoot ? PRELOADER_FAST_MS : PRELOADER_MIN_MS;
    const warmupTotal = Math.max(1, preloadImages.length);
    let warmupLoaded = 0;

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
    const counterDuration = fastBoot
      ? Math.max(0.45, PRELOADER_FAST_MS / 1000 - PRELOADER_COUNTER_DELAY_S)
      : PRELOADER_COUNTER_DURATION_S;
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
        beginExit();
      },
    });

    function beginExit() {
      if (cancelled || completed) return;
      completed = true;
      window.clearTimeout(ceilingTimer);
      window.clearTimeout(minHoldTimer);
      tween.kill();
      if (pctEl) pctEl.textContent = formatPercent(100);
      playCompleteSequence();
    }

    function maybeEarlyExit() {
      if (cancelled || completed) return;
      const heldLongEnough = performance.now() - startedAt >= minHoldMs;
      const warmed =
        warmupLoaded >= warmupTotal ||
        performance.now() - startedAt >= PRELOADER_DURATION_MS;
      if (heldLongEnough && warmed) beginExit();
    }

    function onWarmupProgress() {
      warmupLoaded += 1;
      maybeEarlyExit();
    }

    // Ceiling — never wait longer than the branded intro budget.
    ceilingTimer = window.setTimeout(beginExit, PRELOADER_DURATION_MS);
    minHoldTimer = window.setTimeout(maybeEarlyExit, minHoldMs);

    const warmupRoot = root?.querySelector("[data-preloader-warmup]");
    const warmupImgs = warmupRoot
      ? Array.from(warmupRoot.querySelectorAll("img"))
      : [];
    for (const img of warmupImgs) {
      if (img.complete) onWarmupProgress();
      else {
        img.addEventListener("load", onWarmupProgress, { once: true });
        img.addEventListener("error", onWarmupProgress, { once: true });
      }
    }

    return () => {
      cancelled = true;
      tween.kill();
      postTl?.kill();
      window.clearTimeout(ceilingTimer);
      window.clearTimeout(minHoldTimer);
      cancelAnimationFrame(scrambleRafId);
    };
  }, [preloadImages.length, sequenceReady]);

  return (
    <div
      ref={rootRef}
      data-preloader-root
      className="fixed inset-0 z-[120] overflow-hidden bg-background max-md:overflow-visible md:overflow-x-visible md:overflow-y-hidden"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading site"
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
                src={image.url}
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
          <div ref={logoRevealRef} className="preloader-logo-stage relative shrink-0">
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
