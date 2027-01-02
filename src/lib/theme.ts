import { safeLocalStorage } from "@/lib/safeStorage";

export const THEME_STORAGE_KEY = "skmng-theme";

export const THEME_CHANGED_EVENT = "skmng:theme-changed";

export type ThemeMode = "dark" | "light";

/** Dark is the default; light is opt-in via the bottom-right toggle. */
export const DEFAULT_THEME: ThemeMode = "dark";

const THEME_CROSSFADE_MS = 420;

function persistAndNotify(mode: ThemeMode) {
  applyTheme(mode);
  try {
    safeLocalStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    /* ignore quota / private mode */
  }
  window.dispatchEvent(new Event(THEME_CHANGED_EVENT));
}

export function getStoredTheme(): ThemeMode | null {
  try {
    const v = safeLocalStorage.getItem(THEME_STORAGE_KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

export function applyTheme(mode: ThemeMode) {
  document.documentElement.classList.toggle("dark", mode === "dark");
}

export function readThemeMode(): ThemeMode {
  if (typeof document === "undefined") return DEFAULT_THEME;
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function setTheme(
  mode: ThemeMode,
  options?: { transition?: boolean; snapshot?: boolean },
) {
  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
    .matches;
  const wantTransition = Boolean(options?.transition) && !reduceMotion;
  const supportsViewTransition =
    typeof document.startViewTransition === "function";
  // A snapshot freezes the page, so a live icon animation has to use the
  // colour crossfade instead.
  const useSnapshot = options?.snapshot !== false;

  if (wantTransition && supportsViewTransition && useSnapshot) {
    root.classList.add("theme-transition");
    const transition = document.startViewTransition(() => {
      persistAndNotify(mode);
    });
    void transition.finished.finally(() => {
      root.classList.remove("theme-transition");
    });
    return;
  }

  if (wantTransition) {
    root.classList.add("theme-transition");
    window.setTimeout(() => {
      root.classList.remove("theme-transition");
    }, THEME_CROSSFADE_MS);
  }

  persistAndNotify(mode);
}

/** Runs before paint: restores the saved theme (dark when nothing is saved). */
export const themeInitScript = `(function(){var d=document.documentElement;try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"){d.classList.remove("dark");}else{d.classList.add("dark");}}catch(e){d.classList.add("dark");}})();`;
