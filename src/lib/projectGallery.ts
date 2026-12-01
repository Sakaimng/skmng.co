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
 * the stacked rhythm; portrait slots use the project's first upright image when
 * it has one, otherwise the thumbnail is cover-cropped.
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
    const upright = project.images.find(
      (image) =>
        image.width != null &&
        image.height != null &&
        image.height > image.width,
    );
    const image = format === "portrait" && upright ? upright : thumbnail;

    return {
      slug: project.slug,
      title: project.title,
      format,
      imageUrl: image?.url ?? project.thumbnailUrl,
      imageWidth: image?.width ?? FALLBACK_WIDTH,
      imageHeight: image?.height ?? FALLBACK_HEIGHT,
    };
  });
}
