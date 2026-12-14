import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  turbopack: {
    root: projectRoot,
  },
  // Project pages read a generated manifest, not the JPEGs. Keep the photo
  // library out of those functions — Vercel rejects a function over 250 MB.
  outputFileTracingExcludes: {
    "/project": [
      "./public/assets/**/*",
      "./public/derived/**/*",
      "./raw-assets/**/*",
    ],
    "/project/[project]": [
      "./public/assets/**/*",
      "./public/derived/**/*",
      "./raw-assets/**/*",
    ],
    "/ja/project": [
      "./public/assets/**/*",
      "./public/derived/**/*",
      "./raw-assets/**/*",
    ],
    "/ja/project/[project]": [
      "./public/assets/**/*",
      "./public/derived/**/*",
      "./raw-assets/**/*",
    ],
    "/sitemap.xml": [
      "./public/assets/**/*",
      "./public/derived/**/*",
      "./raw-assets/**/*",
      "./raw-graph/**/*",
    ],
    "/graph": ["./raw-graph/**/*", "./raw-assets/**/*", "./public/assets/**/*"],
    "/ja/graph": [
      "./raw-graph/**/*",
      "./raw-assets/**/*",
      "./public/assets/**/*",
    ],
  },
  images: {
    // Bypass Vercel Image Optimization.
    //
    // Production was returning HTTP 402
    // `OPTIMIZED_IMAGE_REQUEST_PAYMENT_REQUIRED` for uncached `/_next/image`
    // transformations once the team's monthly allowance was exhausted. Cached
    // variants still worked, so pages looked half-broken — especially on iPhone
    // Safari, where a failed `<img>` paints as a "?" glyph.
    //
    // Source JPEGs under `/public/assets` are already web-sized (median ~444 KB,
    // max ~1.7 MB) and return 200 when requested directly. Serving them via
    // next/image with `unoptimized` preserves layout (`fill` / `sizes` / CSS
    // object-fit) without billing a transformation per viewport.
    //
    // Re-enable optimization only after Image Optimization quota / billing is
    // confirmed healthy; keep `ImageOptimizerFallback` as a safety net.
    unoptimized: true,
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2678400, // 31 days — source photos change infrequently
    localPatterns: [
      { pathname: "/assets/**" },
      { pathname: "/derived/**" },
      { pathname: "/graph/**" },
    ],
    // Exactly the tiers in `src/lib/imageQuality.ts` (grid/thumbs 60, lightbox/covers 70).
    qualities: [60, 70],
    // Full-bleed / column images (`sizes` with vw): ~1.4x apart so the browser's
    // pick overshoots by <= ~40% while a source only has a handful of variants.
    deviceSizes: [750, 1080, 1440, 1920],
    // Rail thumbs paint at ~0.6× a 7.7vw column (~60px at 1280). 128 covers that
    // at 1x; 256/512 cover archive cards and thumbs at 2x. Larger cards at 3x
    // resolve to 750 from the list above.
    imageSizes: [128, 256, 512],
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.skmng.co" }],
        destination: "https://skmng.co/:path*",
        permanent: true,
      },
      {
        source: "/archive",
        destination: "/",
        permanent: true,
      },
      {
        source: "/archive/:path*",
        destination: "/",
        permanent: true,
      },
      {
        source: "/work",
        destination: "/project",
        permanent: true,
      },
      {
        source: "/work/:path*",
        destination: "/project/:path*",
        permanent: true,
      },
      {
        source: "/ja/work",
        destination: "/ja/project",
        permanent: true,
      },
      {
        source: "/ja/work/:path*",
        destination: "/ja/project/:path*",
        permanent: true,
      },
      {
        source: "/ja/archive",
        destination: "/ja",
        permanent: true,
      },
      {
        source: "/ja/archive/:path*",
        destination: "/ja",
        permanent: true,
      },
    ];
  },
  async headers() {
    const immutablePhotoCache = [
      {
        // Source / derived filenames are content-stable (cache-busted via ?v= when needed).
        // Long immutable cache avoids re-downloading multi‑MB JPEGs on every visit.
        key: "Cache-Control",
        value: "public, max-age=31536000, immutable",
      },
    ];
    return [
      { source: "/assets/:path*", headers: immutablePhotoCache },
      { source: "/derived/:path*", headers: immutablePhotoCache },
      { source: "/graph/:path*", headers: immutablePhotoCache },
    ];
  },
};

export default nextConfig;
