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

function personNode() {
  return {
    "@type": "Person",
    "@id": personId,
    name: profile.name,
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

function websiteNode() {
  return {
    "@type": "WebSite",
    "@id": websiteId,
    url: siteUrl,
    name: profile.name,
    description: profile.tagline,
    inLanguage: "en",
    publisher: { "@id": personId },
    creator: { "@id": personId },
    about: { "@id": personId },
  };
}

/** WebSite + Person — rendered site-wide from the root layout. */
export function siteGraph() {
  return { "@context": CONTEXT, "@graph": [websiteNode(), personNode()] };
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
export function homeGraph(images: AssetImage[]) {
  const webpageId = `${siteUrl}/#webpage`;
  const galleryId = `${siteUrl}/#gallery`;
  return {
    "@context": CONTEXT,
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": webpageId,
        url: siteUrl,
        name: "SKMNG — Tokyo-based visual storyteller and photographer",
        description:
          "The complete archive of cinematic, composition-led photographs by SKMNG, a Tokyo-based visual storyteller.",
        inLanguage: "en",
        isPartOf: { "@id": websiteId },
        about: { "@id": personId },
        primaryImageOfPage: absoluteUrl(defaultOgImagePath),
        mainEntity: { "@id": galleryId },
      },
      {
        "@type": "ImageGallery",
        "@id": galleryId,
        name: "SKMNG — photography archive",
        isPartOf: { "@id": webpageId },
        about: { "@id": personId },
        author: { "@id": personId },
        numberOfItems: images.length,
      },
      breadcrumbNode([{ name: "Home", path: "/" }]),
    ],
  };
}

/** Project index: the ordered projects as a list. */
export function projectIndexGraph(projects: readonly WorkProject[]) {
  const url = absoluteUrl("/project");
  return {
    "@context": CONTEXT,
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${url}#webpage`,
        url,
        name: "Project | SKMNG",
        description: "Selected client and personal projects by SKMNG.",
        inLanguage: "en",
        isPartOf: { "@id": websiteId },
        about: { "@id": personId },
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: projects.length,
          itemListElement: projects.map((project, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: project.title,
            url: absoluteUrl(workProjectPath(project.slug)),
          })),
        },
      },
      breadcrumbNode([
        { name: "Home", path: "/" },
        { name: "Project", path: "/project" },
      ]),
    ],
  };
}

/** One project: the visible title, category, and photograph count. */
export function projectPageGraph(project: WorkProject) {
  const path = workProjectPath(project.slug);
  const url = absoluteUrl(path);
  const galleryId = `${url}#gallery`;
  return {
    "@context": CONTEXT,
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${url}#webpage`,
        url,
        name: `${project.title} | SKMNG`,
        description: `${project.title} — ${project.category.toLowerCase()} photography project by SKMNG, Tokyo-based visual storyteller.`,
        inLanguage: "en",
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
        { name: "Home", path: "/" },
        { name: "Project", path: "/project" },
        { name: project.title, path },
      ]),
    ],
  };
}

/** @deprecated Alias — home is the archive. */
export function archiveGraph(images: AssetImage[]) {
  return homeGraph(images);
}

/** Info/contact: ProfilePage about the Person. */
export function infoGraph() {
  const webpageId = `${absoluteUrl("/info-contact")}#webpage`;
  return {
    "@context": CONTEXT,
    "@graph": [
      {
        "@type": "ProfilePage",
        "@id": webpageId,
        url: absoluteUrl("/info-contact"),
        name: "About SKMNG — Tokyo-based visual storyteller",
        description: profile.bio,
        inLanguage: "en",
        isPartOf: { "@id": websiteId },
        about: { "@id": personId },
        mainEntity: { "@id": personId },
      },
      breadcrumbNode([
        { name: "Home", path: "/" },
        { name: "Info", path: "/info-contact" },
      ]),
    ],
  };
}
