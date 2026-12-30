/** Bumps when `/assets` 404s were cached as immutable, so browsers fetch the files again. */
const ASSET_URL_VERSION = "20260910";

export type AssetDerivativeTier = "grid" | "mid";
export type AssetDerivativeFormat = "jpeg" | "webp" | "avif";

function normalizedAssetKey(name: string) {
  return name
    .split("/")
    .filter(Boolean)
    .map((segment) => decodeURIComponent(segment))
    .join("/");
}

/** Strip `/assets/` or `/derived/{tier}/` + query from a public URL, or pass through a relative key. */
function assetKeyFromInput(nameOrUrl: string) {
  const raw = nameOrUrl.trim();
  const derivedMatch = raw.match(/\/derived\/(?:grid|mid)\//);
  if (derivedMatch?.index != null) {
    const after =
      raw.slice(derivedMatch.index + derivedMatch[0].length).split("?")[0] ?? "";
    return normalizedAssetKey(after);
  }
  const assetsIdx = raw.indexOf("/assets/");
  if (assetsIdx >= 0) {
    const after = raw.slice(assetsIdx + "/assets/".length).split("?")[0] ?? "";
    return normalizedAssetKey(after);
  }
  return normalizedAssetKey(raw.split("?")[0] ?? raw);
}

function encodedPublicPath(base: string, key: string) {
  const path = `${base}/${key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/")}`;
  return `${path}?v=${ASSET_URL_VERSION}`;
}

function stemKey(key: string) {
  return key.replace(/\.(jpe?g|png|webp|avif)$/i, "");
}

export function getAssetUrl(name: string) {
  return encodedPublicPath("/assets", normalizedAssetKey(name));
}

/**
 * Pre-baked derivatives from `scripts/generate-archive-grid.mjs`
 * (served from `/derived/{tier}/`, not under `/assets/` project folders):
 * - grid (~512px): archive cards, project rail thumbs
 * - mid (~1440px): project directory planes, case-study columns
 *
 * JPEG is the default URL. Prefer `getAssetDerivativeSources` for `<picture>`.
 */
export function getAssetDerivativeUrl(
  nameOrUrl: string,
  tier: AssetDerivativeTier,
  format: AssetDerivativeFormat = "jpeg",
) {
  const key = assetKeyFromInput(nameOrUrl);
  if (format === "jpeg") {
    // Preserve original .jpg/.jpeg extension from the source key.
    const jpegKey = /\.jpe?g$/i.test(key) ? key : `${stemKey(key)}.jpg`;
    return encodedPublicPath(`/derived/${tier}`, jpegKey);
  }
  return encodedPublicPath(`/derived/${tier}`, `${stemKey(key)}.${format}`);
}

/** JPEG + modern siblings for progressive enhancement when derivatives exist. */
export function getAssetDerivativeSources(
  nameOrUrl: string,
  tier: AssetDerivativeTier,
) {
  return {
    avif: getAssetDerivativeUrl(nameOrUrl, tier, "avif"),
    webp: getAssetDerivativeUrl(nameOrUrl, tier, "webp"),
    jpeg: getAssetDerivativeUrl(nameOrUrl, tier, "jpeg"),
  };
}

/**
 * Lightbox / case-study display URL: mid WebP (~1440), which is enough for
 * the ~1100px viewer. Masters stay on disk for SEO and as a load fallback.
 */
export function getLightboxDisplayUrl(nameOrUrl: string) {
  return getAssetDerivativeUrl(nameOrUrl, "mid", "webp");
}

/** Pre-baked ~512px archive tiles for the home grid. */
export function getArchiveGridUrl(name: string) {
  const base = name.split("/").pop() || name;
  return getAssetDerivativeUrl(base, "grid");
}

export function getArchiveGridSources(name: string) {
  const base = name.split("/").pop() || name;
  return getAssetDerivativeSources(base, "grid");
}
