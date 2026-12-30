#!/usr/bin/env node
/**
 * Optimise poster sheets for `/graph` without visible quality loss on screen.
 *
 * Workflow for new artwork:
 *   1. Drop the master JPG/PNG/WebP into `raw-graph/` (or `public/graph/`)
 *   2. Optional hover twin: drop `Name copy.jpg` into `raw-graph/` (or public/graph/)
 *      — it overlays the base poster and crossfades on hover (not a separate slide)
 *   3. Picked up by `predev` / `build` / `npm run assets:graph` / dev watcher
 *
 * What this does:
 *   - Backs up each master once to `raw-graph/<filename>` (never overwrites backup)
 *   - Rewrites `public/graph/<filename>` as a web master:
 *       max edge 2560px · mozjpeg q90 · 4:4:4 · progressive
 *   - Writes gallery display sheets to `public/graph/display/*.webp` (max edge 1600)
 *   - Writes index thumbs to `public/graph/thumbs/*.webp`
 *   - Writes `src/data/graphPosterManifest.ts` (filenames, sizes, hoverFile, cache version)
 *
 * Watch: `node scripts/generate-graph-assets.mjs --watch`
 */
import { watch, promises as fs } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_GRAPH = path.join(ROOT, "public", "graph");
const PUBLIC_GRAPH_THUMBS = path.join(PUBLIC_GRAPH, "thumbs");
const PUBLIC_GRAPH_DISPLAY = path.join(PUBLIC_GRAPH, "display");
const RAW_GRAPH = path.join(ROOT, "raw-graph");
const THUMB_WIDTH = 120;
/** Gallery sheets paint ~32–72vw; 1600px WebP is enough for retina without the 2560 master. */
const DISPLAY_MAX_EDGE = 1600;
const DISPLAY_WEBP_QUALITY = 80;
const OUT_MANIFEST = path.join(ROOT, "src", "data", "graphPosterManifest.ts");

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
/** `Poster Name copy.jpg` → hover twin for `Poster Name.jpg`. */
const HOVER_COPY_RE = /^(.+) copy(\.[^.]+)$/i;
const MAX_EDGE = 2560;
const QUALITY = 90;
const MAX_BYTES = 1400 * 1024;
const WATCH_DEBOUNCE_MS = 500;
const FORCE = process.argv.includes("--force");

function isImage(name) {
  return IMAGE_EXT.test(name) && !name.startsWith(".");
}

function isHoverCopy(name) {
  return HOVER_COPY_RE.test(name);
}

/** `Name copy.png` → web out `Name copy.jpg` + base key `Name.jpg`. */
function hoverPair(copyName) {
  const match = copyName.match(HOVER_COPY_RE);
  if (!match) return null;
  const stem = match[1];
  return {
    outFile: `${stem} copy.jpg`,
    baseFile: `${stem}.jpg`,
  };
}

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function backupMaster(srcPath, rawPath) {
  try {
    await fs.access(rawPath);
    return false;
  } catch {
    await ensureDir(path.dirname(rawPath));
    await fs.copyFile(srcPath, rawPath);
    return true;
  }
}

async function resolveSource(publicPath, rawPath) {
  try {
    await fs.access(rawPath);
    return rawPath;
  } catch {
    return publicPath;
  }
}

