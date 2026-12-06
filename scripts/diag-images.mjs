#!/usr/bin/env node
/**
 * Cross-route image / charset diagnostic.
 *
 * Usage:
 *   node scripts/diag-images.mjs
 *   BASE_URL=https://skmng.co BROWSER=webkit node scripts/diag-images.mjs
 *
 * Requires playwright-core and a browser binary
 * (PLAYWRIGHT_BROWSERS_PATH or system Chrome / installed WebKit).
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pw = require("playwright-core");
const { chromium, webkit } = pw;

const BASE = process.env.BASE_URL || "http://127.0.0.1:3000";
const PATHS = (process.env.PATHS || "/,/project,/project/NIIGATA,/info-contact").split(",");
const useWebkit = process.env.BROWSER === "webkit";
const engine = useWebkit ? webkit : chromium;
const launchOpts = useWebkit ? {} : { channel: process.env.CHROME_CHANNEL || "chrome" };

const browser = await engine.launch(launchOpts);
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 3,
});
await context.addInitScript(() => {
  localStorage.setItem("skmng-theme", "dark");
  localStorage.setItem("skmng-locale", "en");
});
const page = await context.newPage();
const netFails = [];
page.on("response", (r) => {
  if (r.request().resourceType() === "image" && r.status() >= 400) {
    netFails.push({ status: r.status(), url: r.url() });
  }
});

let brokenTotal = 0;
for (const path of PATHS) {
  await page.goto(`${BASE.replace(/\/$/, "")}${path}`, {
    waitUntil: "domcontentloaded",
    timeout: 90000,
  });
  await page.waitForTimeout(path === "/" ? 6000 : 4000);
  const report = await page.evaluate(() => {
    // Broken = finished loading with zero intrinsic size (not merely in-flight).
    const brokenImages = [...document.images]
      .filter((image) => image.complete && image.naturalWidth === 0)
      .map((image) => ({
        src: image.currentSrc || image.src,
        alt: image.alt,
        complete: image.complete,
        naturalWidth: image.naturalWidth,
      }));
    const nextOptimized = [...document.images].filter((i) =>
      (i.currentSrc || i.src).includes("/_next/image"),
    ).length;
    return {
      charset: document.characterSet,
      imageCount: document.images.length,
      nextOptimized,
      brokenImages,
    };
  });
  brokenTotal += report.brokenImages.length;
  console.log(
    `\n${path}  charset=${report.charset}  images=${report.imageCount}  /_next/image=${report.nextOptimized}`,
  );
  if (report.brokenImages.length) console.table(report.brokenImages);
  else console.log("  broken: 0");
}

const uniq = [...new Map(netFails.map((f) => [f.url + f.status, f])).values()];
console.log(`\nnetwork image failures: ${uniq.length}`);
if (uniq.length) console.table(uniq.slice(0, 40));
await browser.close();
process.exit(brokenTotal + uniq.length > 0 ? 1 : 0);
