"use client";

import { usePathname, useSearchParams } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  Suspense,
} from "react";

import { GradientDebugPanel } from "@/components/GradientDebugPanel";
import {
  ACTIVE_PRESET,
  GRADIENT_PAUSE_WHEN_HIDDEN,
  GRADIENT_START_DELAY_MS,
  createRuntimeConfig,
  sceneOpacityFactorForPath,
} from "@/lib/gradient/config";
import {
  GradientRenderer,
  cssFallbackBackground,
} from "@/lib/gradient/renderer";
import {
  DEFAULT_THEME,
  THEME_CHANGED_EVENT,
  readThemeMode,
  type ThemeMode,
} from "@/lib/theme";

function subscribeTheme(onChange: () => void) {
  window.addEventListener(THEME_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(THEME_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function preferReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function clampOpacity(value: number) {
  return Math.max(0, Math.min(1, value));
}

function pathWantsScrim(pathname: string) {
  return (
    pathname.startsWith("/info-contact") || pathname.startsWith("/journal")
  );
}

/** useSearchParams requires Suspense — keep the canvas outside that boundary. */
export function GradientBackground() {
  return (
    <Suspense fallback={null}>
      <GradientBackgroundInner />
    </Suspense>
  );
}

/**
 * Fixed full-viewport atmospheric gradient behind site content.
 * Uses a lightweight raw WebGL shader with a CSS-gradient fallback.
 */
function GradientBackgroundInner() {
  const pathname = usePathname() || "/";
  const searchParams = useSearchParams();
  const debug = searchParams.get("gradient") === "debug";
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fallbackRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<GradientRenderer | null>(null);
  const themeRef = useRef<ThemeMode>(DEFAULT_THEME);
  const opacityFactorRef = useRef(1);

  // Stable mutable config — debug panel + renderer share this object.
  const [runtime] = useState(() => createRuntimeConfig(ACTIVE_PRESET));
  const [ready, setReady] = useState(false);
  const [useFallback, setUseFallback] = useState(false);
  const [revision, setRevision] = useState(0);

  const theme = useSyncExternalStore(
    subscribeTheme,
    readThemeMode,
    () => DEFAULT_THEME,
  );
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    preferReducedMotion,
    () => false,
  );

  const opacityFactor = sceneOpacityFactorForPath(pathname);
  const opacity = clampOpacity(runtime.params.opacity * opacityFactor);
  const wantsScrim = pathWantsScrim(pathname);

  useLayoutEffect(() => {
    document.documentElement.dataset.skmngGradient = "1";
    return () => {
      delete document.documentElement.dataset.skmngGradient;
      delete document.documentElement.dataset.gradientScrim;
    };
  }, []);

  useEffect(() => {
    themeRef.current = theme;
    // Recompute — light mode applies an extra lift inside the helper.
    opacityFactorRef.current = sceneOpacityFactorForPath(pathname);
    rendererRef.current?.refreshUniforms();
  }, [theme, opacityFactor, pathname]);

  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 767px)");
    const coarse = window.matchMedia("(pointer: coarse)");
    const onChange = () => {
      opacityFactorRef.current = sceneOpacityFactorForPath(pathname);
      rendererRef.current?.refreshUniforms();
      setRevision((n) => n + 1);
    };
    narrow.addEventListener("change", onChange);
    coarse.addEventListener("change", onChange);
    return () => {
      narrow.removeEventListener("change", onChange);
      coarse.removeEventListener("change", onChange);
    };
  }, [pathname]);

  useLayoutEffect(() => {
    if (wantsScrim) {
      document.documentElement.dataset.gradientScrim = "1";
    } else {
      delete document.documentElement.dataset.gradientScrim;
    }
  }, [wantsScrim]);

  useEffect(() => {
    rendererRef.current?.refreshUniforms();
    const fallback = fallbackRef.current;
    if (fallback) {
      fallback.style.backgroundImage = cssFallbackBackground(theme, runtime);
      // Only show the CSS plate when WebGL is unavailable or still booting —
      // never fight the canvas opacity after init.
      const showFallback = useFallback || !ready;
      fallback.style.opacity = showFallback
        ? String(clampOpacity(runtime.params.opacity * opacityFactorRef.current))
        : "0";
    }
  }, [theme, pathname, revision, reducedMotion, runtime, ready, useFallback]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    let intersectionObserver: IntersectionObserver | null = null;
    let startTimer = 0;
    let cleanupVisibility: (() => void) | undefined;

    const boot = () => {
      if (cancelled || rendererRef.current) return;
      const renderer = new GradientRenderer({
        canvas,
        runtime,
        getTheme: () => themeRef.current,
        getOpacityFactor: () => opacityFactorRef.current,
        reducedMotion,
      });
      const ok = renderer.init();
      if (!ok) {
        setUseFallback(true);
        renderer.dispose();
        return;
      }
      rendererRef.current = renderer;
      setReady(true);
      setUseFallback(false);

      resizeObserver = new ResizeObserver(() => {
        renderer.resize();
        if (reducedMotion) renderer.refreshUniforms();
      });
      resizeObserver.observe(canvas);

      if (GRADIENT_PAUSE_WHEN_HIDDEN) {
        intersectionObserver = new IntersectionObserver(
          ([entry]) => {
            renderer.setVisible(Boolean(entry?.isIntersecting));
          },
          { threshold: 0.01 },
        );
        intersectionObserver.observe(canvas);

        const onVisibility = () => {
          renderer.setPageVisible(document.visibilityState === "visible");
        };
        document.addEventListener("visibilitychange", onVisibility);
        cleanupVisibility = () => {
          document.removeEventListener("visibilitychange", onVisibility);
        };
      }
    };

    // After first paint: wait a beat so LCP images win the first frames.
    const schedule = () => {
      startTimer = window.setTimeout(() => {
        const ric = (
          window as Window & {
            requestIdleCallback?: (
              cb: () => void,
              opts?: { timeout: number },
            ) => number;
          }
        ).requestIdleCallback;
        if (typeof ric === "function") {
          ric(() => boot(), { timeout: 800 });
        } else {
          boot();
        }
      }, GRADIENT_START_DELAY_MS);
    };

    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(schedule);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(startTimer);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      cleanupVisibility?.();
      rendererRef.current?.dispose();
      rendererRef.current = null;
      setReady(false);
    };
  }, [reducedMotion, runtime]);

  const bump = () => {
    rendererRef.current?.refreshUniforms();
    setRevision((n) => n + 1);
  };

  return (
    <>
      <div
        ref={fallbackRef}
        className="skmng-gradient-fallback"
        aria-hidden
        style={{
          opacity: useFallback || !ready ? opacity : 0,
          backgroundImage: cssFallbackBackground(theme, runtime),
        }}
      />
      <canvas
        ref={canvasRef}
        className="skmng-gradient-canvas"
        aria-hidden
        style={{
          opacity: ready && !useFallback ? opacity : 0,
        }}
      />
      {debug ? (
        <GradientDebugPanel
          runtime={runtime}
          theme={theme}
          reducedMotion={reducedMotion}
          onChange={bump}
        />
      ) : null}
    </>
  );
}
