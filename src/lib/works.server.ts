import { workAssetManifest } from "@/data/workAssetManifest";
import type { AssetImage } from "@/lib/assets";
import { getAssetUrl } from "@/lib/assetUrls";
import type { WorkProject } from "@/lib/works";
import { WORK_CATEGORY_ORDER, getProjectCategory } from "@/lib/works";

/** Subdirs of `public/assets/` that are not client work projects. */
const RESERVED_ASSET_DIRS = new Set(["portrait", "grid", "mid"]); // grid/mid: legacy leftovers only

/** Override default (first sorted) thumbnail per project slug. */
const PROJECT_THUMBNAILS: Record<string, string> = {
  "EXP.ATELIER": "L1100474.jpg",
  "EXP.CO-ONSEN": "L1040766.jpg",
  "JESSIM": "L1020430.jpg",
  "SLEEEP.MYOKO": "L1080743.jpg",
  "TAMARA": "L1052166.jpg",
  "TSUKASA": "L1061187.jpg",
};

function workAssetKey(projectSlug: string, fileName: string) {
  return `${projectSlug}/${fileName}`;
}

function projectFromManifest(name: string): WorkProject | null {
  const files = workAssetManifest[name];
  if (!files?.length) return null;

  const images = [...files].sort((a, b) =>
    a[0].localeCompare(b[0], undefined, { numeric: true }),
  );
  const preferred = PROJECT_THUMBNAILS[name];
  const thumbnail =
    preferred && images.some(([file]) => file === preferred)
      ? preferred
      : images[0]![0];

  const imageEntries: AssetImage[] = images.map(([imageName, width, height]) => ({
    id: workAssetKey(name, imageName),
    name: imageName,
    url: getAssetUrl(workAssetKey(name, imageName)),
    width,
    height,
  }));

  return {
    slug: name,
    title: name,
    category: getProjectCategory(name),
    thumbnailUrl: getAssetUrl(workAssetKey(name, thumbnail)),
    images: imageEntries,
  };
}

export async function getWorkProjects(): Promise<WorkProject[]> {
  return Object.keys(workAssetManifest)
    .filter((name) => !RESERVED_ASSET_DIRS.has(name))
    .map((name) => projectFromManifest(name))
    .filter((project): project is WorkProject => project !== null)
    .sort((a, b) => {
      const categoryDelta =
        WORK_CATEGORY_ORDER.indexOf(a.category) -
        WORK_CATEGORY_ORDER.indexOf(b.category);
      if (categoryDelta !== 0) return categoryDelta;
      return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
    });
}

export async function getWorkProject(slug: string): Promise<WorkProject | null> {
  const decoded = decodeURIComponent(slug);
  if (!decoded || decoded.includes("/") || decoded.includes("..")) return null;
  if (RESERVED_ASSET_DIRS.has(decoded)) return null;
  return projectFromManifest(decoded);
}
