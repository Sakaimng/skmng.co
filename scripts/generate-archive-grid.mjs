#!/usr/bin/env node
/**
 * Build lightweight JPEG derivatives under public/derived/{grid,mid}/.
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
  { name: "grid", maxEdge: 512, quality: 62 },
  { name: "mid", maxEdge: 1440, quality: 68 },
];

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

async function writeDerivative(srcPath, outPath, maxEdge, quality) {
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  try {
    const [srcStat, outStat] = await Promise.all([
      fs.stat(srcPath),
      fs.stat(outPath).catch(() => null),
    ]);
    if (outStat && outStat.mtimeMs >= srcStat.mtimeMs) return "skip";
  } catch {
    // fall through
  }

  const buf = await sharp(srcPath, { failOn: "none" })
    .rotate()
    .resize({
      width: maxEdge,
      height: maxEdge,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality, mozjpeg: true, progressive: true })
    .toBuffer();

  await fs.writeFile(outPath, buf);
  return buf.length;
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
    TIERS.map((t) => [t.name, { written: 0, skipped: 0, bytes: 0 }]),
  );

  for await (const { full, rel } of walkJpgs(PUBLIC_ASSETS)) {
    for (const tier of TIERS) {
      const outPath = path.join(PUBLIC_DERIVED, tier.name, rel);
      const result = await writeDerivative(
        full,
        outPath,
        tier.maxEdge,
        tier.quality,
      );
      const bucket = counts[tier.name];
      if (result === "skip") {
        bucket.skipped += 1;
      } else {
        bucket.written += 1;
        bucket.bytes += result;
        console.log(
          `${tier.name} ${rel}: ${(result / 1024).toFixed(0)}KB`,
        );
      }
    }
  }

  for (const tier of TIERS) {
    const { written, skipped, bytes } = counts[tier.name];
    console.log(
      `\n${tier.name}: ${written} written (${(bytes / 1024 / 1024).toFixed(1)}MB), ${skipped} up-to-date → public/derived/${tier.name}/`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
