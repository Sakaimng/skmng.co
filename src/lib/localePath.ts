import type { Locale } from "@/lib/locale";

/** Crawlable Japanese URLs live under `/ja`. English stays unprefixed. */
export const JA_PREFIX = "/ja";

export function stripLocalePrefix(pathname: string): string {
  const path = pathname || "/";
  if (path === JA_PREFIX) return "/";
  if (path.startsWith(`${JA_PREFIX}/`)) {
    const rest = path.slice(JA_PREFIX.length);
    return rest.startsWith("/") ? rest : `/${rest}`;
  }
  return path;
}

export function isJapanesePath(pathname: string): boolean {
  const path = pathname || "/";
  return path === JA_PREFIX || path.startsWith(`${JA_PREFIX}/`);
}

/**
 * Public href for a locale. Japanese is a real path; 繁體中文, 한국어, and
 * Français stay client-side on the current URL.
 */
export function localizeHref(href: string, locale: Locale): string {
  if (!href.startsWith("/")) return href;
  const bare = stripLocalePrefix(href);
  if (locale !== "ja") return bare;
  return bare === "/" ? JA_PREFIX : `${JA_PREFIX}${bare}`;
}

export function localeSwitchHref(
  pathname: string,
  nextLocale: Locale,
  currentLocale: Locale,
): string | null {
  const bare = stripLocalePrefix(pathname || "/");
  if (nextLocale === "ja") {
    return bare === "/" ? JA_PREFIX : `${JA_PREFIX}${bare}`;
  }
  if (currentLocale === "ja" || isJapanesePath(pathname)) {
    return bare;
  }
  return null;
}
