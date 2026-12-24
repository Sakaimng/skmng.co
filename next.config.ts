import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

const useVercelImageOptimization =
  process.env.NEXT_PUBLIC_VERCEL_IMAGE_OPTIMIZATION === "1";

/** Non-breaking CSP: analytics, Speed Insights, INPRNT shop embed, self assets. */
const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com https://www.inprnt.com",
  "connect-src 'self' https://vitals.vercel-insights.com https://va.vercel-scripts.com https://www.inprnt.com",
  "frame-src 'self' https://www.inprnt.com",
  "worker-src 'self' blob:",
].join("; ");

const securityHeaders = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
];

const nextConfig: NextConfig = {
  // React Compiler (stable in Next 16). Auto-memoizes where safe; GSAP/imperative
  // trees still need careful cleanup. Disable with REACT_COMPILER=0 if needed.
  reactCompiler: process.env.REACT_COMPILER !== "0",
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
    "/sitemap.xml": [
      "./public/assets/**/*",
      "./public/derived/**/*",
      "./raw-assets/**/*",
      "./raw-graph/**/*",
    ],
    "/graph": ["./raw-graph/**/*", "./raw-assets/**/*", "./public/assets/**/*"],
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
    // Keep `ImageOptimizerFallback` as a safety net either way.
    unoptimized: !useVercelImageOptimization,
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2678400, // 31 days — source photos change infrequently
    localPatterns: [
      { pathname: "/assets/**" },
      { pathname: "/derived/**" },
      { pathname: "/graph/**" },
      { pathname: "/og/**" },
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
        destination: "/ja/project",
        permanent: true,
      },
      {
        source: "/ja/work/:path*",
        destination: "/ja/project/:path*",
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
      { source: "/:path*", headers: securityHeaders },
      { source: "/assets/:path*", headers: immutablePhotoCache },
      { source: "/derived/:path*", headers: immutablePhotoCache },
      { source: "/og/:path*", headers: immutablePhotoCache },
      // `:path+` requires at least one segment so `/graph` (the HTML page) is
      // not stamped with a year-long immutable cache meant for poster JPEGs.
      { source: "/graph/:path+", headers: immutablePhotoCache },
    ];
  },
};

export default nextConfig;
