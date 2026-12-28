import { graphPosterManifest } from "@/data/graphPosterManifest";
import {
  graphPosterThumbUrl,
  graphPosterTitle,
  graphPosterUrl,
  type GraphPoster,
} from "@/lib/graph";

/**
 * Poster sheets for `/graph`.
 * Dimensions come from `scripts/generate-graph-assets.mjs` so project pages
 * never pull sharp/fs over the print masters at request time.
 */
export async function getGraphPosters(): Promise<GraphPoster[]> {
  return graphPosterManifest.map((row) => {
    const title = graphPosterTitle(row.file);
    const hoverFile =
      "hoverFile" in row && typeof row.hoverFile === "string"
        ? row.hoverFile
        : undefined;
    return {
      id: row.file,
      file: row.file,
      title,
      src: graphPosterUrl(row.file),
      thumbSrc: graphPosterThumbUrl(row.file),
      ...(hoverFile ? { hoverSrc: graphPosterUrl(hoverFile) } : {}),
      width: row.width,
      height: row.height,
      alt: `${title} poster`,
    };
  });
}
