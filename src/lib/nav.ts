import { stripLocalePrefix } from "@/lib/i18n/routing";

/**
 * Flip `SHOP_LAUNCHED` to `true` when the shop is ready for public launch.
 * Until then, `/shop` stays hidden in production but is available in local
 * `next dev` so you can still edit and preview it.
 */
const SHOP_LAUNCHED = false;

export const SHOP_PUBLIC =
  SHOP_LAUNCHED || process.env.NODE_ENV === "development";

/** Primary site destinations — single source for desktop + mobile chrome. */
export const NAV_ITEMS = SHOP_PUBLIC
  ? ([
      { href: "/project", key: "project", label: "Project", index: "01" },
      { href: "/graph", key: "graph", label: "Graph", index: "02" },
      { href: "/journal", key: "journal", label: "Journal", index: "03" },
      { href: "/shop", key: "shop", label: "Shop", index: "04" },
      { href: "/info-contact", key: "info", label: "Info", index: "05" },
    ] as const)
  : ([
      { href: "/project", key: "project", label: "Project", index: "01" },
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
