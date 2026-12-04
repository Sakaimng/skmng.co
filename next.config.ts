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
    "/project": ["./public/assets/**/*", "./raw-assets/**/*"],
    "/project/[project]": ["./public/assets/**/*", "./raw-assets/**/*"],
    "/sitemap.xml": ["./public/assets/**/*", "./raw-assets/**/*"],
  },
  images: {
    // Assets are committed with the deployment, so responsive variants can be
    // generated safely instead of sending full-resolution JPEGs to every viewport.
    // Every distinct (source, width, quality, format) is one Vercel transformation
    // + cache write, so the allowlists below are kept as small as the layouts allow.
    //
    // AVIF stays on: through Next's encoder (sharp quality = q - 20, effort 3) it is
    // ~30-40% smaller than WebP at matching PSNR on these photographs, and browsers
    // without AVIF only add a WebP variant for the images they actually view.
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2678400, // 31 days — source photos change infrequently
    localPatterns: [{ pathname: "/assets/**" }],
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
    ];
  },
  async headers() {
    return [
      {
        source: "/assets/:path*",
        headers: [
          {
            // Source filenames are content-stable (cache-busted via ?v= when needed).
            // Long immutable cache avoids re-downloading multi‑MB JPEGs on every visit.
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