async function needsEncode(publicPath, sourcePath, justBackedUp) {
  if (FORCE) return true;

  let pubStat;
  try {
    pubStat = await fs.stat(publicPath);
  } catch {
    return true;
  }

  const meta = await sharp(publicPath, { failOn: "none" }).metadata();
  const edge = Math.max(meta.width || 0, meta.height || 0);
  const underResolved =
    sourcePath !== publicPath &&
    edge < MAX_EDGE &&
    (await sharp(sourcePath, { failOn: "none" })
      .metadata()
      .then((m) => {
        const srcEdge = Math.max(m.width || 0, m.height || 0);
        return srcEdge > edge + 32;
      })
      .catch(() => false));
  // Re-encode when the sheet is still a camera master. A web JPEG that already
  // fits MAX_EDGE must not loop forever just because it remains over MAX_BYTES.
  const oversized = edge > MAX_EDGE || underResolved;
  if (oversized) return true;
  // A previously encoded web master can remain over MAX_BYTES; re-encode only
  // when the raw master is newer than the public sheet.
  if (pubStat.size > MAX_BYTES && sourcePath !== publicPath) {
    try {
      const srcStat = await fs.stat(sourcePath);
      if (srcStat.mtimeMs > pubStat.mtimeMs + 1000) return true;
    } catch {
      return true;
    }
  }

  if (justBackedUp || sourcePath === publicPath) return false;
  try {
    const srcStat = await fs.stat(sourcePath);
    return srcStat.mtimeMs > pubStat.mtimeMs + 1000;
  } catch {
    return false;
  }
}

async function encodeWebMaster(sourcePath, outPath) {
  const base = sharp(sourcePath, { failOn: "none" }).rotate().resize({
    width: MAX_EDGE,
    height: MAX_EDGE,
    fit: "inside",
    withoutEnlargement: true,
  });

  // Prefer q90; step down only when the web master blows the size budget.
  let quality = QUALITY;
  let buf = await base
    .clone()
    .jpeg({
      quality,
      mozjpeg: true,
      progressive: true,
      chromaSubsampling: "4:4:4",
    })
    .toBuffer();

  while (buf.length > MAX_BYTES && quality > 80) {
    quality -= 2;
    buf = await base
      .clone()
      .jpeg({
        quality,
        mozjpeg: true,
        progressive: true,
        chromaSubsampling: "4:4:4",
      })
      .toBuffer();
  }

  await fs.writeFile(outPath, buf);
  const meta = await sharp(buf).metadata();
  return {
    bytes: buf.length,
    width: meta.width || 0,
    height: meta.height || 0,
    quality,
  };
}

async function writeThumb(file) {
  const src = path.join(PUBLIC_GRAPH, file);
  const stem = file.replace(/\.[^.]+$/, "");
  const outPath = path.join(PUBLIC_GRAPH_THUMBS, `${stem}.webp`);
  await ensureDir(PUBLIC_GRAPH_THUMBS);
  const srcStat = await fs.stat(src);
  const outStat = await fs.stat(outPath).catch(() => null);
  if (!FORCE && outStat && outStat.mtimeMs >= srcStat.mtimeMs) return false;
  await sharp(src, { failOn: "none" })
    .rotate()
    .resize({
      width: THUMB_WIDTH,
      withoutEnlargement: true,
    })
    .webp({ quality: 72 })
    .toFile(outPath);
  return true;
}

async function writeDisplay(file) {
  const src = path.join(PUBLIC_GRAPH, file);
  const stem = file.replace(/\.[^.]+$/, "");
  const outPath = path.join(PUBLIC_GRAPH_DISPLAY, `${stem}.webp`);
  await ensureDir(PUBLIC_GRAPH_DISPLAY);
  const srcStat = await fs.stat(src);
  const outStat = await fs.stat(outPath).catch(() => null);
  if (!FORCE && outStat && outStat.mtimeMs >= srcStat.mtimeMs) return false;
  await sharp(src, { failOn: "none" })
    .rotate()
    .resize({
      width: DISPLAY_MAX_EDGE,
      height: DISPLAY_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: DISPLAY_WEBP_QUALITY })
    .toFile(outPath);
  return true;
}

function cacheVersionFor(rows) {
  const hash = createHash("sha1");
  for (const row of rows) {
    hash.update(
      `${row.file}:${row.width}x${row.height}:${row.hoverFile ?? ""};`,
    );
  }
  return hash.digest("hex").slice(0, 10);
}

