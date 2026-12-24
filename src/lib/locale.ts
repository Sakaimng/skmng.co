import { safeLocalStorage } from "@/lib/safeStorage";

export const LOCALE_STORAGE_KEY = "skmng-locale";

export const LOCALE_CHANGED_EVENT = "skmng:locale-changed";

export const LOCALES = ["en", "ja", "zh-Hant", "ko", "fr"] as const;

export type Locale = (typeof LOCALES)[number];

/** Locales that only overlay the English URL (no dedicated routes). */
export const OVERLAY_LOCALES = ["zh-Hant", "ko", "fr"] as const;

export type OverlayLocale = (typeof OVERLAY_LOCALES)[number];

export function isLocale(value: string | null | undefined): value is Locale {
  return LOCALES.some((locale) => locale === value);
}

export function isOverlayLocale(
  value: string | null | undefined,
): value is OverlayLocale {
  return OVERLAY_LOCALES.some((locale) => locale === value);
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
  document.documentElement.lang = locale === "zh-Hant" ? "zh-Hant" : locale;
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

/**
 * Path is source of truth for en/ja. Overlay languages (zh-Hant/ko/fr) still
 * read from localStorage on English URLs. Stored `ja` on an English URL is
 * treated as `en` so crawlable `/ja` routes stay authoritative.
 */
export const localeInitScript = `(function(){try{var p=location.pathname;var onJa=p==="/ja"||p.indexOf("/ja/")===0;if(onJa){document.documentElement.lang="ja";document.documentElement.dataset.locale="ja";try{localStorage.setItem("${LOCALE_STORAGE_KEY}","ja")}catch(e){}return}var a=${JSON.stringify(LOCALES)};var l=localStorage.getItem("${LOCALE_STORAGE_KEY}");if(a.indexOf(l)<0||l==="ja")l="en";document.documentElement.lang=l;document.documentElement.dataset.locale=l;}catch(e){document.documentElement.lang="en";document.documentElement.dataset.locale="en";}})();`;
