/** Primary site destinations — single source for desktop + mobile chrome. */
export const NAV_ITEMS = [
  { href: "/project", key: "project", label: "Project", index: "01" },
  { href: "/graph", key: "graph", label: "Graph", index: "02" },
  { href: "/journal", key: "journal", label: "Journal", index: "03" },
  { href: "/shop", key: "shop", label: "Shop", index: "04" },
  { href: "/info-contact", key: "info", label: "Info", index: "05" },
] as const;

export type NavItem = (typeof NAV_ITEMS)[number];

export function getActiveNavItem(pathname: string): NavItem | null {
  const path = pathname || "/";
  return (
    NAV_ITEMS.find(
      (item) => path === item.href || path.startsWith(`${item.href}/`),
    ) ?? null
  );
}
