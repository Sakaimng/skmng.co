import type { AssetImage } from "@/lib/assets";
import {
  absoluteUrl,
  defaultOgImagePath,
  profile,
  sameAs,
  siteUrl,
} from "@/lib/site";
import { workProjectPath, type WorkProject } from "@/lib/works";

/**
 * schema.org JSON-LD builders. The Person + WebSite nodes are defined once in
 * the site-wide graph (rendered from the root layout); every per-page graph
 * references them by `@id` instead of redefining them. Consumers (Google,
 * AI answer engines) merge all JSON-LD on a page into a single graph.
 */

export const websiteId = `${siteUrl}/#website`;
export const personId = `${siteUrl}/#person`;

const CONTEXT = "https://schema.org" as const;

export type SeoLocale = "en" | "ja";

function localizedPath(path: string, locale: SeoLocale) {
  if (locale !== "ja") return path;
  return path === "/" ? "/ja" : `/ja${path}`;
}

function personNode() {
  return {
    "@type": "Person",
    "@id": personId,
    name: profile.personName,
    alternateName: [profile.name, profile.personNameJa],
    url: siteUrl,
    image: absoluteUrl(defaultOgImagePath),
    description: profile.bio,
    jobTitle: [...profile.jobTitles],
    knowsAbout: [...profile.knowsAbout],
    birthPlace: { "@type": "Place", name: profile.birthPlace },
    homeLocation: {
      "@type": "Place",
      name: profile.location.city,
      address: {
        "@type": "PostalAddress",
        addressLocality: profile.location.city,
        addressCountry: profile.location.country,
      },
    },
    workLocation: { "@type": "Place", name: profile.location.city },
    email: `mailto:${profile.email}`,
    sameAs: [...sameAs],
  };
}

function websiteNode(locale: SeoLocale) {
  return {
    "@type": "WebSite",
    "@id": websiteId,
    url: siteUrl,
    name: profile.name,
    description: profile.tagline,
    inLanguage: locale,
    publisher: { "@id": personId },
    creator: { "@id": personId },
    about: { "@id": personId },
  };
}

/** WebSite + Person — rendered site-wide from the root layout. */
export function siteGraph(locale: SeoLocale = "en") {
  return { "@context": CONTEXT, "@graph": [websiteNode(locale), personNode()] };
}

function breadcrumbNode(trail: ReadonlyArray<{ name: string; path: string }>) {
  const last = trail[trail.length - 1]!;
  return {
    "@type": "BreadcrumbList",
    "@id": `${absoluteUrl(last.path)}#breadcrumb`,
    itemListElement: trail.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

/** Home (archive grid): CollectionPage → ImageGallery of the catalogue. */
export function homeGraph(images: AssetImage[], locale: SeoLocale = "en") {
  const path = localizedPath("/", locale);
  const url = locale === "ja" ? absoluteUrl("/ja") : siteUrl;
  const webpageId = `${url}#webpage`;
  const galleryId = `${url}#gallery`;
  const ja = locale === "ja";
  return {
    "@context": CONTEXT,
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": webpageId,
        url,
        name: ja
          ? "SKMNG | 東京を拠点とするビジュアルストーリーテラー"
          : "SKMNG — Tokyo-based visual storyteller and photographer",
        description: ja
          ? "香港生まれ、東京を拠点とするSKMNG。構図とシルエット、そして何より感情の共鳴を中心に写真を制作している。"
          : "The complete archive of cinematic, composition-led photographs by SKMNG, a Tokyo-based visual storyteller.",
        inLanguage: locale,
        isPartOf: { "@id": websiteId },
        about: { "@id": personId },
        primaryImageOfPage: absoluteUrl(defaultOgImagePath),
        mainEntity: { "@id": galleryId },
      },
      {
        "@type": "ImageGallery",
        "@id": galleryId,
        name: ja ? "SKMNG — 写真アーカイブ" : "SKMNG — photography archive",
        isPartOf: { "@id": webpageId },
        about: { "@id": personId },
        author: { "@id": personId },
        numberOfItems: images.length,
      },
      breadcrumbNode([{ name: ja ? "ホーム" : "Home", path }]),
    ],
  };
}

