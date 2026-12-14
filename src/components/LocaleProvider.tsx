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

import { getMessages, type Messages } from "@/lib/i18n/messages";
import {
  LOCALE_CHANGED_EVENT,
  applyLocale,
  readLocale,
  setLocale as persistLocale,
  type Locale,
} from "@/lib/locale";

type LocaleContextValue = {
  locale: Locale;
  messages: Messages;
  setLocale: (locale: Locale) => void;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  // SSR + first client render must share the same locale. The boot script may
  // already have set <html lang/data-locale> from localStorage before hydrate;
  // reading that here caused aria-label (and other copy) mismatches.
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    const syncLocale = () => setLocaleState(readLocale());
    window.addEventListener(LOCALE_CHANGED_EVENT, syncLocale);
    return () => window.removeEventListener(LOCALE_CHANGED_EVENT, syncLocale);
  }, []);

  // After hydrate: adopt the boot-script / stored locale before paint.
  useLayoutEffect(() => {
    const next = readLocale();
    setLocaleState((prev) => (prev === next ? prev : next));
    applyLocale(next);
  }, []);

  // Keep <html lang/data-locale> in sync when the user switches language.
  useLayoutEffect(() => {
    applyLocale(locale);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    persistLocale(next);
    setLocaleState(next);
  }, []);

  const value = useMemo(
    () => ({
      locale,
      messages: getMessages(locale),
      setLocale,
    }),
    [locale, setLocale],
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
