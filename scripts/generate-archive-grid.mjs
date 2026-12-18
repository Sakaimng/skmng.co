#!/usr/bin/env node
/**
 * Build lightweight derivatives under public/derived/{grid,mid}/.
 *
 * Kept outside public/assets/ so work-project discovery never treats these
 * caches as client projects.
 *
 * With `images.unoptimized: true` (Vercel Image Optimization 402 bypass),
 * next/image quality/sizes cannot shrink bytes. These pre-baked tiers keep
 * homepage cards, project directory planes, rail thumbs, and case frames from
 * decoding full ~2k masters.
 *
 *   grid — max edge 512  (archive cards, rail thumbs)
 *   mid  — max edge 1440 (project planes, case-study columns)
 *
 * Formats: JPEG (always) + WebP + AVIF siblings (same basename, .webp / .avif).
 * Set SKIP_MODERN_FORMATS=1 to JPEG-only. FORCE_DERIVATIVES=1 rewrites all.
 *
 * Walks root archive JPGs and project subdirs under public/assets/.
 * Idempotent: skips outputs newer than their source.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_ASSETS = path.join(ROOT, "public", "assets");
const PUBLIC_DERIVED = path.join(ROOT, "public", "derived");

/** Leftover / non-project dirs under public/assets that must not be walked. */
const SKIP_ASSET_DIRS = new Set(["portrait", "grid", "mid", "derived"]);

const TIERS = [
  { name: "grid", maxEdge: 512, quality: 62, webpQuality: 68, avifQuality: 45 },
  { name: "mid", maxEdge: 1440, quality: 68, webpQuality: 72, avifQuality: 48 },
];

const WRITE_MODERN = process.env.SKIP_MODERN_FORMATS !== "1";
const FORCE = process.env.FORCE_DERIVATIVES === "1";

function isJpg(name) {
  const ext = path.extname(name).toLowerCase();
  return ext === ".jpg" || ext === ".jpeg";
}

async function* walkJpgs(dir, relBase = "") {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!relBase && SKIP_ASSET_DIRS.has(entry.name)) continue;
      yield* walkJpgs(full, rel);
      continue;
    }
    if (entry.isFile() && isJpg(entry.name)) yield { full, rel };
  }
}

async function needsWrite(srcPath, outPath) {
  if (FORCE) return true;
  try {
    const [srcStat, outStat] = await Promise.all([
      fs.stat(srcPath),
      fs.stat(outPath).catch(() => null),
    ]);
    if (outStat && outStat.mtimeMs >= srcStat.mtimeMs) return false;
  } catch {
    // fall through
  }
  return true;
}

function stemRel(rel) {
  const ext = path.extname(rel);
  return ext ? rel.slice(0, -ext.length) : rel;
}

async function encodeTier(pipeline, tier, format) {
  if (format === "jpeg") {
    return pipeline
      .jpeg({ quality: tier.quality, mozjpeg: true, progressive: true })
      .toBuffer();
  }
  if (format === "webp") {
    return pipeline.webp({ quality: tier.webpQuality, effort: 4 }).toBuffer();
  }
  return pipeline
    .avif({ quality: tier.avifQuality, effort: 4 })
    .toBuffer();
}

async function writeDerivative(srcPath, rel, tier) {
  const baseDir = path.join(PUBLIC_DERIVED, tier.name);
  const stem = stemRel(rel);
  const formats = WRITE_MODERN
    ? [
        { format: "jpeg", outPath: path.join(baseDir, rel) },
        { format: "webp", outPath: path.join(baseDir, `${stem}.webp`) },
        { format: "avif", outPath: path.join(baseDir, `${stem}.avif`) },
      ]
    : [{ format: "jpeg", outPath: path.join(baseDir, rel) }];

  const results = [];
  for (const { format, outPath } of formats) {
    if (!(await needsWrite(srcPath, outPath))) {
      results.push({ format, status: "skip", bytes: 0 });
      continue;
    }
    await fs.mkdir(path.dirname(outPath), { recursive: true });
    const pipeline = sharp(srcPath, { failOn: "none" })
      .rotate()
      .resize({
        width: tier.maxEdge,
        height: tier.maxEdge,
        fit: "inside",
        withoutEnlargement: true,
      });
    const buf = await encodeTier(pipeline, tier, format);
    await fs.writeFile(outPath, buf);
    results.push({ format, status: "write", bytes: buf.length });
  }
  return results;
}

async function main() {
  if (process.env.SKIP_PREDEV === "1") {
    console.log("SKIP_PREDEV=1 — skipping asset derivative generation.");
    return;
  }

  try {
    await fs.access(PUBLIC_ASSETS);
  } catch {
    console.log("No public/assets — skipping asset derivative generation.");
    return;
  }

  const counts = Object.fromEntries(
    TIERS.map((t) => [
      t.name,
      {
        jpeg: { written: 0, skipped: 0, bytes: 0 },
        webp: { written: 0, skipped: 0, bytes: 0 },
        avif: { written: 0, skipped: 0, bytes: 0 },
      },
    ]),
  );

  for await (const { full, rel } of walkJpgs(PUBLIC_ASSETS)) {
    for (const tier of TIERS) {
      const results = await writeDerivative(full, rel, tier);
      for (const r of results) {
        const bucket = counts[tier.name][r.format];
        if (r.status === "skip") {
          bucket.skipped += 1;
        } else {
          bucket.written += 1;
          bucket.bytes += r.bytes;
          console.log(
            `${tier.name}/${r.format} ${rel}: ${(r.bytes / 1024).toFixed(0)}KB`,
          );
        }
      }
    }
  }

  for (const tier of TIERS) {
    const c = counts[tier.name];
    const parts = Object.entries(c).map(
      ([fmt, { written, skipped, bytes }]) =>
        `${fmt} ${written}w/${skipped}skip (${(bytes / 1024 / 1024).toFixed(1)}MB)`,
    );
    console.log(`\n${tier.name}: ${parts.join(" · ")} → public/derived/${tier.name}/`);
  }
  if (!WRITE_MODERN) {
    console.log("(SKIP_MODERN_FORMATS=1 — JPEG only)");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
