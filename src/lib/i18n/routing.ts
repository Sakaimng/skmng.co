/**
 * URL locale routing: English stays unprefixed; Japanese lives under `/ja`.
 * UI overlay locales (zh-Hant, ko, fr) are client-only and use English URLs.
 */

export const ROUTE_LOCALES = ["en", "ja"] as const;

export type RouteLocale = (typeof ROUTE_LOCALES)[number];

export const DEFAULT_ROUTE_LOCALE: RouteLocale = "en";

export const JA_PREFIX = "/ja";

/** Paths that stay English-only (private / not localised). */
export const ENGLISH_ONLY_PREFIXES = ["/journal"] as const;

export function isRouteLocale(value: string | null | undefined): value is RouteLocale {
  return value === "en" || value === "ja";
}

export function getRouteLocaleFromPathname(pathname: string): RouteLocale {
  const path = pathname || "/";
  return path === JA_PREFIX || path.startsWith(`${JA_PREFIX}/`) ? "ja" : "en";
}

/** Strip `/ja` so route logic can compare against English path shapes. */
export function stripLocalePrefix(pathname: string): string {
  const path = pathname || "/";
  if (path === JA_PREFIX) return "/";
  if (path.startsWith(`${JA_PREFIX}/`)) {
    const rest = path.slice(JA_PREFIX.length);
    return rest.startsWith("/") ? rest : `/${rest}`;
  }
  return path;
}

export function isEnglishOnlyPath(pathname: string): boolean {
  const bare = stripLocalePrefix(pathname);
  return ENGLISH_ONLY_PREFIXES.some(
    (prefix) => bare === prefix || bare.startsWith(`${prefix}/`),
  );
}

/**
 * Prefix a site path for the given route locale.
 * Journal (and other English-only paths) never receive `/ja`.
 */
export function localizePath(pathname: string, locale: RouteLocale): string {
  const bare = stripLocalePrefix(pathname);
  if (locale === "en" || isEnglishOnlyPath(bare)) return bare;
  if (bare === "/") return JA_PREFIX;
  return `${JA_PREFIX}${bare}`;
}

export function switchRouteLocalePath(
  pathname: string,
  nextLocale: RouteLocale,
): string {
  return localizePath(pathname, nextLocale);
}

export function isHomePath(pathname: string): boolean {
  return stripLocalePrefix(pathname) === "/";
}

export function isProjectIndexPath(pathname: string): boolean {
  return stripLocalePrefix(pathname) === "/project";
}

export function isProjectDetailPath(pathname: string): boolean {
  return /^\/project\/[^/]+$/.test(stripLocalePrefix(pathname));
}

export function isProjectSectionPath(pathname: string): boolean {
  const bare = stripLocalePrefix(pathname);
  return bare === "/project" || bare.startsWith("/project/");
}

export function isGraphPath(pathname: string): boolean {
  return stripLocalePrefix(pathname) === "/graph";
}

export function isInfoPath(pathname: string): boolean {
  return stripLocalePrefix(pathname) === "/info-contact";
}

export function htmlLangForRouteLocale(locale: RouteLocale): "en" | "ja" {
  return locale === "ja" ? "ja" : "en";
}

export function ogLocaleForRouteLocale(locale: RouteLocale): "en_GB" | "ja_JP" {
  return locale === "ja" ? "ja_JP" : "en_GB";
}

export function alternateOgLocale(locale: RouteLocale): "en_GB" | "ja_JP" {
  return locale === "ja" ? "en_GB" : "ja_JP";
}
