import type { AssetImage } from "@/lib/assets";
import {
  getRouteLocaleFromPathname,
  localizePath,
  type RouteLocale,
} from "@/lib/i18n/routing";

export type { AssetImage as WorkImage };

export type WorkCategoryId = "PORTRAIT" | "INTERIOR" | "LOCATION";

export const WORK_CATEGORY_ORDER: WorkCategoryId[] = [
  "PORTRAIT",
  "INTERIOR",
  "LOCATION",
];

export const WORK_CATEGORY_LABELS: Record<WorkCategoryId, string> = {
  PORTRAIT: "PORTRAIT",
  INTERIOR: "INTERIOR",
  LOCATION: "LOCATION",
};

export type WorkProject = {
  slug: string;
  title: string;
  category: WorkCategoryId;
  thumbnailUrl: string;
  images: AssetImage[];
};

export type WorkCategoryGroup = {
  id: WorkCategoryId;
  label: string;
  projects: WorkProject[];
};

const PORTRAIT_PROJECT_SLUGS = new Set([
  "JESSIM",
  "TALLA",
  "TAMARA",
  "TSUKASA",
]);

const LOCATION_PROJECT_SLUGS = new Set(["SHIZUOKA", "NIIGATA"]);

/** Portrait category order (directory list). */
const PORTRAIT_PROJECT_ORDER = ["JESSIM", "TALLA", "TAMARA", "TSUKASA"];

/** Location category order (directory list). */
const LOCATION_PROJECT_ORDER = ["SHIZUOKA", "NIIGATA"];

export function getProjectCategory(slug: string): WorkCategoryId {
  if (PORTRAIT_PROJECT_SLUGS.has(slug)) return "PORTRAIT";
  if (LOCATION_PROJECT_SLUGS.has(slug)) return "LOCATION";
  return "INTERIOR";
}

function sortProjectsInCategory(
  category: WorkCategoryId,
  projects: WorkProject[],
): WorkProject[] {
  if (category === "PORTRAIT" || category === "LOCATION") {
    const source =
      category === "PORTRAIT" ? PORTRAIT_PROJECT_ORDER : LOCATION_PROJECT_ORDER;
    const order = new Map(source.map((slug, index) => [slug, index]));
    return [...projects].sort((a, b) => {
      const aIndex = order.get(a.slug);
      const bIndex = order.get(b.slug);
      if (aIndex != null && bIndex != null) return aIndex - bIndex;
      if (aIndex != null) return -1;
      if (bIndex != null) return 1;
      return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
    });
  }

  return [...projects].sort((a, b) =>
    a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
  );
}

export function groupProjectsByCategory(projects: WorkProject[]): WorkCategoryGroup[] {
  const buckets = new Map<WorkCategoryId, WorkProject[]>(
    WORK_CATEGORY_ORDER.map((id) => [id, []]),
  );

  for (const project of projects) {
    buckets.get(project.category)?.push(project);
  }

  return WORK_CATEGORY_ORDER.map((id) => ({
    id,
    label: WORK_CATEGORY_LABELS[id],
    projects: sortProjectsInCategory(id, buckets.get(id) ?? []),
  })).filter((group) => group.projects.length > 0);
}

export function getOrderedProjects(projects: WorkProject[]): WorkProject[] {
  return groupProjectsByCategory(projects).flatMap((group) => group.projects);
}

export function workProjectPath(
  slug: string,
  locale: RouteLocale = "en",
): string {
  return localizePath(`/project/${encodeURIComponent(slug)}`, locale);
}

/** Update the project URL without a Next.js navigation (keeps scroll + layout stable). */
export function replaceWorkProjectUrl(slug: string) {
  if (typeof window === "undefined") return;
  const locale = getRouteLocaleFromPathname(window.location.pathname);
  const path = workProjectPath(slug, locale);
  window.history.replaceState(window.history.state, "", path);
}

export const WORK_GALLERY_GAP_PX = 3;
