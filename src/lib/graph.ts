import { GRAPH_POSTER_URL_VERSION } from "@/data/graphPosterManifest";

export type GraphPoster = {
  id: string;
  file: string;
  title: string;
  src: string;
  /** Optional hover twin (`Name copy.jpg`) — crossfades over `src` on hover. */
  hoverSrc?: string;
  width: number;
  height: number;
  alt: string;
};

/** Public URL for a poster file under `/public/graph`. */
export function graphPosterUrl(file: string) {
  const path = `/graph/${file
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/")}`;
  return `${path}?v=${GRAPH_POSTER_URL_VERSION}`;
}

/** Human title from a poster filename (no extension). */
export function graphPosterTitle(file: string) {
  const base = file
    .replace(/\.[^.]+$/, "")
    // Drop trailing camera / export dates: "20261127", "2026-11-27"
    .replace(/[\s_-]*\d{4}[-_]?\d{2}[-_]?\d{2}$/, "")
    .trim();
  return base.replace(/\sx\s/gi, " × ");
}
