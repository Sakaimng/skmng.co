import { GRAPH_POSTER_URL_VERSION } from "@/data/graphPosterManifest";

export type GraphPoster = {
  id: string;
  file: string;
  title: string;
  /** 2560px web master — lightbox only. */
  src: string;
  /** ~1600px WebP for the exhibition strip. */
  displaySrc: string;
  /** Small WebP used by the index strip so the 2560px masters stay off the thumbs. */
  thumbSrc: string;
  /** Optional hover twin (`Name copy.jpg`) — crossfades over `src` on hover. */
  hoverSrc?: string;
  /** Display-sized hover twin for the exhibition strip. */
  displayHoverSrc?: string;
  width: number;
  height: number;
  alt: string;
};

/** Opening sheet — sits in the centre of `/graph` on landing. */
export const GRAPH_CENTER_POSTER_FILE =
  "SKMNG.CO POSTER CARO A1 _ 594x841 mm.jpg";

/** Public URL for a poster file under `/public/graph`. */
export function graphPosterUrl(file: string) {
  const path = `/graph/${file
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/")}`;
  return `${path}?v=${GRAPH_POSTER_URL_VERSION}`;
}

/** Public URL for a poster index thumb under `/public/graph/thumbs`. */
export function graphPosterThumbUrl(file: string) {
  const stem = file.replace(/\.[^.]+$/, "");
  const path = `/graph/thumbs/${encodeURIComponent(stem)}.webp`;
  return `${path}?v=${GRAPH_POSTER_URL_VERSION}`;
}

/** Public URL for a gallery display sheet under `/public/graph/display`. */
export function graphPosterDisplayUrl(file: string) {
  const stem = file.replace(/\.[^.]+$/, "");
  const path = `/graph/display/${encodeURIComponent(stem)}.webp`;
  return `${path}?v=${GRAPH_POSTER_URL_VERSION}`;
}

/** Human title from a poster filename (no extension). */
export function graphPosterTitle(file: string) {
  const base = file
    .replace(/\.[^.]+$/, "")
    // Drop trailing camera / export dates: "20261127", "2026-11-27"
    .replace(/[\s_-]*\d{4}[-_]?\d{2}[-_]?\d{2}$/, "")
    // Drop print-export size tags, keep A1 so two Fleur sheets stay distinct.
    .replace(/\s*[_-]?\s*\d+\s*[x×]\s*\d+\s*mm$/i, "")
    .trim();
  return base.replace(/\sx\s/gi, " × ");
}