async function writeEmptyManifest() {
  await fs.writeFile(
    OUT_MANIFEST,
    `// AUTO-GENERATED by scripts/generate-graph-assets.mjs — do not edit.
export const GRAPH_POSTER_URL_VERSION = "0";
export const graphPosterManifest = [] as const;
`,
  );
}

async function listImages(dir) {
  try {
    return (await fs.readdir(dir)).filter(isImage);
  } catch {
    return [];
  }
}

/**
 * Encode one image (base or hover copy) into public/graph as .jpg.
 * Returns out filename + whether it wrote.
 */
async function processImage(file, preferredSourceDir) {
  const pair = isHoverCopy(file) ? hoverPair(file) : null;
  const ext = path.extname(file).toLowerCase();
  const outFile = pair
    ? pair.outFile
    : ext === ".png" || ext === ".webp"
      ? `${path.basename(file, ext)}.jpg`
      : file;

  const rawPath = path.join(RAW_GRAPH, file);
  const publicInPath = path.join(PUBLIC_GRAPH, file);
  const outPath = path.join(PUBLIC_GRAPH, outFile);

  // Hover copies may exist only in raw-graph.
  let sourcePath = null;
  let justBackedUp = false;
  try {
    await fs.access(rawPath);
    sourcePath = rawPath;
  } catch {
    try {
      await fs.access(publicInPath);
      justBackedUp = await backupMaster(publicInPath, rawPath);
      sourcePath = await resolveSource(publicInPath, rawPath);
    } catch {
      return null;
    }
  }

  // If preferred source dir is raw and raw exists, always encode from raw.
  if (preferredSourceDir === "raw") {
    try {
      await fs.access(rawPath);
      sourcePath = rawPath;
    } catch {
      /* keep */
    }
  }

  const before =
    (await fs.stat(outPath).catch(() => null))?.size ||
    (await fs.stat(publicInPath).catch(() => null))?.size ||
    0;

  if (!(await needsEncode(outPath, sourcePath, justBackedUp))) {
    if (outFile !== file) {
      await fs.unlink(publicInPath).catch(() => {});
    }
    return { outFile, written: false, backedUp: justBackedUp, saved: 0, before: 0 };
  }

  const result = await encodeWebMaster(sourcePath, outPath);
  if (outFile !== file) {
    await fs.unlink(publicInPath).catch(() => {});
  }
  console.log(
    `graph ${outFile}: ${(before / 1024).toFixed(0)}KB → ${(result.bytes / 1024).toFixed(0)}KB (${result.width}×${result.height})`,
  );
  return {
    outFile,
    written: true,
    backedUp: justBackedUp,
    saved: Math.max(0, before - result.bytes),
    width: result.width,
    height: result.height,
  };
}

