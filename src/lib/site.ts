/** Canonical production origin — used for metadata, sitemap, and JSON-LD. */
export const siteUrl = "https://skmng.co" as const;

/**
 * Open Graph / Twitter share image — 1200×630 landscape derived from
 * `public/assets/NIIGATA/L1080509.jpg` (Kai's own work).
 */
export const defaultOgImagePath = "/og/share-1200x630.jpg" as const;

/** Intrinsic pixel size of {@link defaultOgImagePath}. */
export const defaultOgImageSize = { width: 1200, height: 630 } as const;

/** Portrait used as the Info page social image. */
export const portraitOgImagePath = "/assets/KURO.jpg" as const;
export const portraitOgImageSize = { width: 1997, height: 3000 } as const;

export function absoluteUrl(pathname: string): string {
  const p = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return new URL(p, `${siteUrl}/`).toString();
}

/**
 * Single source of truth for who SKMNG is. Consumed by metadata, JSON-LD,
 * the crawlable sr-only content, and `/llms.txt`. Facts here are taken
 * verbatim from the site's own bio copy — keep it truthful.
 */
export const profile = {
  /** Brand used in the visible UI. */
  name: "SKMNG",
  /** Legal / search name. */
  legalName: "Kai Ming Wong",
  /** Additional search aliases (romanisation order used on documents). */
  alternateNames: ["SKMNG", "WONG KAI MING"] as const,
  /** Short, entity-dense one-liner for descriptions and AI answer engines. */
  tagline:
    "Kai Ming Wong (SKMNG) is a Hong Kong–born, Tokyo-based visual storyteller, photographer, artist and graphic designer.",
  /** Longer factual summary used in JSON-LD and llms.txt. */
  bio: "Kai Ming Wong (SKMNG) is a visual storyteller, photographer, artist and graphic designer. Born in Hong Kong and based in Tokyo, Japan, his work centres on composition, silhouette and emotional resonance. He began photographing with his mother's camera at the age of 14 and works exclusively with prime lenses — 28mm and 43mm — moving with the frame rather than zooming.",
  jobTitles: [
    "Photographer",
    "Visual storyteller",
    "Artist",
    "Graphic designer",
  ],
  knowsAbout: [
    "Photography",
    "Cinematic photography",
    "Composition",
    "Prime lens photography",
    "Street photography",
    "Visual storytelling",
    "Graphic design",
  ],
  birthPlace: "Hong Kong",
  location: { city: "Tokyo", country: "JP" },
  email: "info@skmng.co",
  instagram: "https://www.instagram.com/skmng.co/",
  instagramHandle: "skmng.co",
  threads: "https://www.threads.com/@skmng.co",
  threadsHandle: "skmng.co",
  cosmos: "https://www.cosmos.so/skmng.co",
  bookTitle: "A Journey of Solitude",
  book: "https://www.blurb.co.uk/b/12674695-a-journey-of-solitude",
} as const;

/** External profiles for schema.org `sameAs`. */
export const sameAs = [profile.threads, profile.instagram, profile.cosmos] as const;
