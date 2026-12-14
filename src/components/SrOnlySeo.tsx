import { localizePath } from "@/lib/i18n/routing";
import { profile } from "@/lib/site";

/**
 * Crawlable, accessible content that is visually hidden (`sr-only`) so it never
 * touches the minimal visual design. These are server components: they render
 * into the SSR HTML on every request, so crawlers and AI answer engines — which
 * do not run the client preloader/animation system — always receive real
 * headings, descriptive prose, and followable internal links. The copy is
 * truthful (taken from the site's own bio), so this is legitimate accessibility
 * markup, not cloaking.
 *
 * Both English and Japanese public URLs are listed so crawlers discover `/ja`.
 */

const NAV_LINK_DEFS = [
  {
    englishPath: "/",
    en: "Home — photography archive",
    ja: "ホーム——写真アーカイブ",
  },
  { englishPath: "/project", en: "Project", ja: "プロジェクト" },
  { englishPath: "/graph", en: "Graph", ja: "グラフィック" },
  { englishPath: "/journal", en: "Journal", ja: "ジャーナル" },
  {
    englishPath: "/info-contact",
    en: "Info & contact",
    ja: "インフォとコンタクト",
  },
] as const;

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
        {NAV_LINK_DEFS.map((link) => {
          const enHref = localizePath(link.englishPath, "en");
          const jaHref = localizePath(link.englishPath, "ja");
          return (
            <li key={link.englishPath}>
              <a href={enHref} tabIndex={-1} hrefLang="en">
                {link.en}
              </a>
              {link.englishPath === "/journal" ? null : (
                <>
                  {" · "}
                  <a href={jaHref} tabIndex={-1} hrefLang="ja">
                    {link.ja}
                  </a>
                </>
              )}
            </li>
          );
        })}
      </ul>
      <p>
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
      </p>
      <p>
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