async function runOnce() {
  try {
    await fs.access(PUBLIC_GRAPH);
  } catch {
    console.log("No public/graph — skipping graph poster optimisation.");
    await writeEmptyManifest();
    return { written: 0, skipped: 0, backedUp: 0, count: 0 };
  }

  await ensureDir(RAW_GRAPH);
  await ensureDir(path.dirname(OUT_MANIFEST));

  const publicFiles = await listImages(PUBLIC_GRAPH);
  const rawFiles = await listImages(RAW_GRAPH);

  // Base posters from public and/or raw (raw-only masters are encoded into public).
  // Hover copies may live only in raw-graph.
  const baseNames = [
    ...new Set(
      [...publicFiles, ...rawFiles].filter((f) => !isHoverCopy(f)),
    ),
  ];
  const copyNames = [
    ...new Set(
      [...publicFiles, ...rawFiles].filter((f) => isHoverCopy(f)),
    ),
  ];

  let written = 0;
  let skipped = 0;
  let backedUp = 0;
  let saved = 0;

  /** @type {Map<string, string>} baseFile → hoverOutFile */
  const hoverByBase = new Map();

  for (const file of copyNames.sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }),
  )) {
    const pair = hoverPair(file);
    if (!pair) continue;
    const result = await processImage(file, "raw");
    if (!result) {
      console.warn(`graph hover: missing source for ${file}`);
      continue;
    }
    if (result.written) written += 1;
    else skipped += 1;
    if (result.backedUp) backedUp += 1;
    saved += result.saved;
    hoverByBase.set(pair.baseFile, result.outFile);
  }

  /** @type {{ file: string, width: number, height: number, hoverFile?: string }[]} */
  const manifest = [];

  for (const file of baseNames.sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }),
  )) {
    const publicPath = path.join(PUBLIC_GRAPH, file);
    const rawPath = path.join(RAW_GRAPH, file);
    const ext = path.extname(file).toLowerCase();
    const outFile =
      ext === ".png" || ext === ".webp"
        ? `${path.basename(file, ext)}.jpg`
        : file;
    const outPath = path.join(PUBLIC_GRAPH, outFile);

    let didBackup = false;
    try {
      await fs.access(publicPath);
      didBackup = await backupMaster(publicPath, rawPath);
      if (didBackup) backedUp += 1;
    } catch {
      // Raw-only master — encode into public/graph from raw-graph.
    }

    const sourcePath = await resolveSource(publicPath, rawPath);
    const before = (await fs.stat(publicPath).catch(() => null))?.size || 0;

    const checkPath = outFile === file ? publicPath : outPath;
    let width = 0;
    let height = 0;

    if (!(await needsEncode(checkPath, sourcePath, didBackup))) {
      const meta = await sharp(outPath, { failOn: "none" }).metadata();
      width = meta.width || 0;
      height = meta.height || 0;
      skipped += 1;
      if (outFile !== file) {
        await fs.unlink(publicPath).catch(() => {});
      }
    } else {
      const result = await encodeWebMaster(sourcePath, outPath);
      if (outFile !== file) {
        await fs.unlink(publicPath).catch(() => {});
      }
      width = result.width;
      height = result.height;
      written += 1;
      saved += Math.max(0, before - result.bytes);
      console.log(
        `graph ${outFile}: ${(before / 1024).toFixed(0)}KB → ${(result.bytes / 1024).toFixed(0)}KB (${result.width}×${result.height})`,
      );
    }

    if (!width || !height) continue;

    const hoverFile = hoverByBase.get(outFile);
    manifest.push(
      hoverFile
        ? { file: outFile, width, height, hoverFile }
        : { file: outFile, width, height },
    );
  }

  const seen = new Set();
  const unique = [];
  for (const row of manifest) {
    if (seen.has(row.file)) continue;
    seen.add(row.file);
    unique.push(row);
  }
  unique.sort((a, b) =>
    a.file.localeCompare(b.file, undefined, {
      numeric: true,
      sensitivity: "base",
    }),
  );

  await ensureDir(PUBLIC_GRAPH_THUMBS);
  await ensureDir(PUBLIC_GRAPH_DISPLAY);
  const displayKeep = new Set();
  for (const row of unique) {
    await writeThumb(row.file);
    await writeDisplay(row.file);
    displayKeep.add(`${row.file.replace(/\.[^.]+$/, "")}.webp`);
    if (row.hoverFile) {
      await writeDisplay(row.hoverFile);
      displayKeep.add(`${row.hoverFile.replace(/\.[^.]+$/, "")}.webp`);
    }
  }
  const displayFiles = await fs.readdir(PUBLIC_GRAPH_DISPLAY).catch(() => []);
  for (const name of displayFiles) {
    if (!displayKeep.has(name)) {
      await fs.unlink(path.join(PUBLIC_GRAPH_DISPLAY, name)).catch(() => {});
    }
  }
  const thumbFiles = await fs.readdir(PUBLIC_GRAPH_THUMBS).catch(() => []);
  const keep = new Set(
    unique.map((row) => `${row.file.replace(/\.[^.]+$/, "")}.webp`),
  );
  for (const name of thumbFiles) {
    if (!keep.has(name)) {
      await fs.unlink(path.join(PUBLIC_GRAPH_THUMBS, name)).catch(() => {});
    }
  }

  const version = cacheVersionFor(unique);
  const body = unique
    .map((row) => {
      const hover = row.hoverFile
        ? `, hoverFile: ${JSON.stringify(row.hoverFile)}`
        : "";
      return `  { file: ${JSON.stringify(row.file)}, width: ${row.width}, height: ${row.height}${hover} },`;
    })
    .join("\n");

  await fs.writeFile(
    OUT_MANIFEST,
    `// AUTO-GENERATED by scripts/generate-graph-assets.mjs — do not edit.
// Poster filenames + intrinsic sizes for /graph. Masters live in raw-graph/.
// Drop a new master into raw-graph/ or public/graph/ — predev, build, or the
// dev watcher will optimise it and refresh this manifest.
// Optional hover twin: \`Name copy.jpg\` in raw-graph/ overlays \`Name.jpg\`.
export const GRAPH_POSTER_URL_VERSION = ${JSON.stringify(version)};
export const graphPosterManifest = [
${body}
] as const;
`,
  );

  console.log(
    `\nGraph posters: ${written} encoded, ${skipped} up-to-date, ${backedUp} backed up to raw-graph/`,
  );
  if (hoverByBase.size) {
    console.log(
      `Hover twins: ${[...hoverByBase.entries()].map(([b, h]) => `${h} → ${b}`).join(", ")}`,
    );
  }
  if (saved > 0) {
    console.log(`Saved ~${(saved / 1024 / 1024).toFixed(2)}MB on disk.`);
  }
  console.log(
    `Manifest → ${path.relative(ROOT, OUT_MANIFEST)} (${unique.length} posters, v=${version})`,
  );

  return { written, skipped, backedUp, count: unique.length };
}