/** Project index: the ordered projects as a list. */
export function projectIndexGraph(
  projects: readonly WorkProject[],
  locale: SeoLocale = "en",
) {
  const path = localizedPath("/series", locale);
  const url = absoluteUrl(path);
  const ja = locale === "ja";
  return {
    "@context": CONTEXT,
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${url}#webpage`,
        url,
        name: ja ? "シリーズ | SKMNG" : "Series | SKMNG",
        description: ja
          ? "SKMNGによるクライアントワークと個人シリーズ。ビジュアルストーリーテリング、写真、デザイン。"
          : "Selected client and personal series by SKMNG.",
        inLanguage: locale,
        isPartOf: { "@id": websiteId },
        about: { "@id": personId },
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: projects.length,
          itemListElement: projects.map((project, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: project.title,
            url: absoluteUrl(localizedPath(workProjectPath(project.slug), locale)),
          })),
        },
      },
      breadcrumbNode([
        { name: ja ? "ホーム" : "Home", path: localizedPath("/", locale) },
        { name: ja ? "シリーズ" : "Series", path },
      ]),
    ],
  };
}

/** One project: the visible title, category, and photograph count. */
export function projectPageGraph(
  project: WorkProject,
  locale: SeoLocale = "en",
) {
  const path = localizedPath(workProjectPath(project.slug), locale);
  const url = absoluteUrl(path);
  const galleryId = `${url}#gallery`;
  const ja = locale === "ja";
  return {
    "@context": CONTEXT,
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${url}#webpage`,
        url,
        name: `${project.title} | SKMNG`,
        description: ja
          ? `${project.title} — SKMNGによる写真シリーズ。東京を拠点とするビジュアルストーリーテラー。`
          : `${project.title} — ${project.category.toLowerCase()} photography series by SKMNG, Tokyo-based visual storyteller.`,
        inLanguage: locale,
        isPartOf: { "@id": websiteId },
        about: { "@id": personId },
        primaryImageOfPage: absoluteUrl(project.thumbnailUrl),
        mainEntity: { "@id": galleryId },
      },
      {
        "@type": "ImageGallery",
        "@id": galleryId,
        name: project.title,
        creator: { "@id": personId },
        numberOfItems: project.images.length,
      },
      breadcrumbNode([
        { name: ja ? "ホーム" : "Home", path: localizedPath("/", locale) },
        {
          name: ja ? "シリーズ" : "Series",
          path: localizedPath("/series", locale),
        },
        { name: project.title, path },
      ]),
    ],
  };
}

/** Info/contact: ProfilePage about the Person. */
export function infoGraph(locale: SeoLocale = "en") {
  const path = localizedPath("/info-contact", locale);
  const webpageId = `${absoluteUrl(path)}#webpage`;
  const ja = locale === "ja";
  return {
    "@context": CONTEXT,
    "@graph": [
      {
        "@type": "ProfilePage",
        "@id": webpageId,
        url: absoluteUrl(path),
        name: ja
          ? "インフォ | SKMNG"
          : "About SKMNG — Tokyo-based visual storyteller",
        description: ja
          ? "香港生まれ、東京を拠点とするSKMNG。Instagram、メール、単焦点レンズについて。"
          : profile.bio,
        inLanguage: locale,
        isPartOf: { "@id": websiteId },
        about: { "@id": personId },
        mainEntity: { "@id": personId },
      },
      breadcrumbNode([
        { name: ja ? "ホーム" : "Home", path: localizedPath("/", locale) },
        { name: ja ? "インフォ" : "Info", path },
      ]),
    ],
  };
}
