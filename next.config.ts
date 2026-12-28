import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

const useVercelImageOptimization =
  process.env.NEXT_PUBLIC_VERCEL_IMAGE_OPTIMIZATION === "1";

const nextConfig: NextConfig = {
  // React Compiler (stable in Next 16). Auto-memoizes where safe; GSAP/imperative
  // trees still need careful cleanup. Disable with REACT_COMPILER=0 if needed.
  reactCompiler: process.env.REACT_COMPILER !== "0",
  poweredByHeader: false,
  turbopack: {
    root: projectRoot,
  },
  // Project pages read a generated manifest, not the JPEGs. Keep the photo
  // library out of those functions — Vercel rejects a function over 250 MB.
  outputFileTracingExcludes: {
    "/series": [
      "./public/assets/**/*",
      "./public/derived/**/*",
      "./raw-assets/**/*",
    ],
    "/series/[series]": [
      "./public/assets/**/*",
      "./public/derived/**/*",
      "./raw-assets/**/*",
    ],
    "/ja/series": [
      "./public/assets/**/*",
      "./public/derived/**/*",
      "./raw-assets/**/*",
    ],
    "/ja/series/[series]": [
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
    "/ja/graph": ["./raw-graph/**/*", "./raw-assets/**/*", "./public/assets/**/*"],
  },
  images: {
    // Default: bypass Vercel Image Optimization.
    //
    // Production returned HTTP 402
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
    // Opt in only after Image Optimization quota / billing is confirmed healthy:
    //   NEXT_PUBLIC_VERCEL_IMAGE_OPTIMIZATION=1
    // `applyImageOptimizerFallback` remains as a runtime safety net either way.
    unoptimized: !useVercelImageOptimization,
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
        destination: "/series",
        permanent: true,
      },
      {
        source: "/work/:path*",
        destination: "/series/:path*",
        permanent: true,
      },
      {
        source: "/project",
        destination: "/series",
        permanent: true,
      },
      {
        source: "/project/:path*",
        destination: "/series/:path*",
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
      {
        source: "/ja/work",
        destination: "/ja/series",
        permanent: true,
      },
      {
        source: "/ja/work/:path*",
        destination: "/ja/series/:path*",
        permanent: true,
      },
      {
        source: "/ja/project",
        destination: "/ja/series",
        permanent: true,
      },
      {
        source: "/ja/project/:path*",
        destination: "/ja/series/:path*",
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
    const isDev = process.env.NODE_ENV !== "production";
    const csp = [
      "default-src 'self'",
      // Boot scripts and JSON-LD are inline; Next also emits inline runtime chunks.
      `script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com${isDev ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://cdn.inprnt.com",
      "font-src 'self'",
      "media-src 'self'",
      "connect-src 'self' https://vitals.vercel-insights.com https://*.vercel-insights.com https://va.vercel-scripts.com",
      "frame-src https://www.inprnt.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      ...(isDev ? [] : ["upgrade-insecure-requests"]),
    ].join("; ");
    const securityHeaders = [
      { key: "Content-Security-Policy", value: csp },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=(), payment=()",
      },
      ...(isDev
        ? []
        : [
            {
              key: "Strict-Transport-Security",
              value: "max-age=63072000; includeSubDomains; preload",
            },
          ]),
    ];
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/assets/:path*", headers: immutablePhotoCache },
      { source: "/derived/:path*", headers: immutablePhotoCache },
      // `:path+` keeps the `/graph` HTML document off the immutable asset cache.
      { source: "/graph/:path+", headers: immutablePhotoCache },
      { source: "/audio/:path*", headers: immutablePhotoCache },
      { source: "/book/:path*", headers: immutablePhotoCache },
    ];
  },
};

export default nextConfig;
