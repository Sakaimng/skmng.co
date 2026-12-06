/** Bumps when `/assets` 404s were cached as immutable, so browsers fetch the files again. */
const ASSET_URL_VERSION = "20260910";

function normalizedAssetKey(name: string) {
  return name
    .split("/")
    .filter(Boolean)
    .map((segment) => decodeURIComponent(segment))
    .join("/");
}

export function getAssetUrl(name: string) {
  const key = normalizedAssetKey(name);
  const path = `/assets/${key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/")}`;
  return `${path}?v=${ASSET_URL_VERSION}`;
}

/** Pre-baked ~512px archive tiles for the home grid (`scripts/generate-archive-grid.mjs`). */
export function getArchiveGridUrl(name: string) {
  const base = name.split("/").pop() || name;
  return getAssetUrl(`grid/${base}`);
}
