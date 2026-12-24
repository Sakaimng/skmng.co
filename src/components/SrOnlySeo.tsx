import { getSeoCopy } from "@/lib/i18n/seo";
import { localizePath, type RouteLocale } from "@/lib/i18n/routing";
import { SHOP_PUBLIC } from "@/lib/nav";
import { profile } from "@/lib/site";

/**
 * Crawlable, accessible content that is visually hidden (`sr-only`) so it never
 * touches the minimal visual design. These are server components: they render
 * into the SSR HTML on every request, so crawlers and AI answer engines — which
 * do not run the client preloader/animation system — always receive real
 * headings, descriptive prose, and followable internal links.
 */

function navLinks(locale: RouteLocale) {
  const copy = getSeoCopy(locale);
  return [
    { href: localizePath("/", locale), label: copy.srNavHome },
    { href: localizePath("/project", locale), label: copy.srNavProject },
    { href: localizePath("/graph", locale), label: copy.srNavGraph },
    // Journal stays English-only (private).
    { href: "/journal", label: copy.srNavJournal },
    ...(SHOP_PUBLIC ? [{ href: "/shop", label: copy.srNavShop }] : []),
    { href: localizePath("/info-contact", locale), label: copy.srNavInfo },
  ] as const;
}

/**
 * Real `<a href>` links so internal pages are discoverable by crawlers. They stay
 * out of the Tab order (tabIndex -1): focus on a visually hidden link is invisible,
 * and every target is reachable through the visible nav. Screen-reader browse mode
 * still reads them.
 */
export function SrSiteNav({ locale = "en" }: { locale?: RouteLocale }) {
  const copy = getSeoCopy(locale);
  const links = navLinks(locale);

  return (
    <nav aria-label={copy.srNavLabel} className="sr-only">
      <ul>
        {links.map((link) => (
          <li key={link.href}>
            <a href={link.href} tabIndex={-1}>
              {link.label}
            </a>
          </li>
        ))}
      </ul>
      <p>
        {locale === "ja" ? (
          <>
            SKMNGへの連絡はメール（
            <a href={`mailto:${profile.email}`} tabIndex={-1}>
              {profile.email}
            </a>
            ）または Threads（
            <a href={profile.threads} rel="me" tabIndex={-1}>
              @{profile.threadsHandle}
            </a>
            ）まで。写真集：
            <a href={profile.book} tabIndex={-1}>
              {profile.bookTitle}
            </a>
            。
          </>
        ) : (
          <>
            Contact SKMNG by email at{" "}
            <a href={`mailto:${profile.email}`} tabIndex={-1}>
              {profile.email}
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
          </>
        )}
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
