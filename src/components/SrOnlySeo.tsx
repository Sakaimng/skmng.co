import { JOURNAL_PUBLIC, SHOP_PUBLIC } from "@/lib/nav";
import { profile } from "@/lib/site";

/**
 * Crawlable, accessible content that is visually hidden (`sr-only`) so it never
 * touches the minimal visual design. These are server components: they render
 * into the SSR HTML on every request, so crawlers and AI answer engines — which
 * do not run the client preloader/animation system — always receive real
 * headings, descriptive prose, and followable internal links. The copy is
 * truthful (taken from the site's own bio), so this is legitimate accessibility
 * markup, not cloaking.
 */

const NAV_LINKS: readonly { href: string; label: string }[] = [
  { href: "/", label: "Home — photography archive" },
  { href: "/series", label: "Series" },
  { href: "/graph", label: "Graph" },
  ...(JOURNAL_PUBLIC ? [{ href: "/journal", label: "Journal" }] : []),
  ...(SHOP_PUBLIC ? [{ href: "/shop", label: "Shop" }] : []),
  { href: "/info-contact", label: "Info & contact" },
];

const JA_NAV_LINKS: readonly { href: string; label: string }[] = [
  { href: "/ja", label: "ホーム — 写真アーカイブ" },
  { href: "/ja/series", label: "シリーズ" },
  { href: "/ja/graph", label: "グラフィック" },
  ...(JOURNAL_PUBLIC ? [{ href: "/ja/journal", label: "ジャーナル" }] : []),
  ...(SHOP_PUBLIC ? [{ href: "/ja/shop", label: "ショップ" }] : []),
  { href: "/ja/info-contact", label: "インフォとコンタクト" },
];

/**
 * Real `<a href>` links so internal pages are discoverable by crawlers. They stay
 * out of the Tab order (tabIndex -1): focus on a visually hidden link is invisible,
 * and every target is reachable through the visible nav. Screen-reader browse mode
 * still reads them.
 */
export function SrSiteNav() {
  return (
    <nav aria-label="SKMNG site navigation" className="sr-only">
      <ul>
        {NAV_LINKS.map((link) => (
          <li key={link.href}>
            <a href={link.href} tabIndex={-1}>
              {link.label}
            </a>
          </li>
        ))}
        {JA_NAV_LINKS.map((link) => (
          <li key={link.href}>
            <a href={link.href} tabIndex={-1} hrefLang="ja">
              {link.label}
            </a>
          </li>
        ))}
      </ul>
      <p>
        Contact SKMNG by email at{" "}
        <a href={`mailto:${profile.email}`} tabIndex={-1}>
          {profile.email}
        </a>{" "}
        on Instagram{" "}
        <a href={profile.instagram} rel="me" tabIndex={-1}>
          @{profile.instagramHandle}
        </a>{" "}
        or on Threads{" "}
        <a href={profile.threads} rel="me" tabIndex={-1}>
          @{profile.threadsHandle}
        </a>
        . Photobook:{" "}
        <a href={profile.book} tabIndex={-1}>
          {profile.bookTitle}
        </a>
        .
      </p>
    </nav>
  );
}

/** Visually-hidden `<h1>` + descriptive prose for a single route. */
export function SrPageIntro({
  heading,
  paragraphs,
}: {
  heading: string;
  paragraphs: readonly string[];
}) {
  return (
    <header className="sr-only">
      <h1>{heading}</h1>
      {paragraphs.map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </header>
  );
}