async function startWatch() {
  await ensureDir(PUBLIC_GRAPH);
  await ensureDir(RAW_GRAPH);
  await runOnce();

  let timer = null;
  let running = false;
  let queued = false;

  const schedule = (reason) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
      timer = null;
      if (running) {
        queued = true;
        return;
      }
      running = true;
      try {
        console.log(`\n[graph-watch] ${reason}`);
        await runOnce();
      } catch (error) {
        console.error("[graph-watch] failed:", error);
      } finally {
        running = false;
        if (queued) {
          queued = false;
          schedule("queued change");
        }
      }
    }, WATCH_DEBOUNCE_MS);
  };

  const onWatch = (label) => (event, filename) => {
    if (filename && !isImage(filename) && !filename.endsWith(".jpg")) return;
    schedule(
      filename ? `${label} ${event}: ${filename}` : `${label} ${event}`,
    );
  };

  const publicWatcher = watch(PUBLIC_GRAPH, { persistent: true }, onWatch("public"));
  const rawWatcher = watch(RAW_GRAPH, { persistent: true }, onWatch("raw"));

  for (const watcher of [publicWatcher, rawWatcher]) {
    watcher.on("error", (error) => {
      console.error("[graph-watch] error:", error);
    });
  }

  console.log(
    `\nWatching ${path.relative(ROOT, PUBLIC_GRAPH)}/ and ${path.relative(ROOT, RAW_GRAPH)}/ (Ctrl+C to stop).`,
  );

  const stop = () => {
    publicWatcher.close();
    rawWatcher.close();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

async function main() {
  if (process.env.SKIP_PREDEV === "1" && !process.argv.includes("--watch")) {
    console.log("SKIP_PREDEV=1 — skipping graph poster optimisation.");
    return;
  }

  if (process.argv.includes("--watch")) {
    await startWatch();
    return;
  }

  await runOnce();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
