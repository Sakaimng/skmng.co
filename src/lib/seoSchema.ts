import type { AssetImage } from "@/lib/assets";
import { getSeoCopy } from "@/lib/i18n/seo";
import {
  localizePath,
  type RouteLocale,
} from "@/lib/i18n/routing";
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

function inLanguage(locale: RouteLocale) {
  return locale === "ja" ? "ja" : "en";
}

function personNode(locale: RouteLocale = "en") {
  const copy = getSeoCopy(locale);
  return {
    "@type": "Person",
    "@id": personId,
    name: profile.name,
    url: siteUrl,
    image: absoluteUrl(defaultOgImagePath),
    description: copy.profileBio,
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

function websiteNode(locale: RouteLocale = "en") {
  const copy = getSeoCopy(locale);
  return {
    "@type": "WebSite",
    "@id": websiteId,
    url: locale === "ja" ? absoluteUrl("/ja") : siteUrl,
    name: profile.name,
    description: copy.profileTagline,
    // Site-wide node lists both public locales; page graphs set the active one.
    inLanguage: locale === "en" ? ["en", "ja"] : inLanguage(locale),
    publisher: { "@id": personId },
    creator: { "@id": personId },
    about: { "@id": personId },
  };
}

/** WebSite + Person — rendered site-wide from the root layout. */
export function siteGraph(locale: RouteLocale = "en") {
  return { "@context": CONTEXT, "@graph": [websiteNode(locale), personNode(locale)] };
}

function breadcrumbNode(
  trail: ReadonlyArray<{ name: string; path: string }>,
) {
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
export function homeGraph(images: AssetImage[], locale: RouteLocale = "en") {
  const copy = getSeoCopy(locale);
  const homePath = localizePath("/", locale);
  const webpageId = `${absoluteUrl(homePath)}#webpage`;
  const galleryId = `${absoluteUrl(homePath)}#gallery`;
  return {
    "@context": CONTEXT,
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": webpageId,
        url: absoluteUrl(homePath),
        name: copy.homeJsonLdName,
        description: copy.homeJsonLdDescription,
        inLanguage: inLanguage(locale),
        isPartOf: { "@id": websiteId },
        about: { "@id": personId },
        primaryImageOfPage: absoluteUrl(defaultOgImagePath),
        mainEntity: { "@id": galleryId },
      },
      {
        "@type": "ImageGallery",
        "@id": galleryId,
        name: copy.homeGalleryName,
        isPartOf: { "@id": webpageId },
        about: { "@id": personId },
        author: { "@id": personId },
        numberOfItems: images.length,
      },
      breadcrumbNode([{ name: copy.breadcrumbHome, path: homePath }]),
    ],
  };
}

/** Project index: the ordered projects as a list. */
export function projectIndexGraph(
  projects: readonly WorkProject[],
  locale: RouteLocale = "en",
) {
  const copy = getSeoCopy(locale);
  const path = localizePath("/project", locale);
  const url = absoluteUrl(path);
  return {
    "@context": CONTEXT,
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${url}#webpage`,
        url,
        name: `${copy.projectTitle} | SKMNG`,
        description: copy.projectOgDescription,
        inLanguage: inLanguage(locale),
        isPartOf: { "@id": websiteId },
        about: { "@id": personId },
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: projects.length,
          itemListElement: projects.map((project, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: project.title,
            url: absoluteUrl(workProjectPath(project.slug, locale)),
          })),
        },
      },
      breadcrumbNode([
        { name: copy.breadcrumbHome, path: localizePath("/", locale) },
        { name: copy.breadcrumbProject, path },
      ]),
    ],
  };
}

/** One project: the visible title, category, and photograph count. */
export function projectPageGraph(
  project: WorkProject,
  locale: RouteLocale = "en",
) {
  const copy = getSeoCopy(locale);
  const path = workProjectPath(project.slug, locale);
  const url = absoluteUrl(path);
  const galleryId = `${url}#gallery`;
  const categoryLabel = copy.categoryLabel[project.category];
  return {
    "@context": CONTEXT,
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${url}#webpage`,
        url,
        name: `${project.title} | SKMNG`,
        description: copy.projectDetailDescription(project.title, categoryLabel),
        inLanguage: inLanguage(locale),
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
        { name: copy.breadcrumbHome, path: localizePath("/", locale) },
        {
          name: copy.breadcrumbProject,
          path: localizePath("/project", locale),
        },
        { name: project.title, path },
      ]),
    ],
  };
}

/** @deprecated Alias — home is the archive. */
export function archiveGraph(images: AssetImage[], locale: RouteLocale = "en") {
  return homeGraph(images, locale);
}

/** Info/contact: ProfilePage about the Person. */
export function infoGraph(locale: RouteLocale = "en") {
  const copy = getSeoCopy(locale);
  const path = localizePath("/info-contact", locale);
  const webpageId = `${absoluteUrl(path)}#webpage`;
  return {
    "@context": CONTEXT,
    "@graph": [
      {
        "@type": "ProfilePage",
        "@id": webpageId,
        url: absoluteUrl(path),
        name: copy.infoJsonLdName,
        description: copy.profileBio,
        inLanguage: inLanguage(locale),
        isPartOf: { "@id": websiteId },
        about: { "@id": personId },
        mainEntity: { "@id": personId },
      },
      breadcrumbNode([
        { name: copy.breadcrumbHome, path: localizePath("/", locale) },
        { name: copy.breadcrumbInfo, path },
      ]),
    ],
  };
}
