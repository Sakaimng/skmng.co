/**
 * Flip `SHOP_LAUNCHED` to `true` when the shop is ready for public launch.
 * Until then, `/shop` stays hidden in production but is available in local
 * `next dev` so you can still edit and preview it.
 */
const SHOP_LAUNCHED = false;

export const SHOP_PUBLIC =
  SHOP_LAUNCHED || process.env.NODE_ENV === "development";

/**
 * Flip `JOURNAL_LAUNCHED` to `true` when the journal should be reachable again.
 * Until then, `/journal` is omitted from nav and returns not found.
 */
const JOURNAL_LAUNCHED = false;

export const JOURNAL_PUBLIC = JOURNAL_LAUNCHED;

import { stripLocalePrefix } from "@/lib/localePath";

/** Public path for the work gallery (formerly /project and /work). */
export const SERIES_HREF = "/series";

export function isSeriesPath(pathname: string) {
  const path = stripLocalePrefix(pathname || "/");
  return path === SERIES_HREF || path.startsWith(`${SERIES_HREF}/`);
}

export function isSeriesDetailPath(pathname: string) {
  return /^\/series\/[^/]+$/.test(stripLocalePrefix(pathname || "/"));
}

type NavItemDef = {
  href: string;
  key: "project" | "graph" | "journal" | "shop" | "info";
  label: string;
};

function buildNavItems() {
  const items: NavItemDef[] = [
    { href: "/series", key: "project", label: "Series" },
    { href: "/graph", key: "graph", label: "Graph" },
  ];
  if (JOURNAL_PUBLIC) {
    items.push({ href: "/journal", key: "journal", label: "Journal" });
  }
  if (SHOP_PUBLIC) {
    items.push({ href: "/shop", key: "shop", label: "Shop" });
  }
  items.push({ href: "/info-contact", key: "info", label: "Info" });
  return items.map((item, index) => ({
    ...item,
    index: String(index + 1).padStart(2, "0"),
  }));
}

/** Primary site destinations — single source for desktop + mobile chrome. */
export const NAV_ITEMS = buildNavItems();

export type NavItem = (typeof NAV_ITEMS)[number];

export function getActiveNavItem(pathname: string): NavItem | null {
  const path = stripLocalePrefix(pathname || "/");
  return (
    NAV_ITEMS.find(
      (item) => path === item.href || path.startsWith(`${item.href}/`),
    ) ?? null
  );
}
