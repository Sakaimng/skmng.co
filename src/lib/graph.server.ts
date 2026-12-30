import { graphPosterManifest } from "@/data/graphPosterManifest";
import {
  GRAPH_CENTER_POSTER_FILE,
  graphPosterDisplayUrl,
  graphPosterThumbUrl,
  graphPosterTitle,
  graphPosterUrl,
  type GraphPoster,
} from "@/lib/graph";

function withCenterPosterFirst(posters: GraphPoster[]) {
  const index = posters.findIndex(
    (poster) => poster.file === GRAPH_CENTER_POSTER_FILE,
  );
  if (index <= 0) return posters;
  return [...posters.slice(index), ...posters.slice(0, index)];
}

/**
 * Poster sheets for `/graph`.
 * Dimensions come from `scripts/generate-graph-assets.mjs` so project pages
 * never pull sharp/fs over the print masters at request time.
 * The opening centre sheet is rotated to index 0 so landing always focuses it.
 */
export async function getGraphPosters(): Promise<GraphPoster[]> {
  const posters = graphPosterManifest.map((row) => {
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
      displaySrc: graphPosterDisplayUrl(row.file),
      thumbSrc: graphPosterThumbUrl(row.file),
      ...(hoverFile
        ? {
            hoverSrc: graphPosterUrl(hoverFile),
            displayHoverSrc: graphPosterDisplayUrl(hoverFile),
          }
        : {}),
      width: row.width,
      height: row.height,
      alt: `${title} poster`,
    };
  });
  return withCenterPosterFirst(posters);
}
