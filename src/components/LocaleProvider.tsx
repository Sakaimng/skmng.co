"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
} from "react";

import { getMessages, type Messages } from "@/lib/i18n/messages";
import {
  LOCALE_CHANGED_EVENT,
  applyLocale,
  readLocale,
  setLocale as persistLocale,
  type Locale,
} from "@/lib/locale";
import { isJapanesePath, localeSwitchHref } from "@/lib/localePath";
import { usePathname, useRouter } from "next/navigation";

type LocaleContextValue = {
  locale: Locale;
  messages: Messages;
  setLocale: (locale: Locale) => void;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

function subscribeLocale(onStoreChange: () => void) {
  window.addEventListener(LOCALE_CHANGED_EVENT, onStoreChange);
  window.addEventListener("popstate", onStoreChange);
  return () => {
    window.removeEventListener(LOCALE_CHANGED_EVENT, onStoreChange);
    window.removeEventListener("popstate", onStoreChange);
  };
}

export function LocaleProvider({
  children,
  initialLocale = "en",
}: {
  children: React.ReactNode;
  initialLocale?: Locale;
}) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const serverLocale: Locale = isJapanesePath(pathname) ? "ja" : initialLocale;
  const locale = useSyncExternalStore(
    subscribeLocale,
    () => (isJapanesePath(window.location.pathname) ? "ja" : readLocale()),
    () => serverLocale,
  );

  useLayoutEffect(() => {
    applyLocale(locale);
  }, [locale]);

  const setLocale = useCallback(
    (next: Locale) => {
      persistLocale(next);
      const href = localeSwitchHref(pathname, next, locale);
      if (href && href !== pathname) router.push(href);
    },
    [locale, pathname, router],
  );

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
