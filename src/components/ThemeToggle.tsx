"use client";

import { useCallback, useSyncExternalStore } from "react";

import { useLocale } from "@/components/LocaleProvider";
import {
  DEFAULT_THEME,
  THEME_CHANGED_EVENT,
  readThemeMode,
  setTheme,
} from "@/lib/theme";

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

  const toggle = useCallback(() => {
    setTheme(readThemeMode() === "dark" ? "light" : "dark", { transition: true });
  }, []);

  return (
    <button
      type="button"
      className={`theme-toggle site-chrome-text pointer-events-auto inline-flex cursor-auto items-center gap-2 font-semibold uppercase leading-none tracking-[0.14em] ${className}`.trim()}
      onClick={toggle}
      aria-label={isDark ? messages.a11y.switchToLightMode : messages.a11y.switchToDarkMode}
      aria-pressed={!isDark}
    >
      <span className="theme-toggle-dot-slot" aria-hidden>
        <span className="theme-toggle-dot-slide">
          <span className="theme-toggle-dot" />
        </span>
      </span>
      <span suppressHydrationWarning>
        {isDark ? messages.chrome.lightMode : messages.chrome.darkMode}
      </span>
    </button>
  );
}
