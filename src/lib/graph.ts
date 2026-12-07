/** Bump when public/graph files change after immutable cache headers. */
const GRAPH_URL_VERSION = "20261207";

export type GraphPoster = {
  id: string;
  file: string;
  title: string;
  src: string;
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
  return `${path}?v=${GRAPH_URL_VERSION}`;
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
