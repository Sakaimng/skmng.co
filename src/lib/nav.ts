/**
 * Flip `SHOP_LAUNCHED` to `true` when the shop is ready for public launch.
 * Until then, `/shop` stays hidden in production but is available in local
 * `next dev` so you can still edit and preview it.
 */
const SHOP_LAUNCHED = false;

export const SHOP_PUBLIC =
  SHOP_LAUNCHED || process.env.NODE_ENV === "development";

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

/** Primary site destinations — single source for desktop + mobile chrome. */
export const NAV_ITEMS = SHOP_PUBLIC
  ? ([
      { href: "/series", key: "project", label: "Series", index: "01" },
      { href: "/graph", key: "graph", label: "Graph", index: "02" },
      { href: "/journal", key: "journal", label: "Journal", index: "03" },
      { href: "/shop", key: "shop", label: "Shop", index: "04" },
      { href: "/info-contact", key: "info", label: "Info", index: "05" },
    ] as const)
  : ([
      { href: "/series", key: "project", label: "Series", index: "01" },
      { href: "/graph", key: "graph", label: "Graph", index: "02" },
      { href: "/journal", key: "journal", label: "Journal", index: "03" },
      { href: "/info-contact", key: "info", label: "Info", index: "04" },
    ] as const);

export type NavItem = (typeof NAV_ITEMS)[number];

export function getActiveNavItem(pathname: string): NavItem | null {
  const path = stripLocalePrefix(pathname || "/");
  return (
    NAV_ITEMS.find(
      (item) => path === item.href || path.startsWith(`${item.href}/`),
    ) ?? null
  );
}
