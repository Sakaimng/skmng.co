import { getAssetDerivativeUrl } from "@/lib/assetUrls";
import type { WorkProject } from "@/lib/works";
import { getOrderedProjects } from "@/lib/works";

export type ProjectGalleryFormat = "portrait" | "landscape";

export type ProjectGalleryEntry = {
  slug: string;
  title: string;
  /** Plane shape in the strip (image is cover-fitted inside it). */
  format: ProjectGalleryFormat;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
};

/** Pin a plane shape for a project instead of the alternating default. */
const FORMAT_OVERRIDES: Partial<Record<string, ProjectGalleryFormat>> = {};

/** Used when a project image has no measured size (cover-fit corrects on load). */
const FALLBACK_WIDTH = 3;
const FALLBACK_HEIGHT = 2;

/**
 * Strip entries in directory order. Shapes alternate landscape / portrait for
 * the stacked rhythm; each plane always uses the project's curated thumbnail
 * (see PROJECT_THUMBNAILS in works.server.ts), cover-fitted into the plane.
 */
export function getProjectGalleryEntries(
  projects: WorkProject[],
): ProjectGalleryEntry[] {
  return getOrderedProjects(projects).map((project, index) => {
    const format: ProjectGalleryFormat =
      FORMAT_OVERRIDES[project.slug] ??
      (index % 2 === 0 ? "landscape" : "portrait");

    const thumbnail = project.images.find(
      (image) => image.url === project.thumbnailUrl,
    );
    // Mid WebP (~1440) — planes paint ~24–50vw; JPEG remains the load fallback.
    const imageUrl = thumbnail
      ? getAssetDerivativeUrl(thumbnail.id, "mid", "webp")
      : getAssetDerivativeUrl(project.thumbnailUrl, "mid", "webp");

    return {
      slug: project.slug,
      title: project.title,
      format,
      imageUrl,
      imageWidth: thumbnail?.width ?? FALLBACK_WIDTH,
      imageHeight: thumbnail?.height ?? FALLBACK_HEIGHT,
    };
  });
}
