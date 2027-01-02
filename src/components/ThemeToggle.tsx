"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";

import { useLocale } from "@/components/LocaleProvider";
import {
  DEFAULT_THEME,
  THEME_CHANGED_EVENT,
  readThemeMode,
  setTheme,
} from "@/lib/theme";

const APERTURE_MS = 420;

/** Soft squircle, close to the reference mark. */
function squirclePath(cx: number, cy: number, radius: number, n: number, steps = 96) {
  const points: string[] = [];
  for (let i = 0; i < steps; i += 1) {
    const t = (i / steps) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const x = cx + radius * Math.sign(c) * Math.abs(c) ** (2 / n);
    const y = cy + radius * Math.sign(s) * Math.abs(s) ** (2 / n);
    points.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return `M${points.join("L")}Z`;
}

const SLIT_SIDE = 40;
const SLIT_PATH = squirclePath(32, 32, SLIT_SIDE / 2, 2.4);
const SLIT_THICK = SLIT_SIDE * 0.63;
const SLIT_LEN = SLIT_SIDE * 0.96;

function subscribe(onChange: () => void) {
  window.addEventListener(THEME_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(THEME_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Bottom-right switch between dark (white on black) and light (black on white). */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const { messages } = useLocale();
  const mode = useSyncExternalStore(subscribe, readThemeMode, () => DEFAULT_THEME);
  const isDark = mode === "dark";
  const [apertureClosed, setApertureClosed] = useState<boolean | null>(null);
  const busyRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const closed = apertureClosed ?? isDark;
  const maskId = `theme-slit-${useId().replace(/:/g, "")}`;

  useEffect(() => {
    const sync = () => {
      setApertureClosed(null);
    };
    window.addEventListener(THEME_CHANGED_EVENT, sync);
    return () => {
      window.removeEventListener(THEME_CHANGED_EVENT, sync);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const toggle = useCallback(() => {
    if (busyRef.current) return;
    const nextDark = readThemeMode() !== "dark";
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const showAperture = window.matchMedia("(max-width: 767px)").matches;
    if (reduceMotion || !showAperture) {
      setTheme(nextDark ? "dark" : "light", { transition: true });
      return;
    }
    busyRef.current = true;
    setApertureClosed(nextDark);
    // Theme and iris start together and share the same 420ms.
    setTheme(nextDark ? "dark" : "light", { transition: true, snapshot: false });
    timerRef.current = window.setTimeout(() => {
      busyRef.current = false;
    }, APERTURE_MS);
  }, []);

  return (
    <button
      type="button"
      className={`theme-toggle site-chrome-text pointer-events-auto inline-flex cursor-auto items-center font-normal uppercase leading-none tracking-[0.14em] ${className}`.trim()}
      onClick={toggle}
      aria-label={isDark ? messages.a11y.switchToLightMode : messages.a11y.switchToDarkMode}
      aria-pressed={!isDark}
    >
      <span className="theme-toggle-label" suppressHydrationWarning>
        <span className="theme-toggle-dot" aria-hidden />
        {isDark ? messages.chrome.lightMode : messages.chrome.darkMode}
      </span>
      <span
        className={`theme-aperture${closed ? " is-closed" : ""}`}
        aria-hidden
      >
        <svg viewBox="0 0 64 64">
          <mask
            id={maskId}
            maskUnits="userSpaceOnUse"
            maskContentUnits="userSpaceOnUse"
          >
            <path d={SLIT_PATH} fill="#fff" />
            <g className="theme-aperture-slit">
              <rect
                x={32 - SLIT_LEN / 2}
                y={32 - SLIT_THICK / 2}
                width={SLIT_LEN}
                height={SLIT_THICK}
                rx={SLIT_THICK / 2}
                fill="#000"
              />
            </g>
          </mask>
          <path d={SLIT_PATH} fill="currentColor" mask={`url(#${maskId})`} />
        </svg>
      </span>
    </button>
  );
}
