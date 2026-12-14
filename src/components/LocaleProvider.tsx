"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { usePathname } from "next/navigation";

import { getMessages, type Messages } from "@/lib/i18n/messages";
import {
  getRouteLocaleFromPathname,
  type RouteLocale,
} from "@/lib/i18n/routing";
import {
  LOCALE_CHANGED_EVENT,
  LOCALE_STORAGE_KEY,
  applyLocale,
  isLocale,
  isOverlayLocale,
  readLocale,
  setLocale as persistLocale,
  type Locale,
} from "@/lib/locale";
import { safeLocalStorage } from "@/lib/safeStorage";

type LocaleContextValue = {
  locale: Locale;
  routeLocale: RouteLocale;
  messages: Messages;
  setLocale: (locale: Locale) => void;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

function readEnglishUrlLocale(): Locale {
  if (typeof window === "undefined") return "en";
  const stored = readLocale();
  if (!isLocale(stored) || stored === "ja") return "en";
  return stored;
}

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  const routeLocale = getRouteLocaleFromPathname(pathname);
  const [englishUiLocale, setEnglishUiLocale] = useState<Locale>(() =>
    readEnglishUrlLocale(),
  );

  useEffect(() => {
    const syncLocale = () => {
      if (routeLocale === "ja") return;
      setEnglishUiLocale(readEnglishUrlLocale());
    };
    window.addEventListener(LOCALE_CHANGED_EVENT, syncLocale);
    return () => window.removeEventListener(LOCALE_CHANGED_EVENT, syncLocale);
  }, [routeLocale]);

  // Path is source of truth for ja; English URLs keep overlay locales (zh/ko/fr).
  const locale: Locale =
    routeLocale === "ja"
      ? "ja"
      : englishUiLocale === "ja"
        ? "en"
        : englishUiLocale;

  useLayoutEffect(() => {
    applyLocale(locale);
    if (routeLocale === "ja") {
      try {
        safeLocalStorage.setItem(LOCALE_STORAGE_KEY, "ja");
      } catch {
        /* ignore */
      }
    }
  }, [locale, routeLocale]);

  const setLocale = useCallback((next: Locale) => {
    persistLocale(next);
    if (next !== "ja") {
      setEnglishUiLocale(next);
    }
  }, []);

  const value = useMemo(
    () => ({
      locale,
      routeLocale,
      messages: getMessages(locale),
      setLocale,
    }),
    [locale, routeLocale, setLocale],
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale() {
  const context = useContext(LocaleContext);
  if (!context) {
    throw new Error("useLocale must be used within LocaleProvider");
  }
  return context;
}

/** True when the active UI language is an overlay on the English URL. */
export function useIsOverlayLocale() {
  const { locale } = useLocale();
  return isOverlayLocale(locale);
}
