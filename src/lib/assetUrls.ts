/** Bumps when `/assets` 404s were cached as immutable, so browsers fetch the files again. */
const ASSET_URL_VERSION = "20260910";

function normalizedAssetKey(name: string) {
  return name
    .split("/")
    .filter(Boolean)
    .map((segment) => decodeURIComponent(segment))
    .join("/");
}

/** Strip `/assets/` + query from a public URL, or pass through a relative key. */
function assetKeyFromInput(nameOrUrl: string) {
  const raw = nameOrUrl.trim();
  const assetsIdx = raw.indexOf("/assets/");
  if (assetsIdx >= 0) {
    const after = raw.slice(assetsIdx + "/assets/".length).split("?")[0] ?? "";
    return normalizedAssetKey(after);
  }
  return normalizedAssetKey(raw.split("?")[0] ?? raw);
}

export function getAssetUrl(name: string) {
  const key = normalizedAssetKey(name);
  const path = `/assets/${key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/")}`;
  return `${path}?v=${ASSET_URL_VERSION}`;
}

export type AssetDerivativeTier = "grid" | "mid";

/**
 * Pre-baked derivatives from `scripts/generate-archive-grid.mjs`:
 * - grid (~512px): archive cards, project rail thumbs
 * - mid (~1440px): project directory planes, case-study columns
 */
export function getAssetDerivativeUrl(
  nameOrUrl: string,
  tier: AssetDerivativeTier,
) {
  return getAssetUrl(`${tier}/${assetKeyFromInput(nameOrUrl)}`);
}

/** Pre-baked ~512px archive tiles for the home grid. */
export function getArchiveGridUrl(name: string) {
  const base = name.split("/").pop() || name;
  return getAssetDerivativeUrl(base, "grid");
}
