#!/usr/bin/env node
/**
 * Build lightweight archive grid derivatives under public/assets/grid/.
 *
 * Homepage cards paint at ~238 CSS px (idle). With unoptimized next/image
 * (Vercel Image Optimization 402 bypass), every card would otherwise decode
 * full ~2k source JPEGs. These ~512px-wide variants keep the grid sharp at
 * 2x DPR while cutting decode / GPU upload cost dramatically.
 *
 * Idempotent: skips outputs that are newer than their source.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_ASSETS = path.join(ROOT, "public", "assets");
const GRID_DIR = path.join(PUBLIC_ASSETS, "grid");
const MAX_EDGE = 512;
const QUALITY = 62;

function isJpg(name) {
  const ext = path.extname(name).toLowerCase();
  return ext === ".jpg" || ext === ".jpeg";
}

async function main() {
  if (process.env.SKIP_PREDEV === "1") {
    console.log("SKIP_PREDEV=1 — skipping archive grid generation.");
    return;
  }

  let entries;
  try {
    entries = await fs.readdir(PUBLIC_ASSETS, { withFileTypes: true });
  } catch {
    console.log("No public/assets — skipping archive grid generation.");
    return;
  }

  await fs.mkdir(GRID_DIR, { recursive: true });

  let written = 0;
  let skipped = 0;

  for (const entry of entries) {
    if (!entry.isFile() || !isJpg(entry.name)) continue;

    const srcPath = path.join(PUBLIC_ASSETS, entry.name);
    const outPath = path.join(GRID_DIR, entry.name);

    try {
      const [srcStat, outStat] = await Promise.all([
        fs.stat(srcPath),
        fs.stat(outPath).catch(() => null),
      ]);
      if (outStat && outStat.mtimeMs >= srcStat.mtimeMs) {
        skipped += 1;
        continue;
      }
    } catch {
      // fall through and write
    }

    const buf = await sharp(srcPath, { failOn: "none" })
      .rotate()
      .resize({
        width: MAX_EDGE,
        height: MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: QUALITY, mozjpeg: true, progressive: true })
      .toBuffer();

    await fs.writeFile(outPath, buf);
    written += 1;
    console.log(
      `grid ${entry.name}: ${(buf.length / 1024).toFixed(0)}KB`,
    );
  }

  console.log(
    `\nArchive grid: ${written} written, ${skipped} up-to-date → ${GRID_DIR}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
