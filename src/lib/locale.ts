import { safeLocalStorage } from "@/lib/safeStorage";

export const LOCALE_STORAGE_KEY = "skmng-locale";

export const LOCALE_CHANGED_EVENT = "skmng:locale-changed";

export const LOCALES = ["en", "ja", "zh-Hant", "ko", "fr"] as const;

export type Locale = (typeof LOCALES)[number];

export function isLocale(value: string | null | undefined): value is Locale {
  return LOCALES.some((locale) => locale === value);
}

export function getStoredLocale(): Locale | null {
  if (typeof window === "undefined") return null;
  try {
    const value = safeLocalStorage.getItem(LOCALE_STORAGE_KEY);
    return isLocale(value) ? value : null;
  } catch {
    return null;
  }
}

export function readLocale(): Locale {
  if (typeof document === "undefined") return "en";
  const value = document.documentElement.dataset.locale;
  return isLocale(value) ? value : "en";
}

export function applyLocale(locale: Locale) {
  document.documentElement.lang = locale;
  document.documentElement.dataset.locale = locale;
}

export function setLocale(locale: Locale) {
  applyLocale(locale);
  try {
    safeLocalStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    /* ignore quota / private mode */
  }
  window.dispatchEvent(new Event(LOCALE_CHANGED_EVENT));
}

export const localeInitScript = `(function(){try{var a=${JSON.stringify(LOCALES)};var p=location.pathname||"/";var l=localStorage.getItem("${LOCALE_STORAGE_KEY}");if(p==="/ja"||p.indexOf("/ja/")===0)l="ja";else if(a.indexOf(l)<0)l="en";document.documentElement.lang=l;document.documentElement.dataset.locale=l;}catch(e){document.documentElement.lang="en";document.documentElement.dataset.locale="en";}})();`;
