#!/usr/bin/env node
/**
 * Repeatable lab checks against a running production build (`next build && next start`).
 *
 *   node scripts/perf/audit.mjs load        Web-vitals / bytes per route (cold + warm, throttled mobile)
 *   node scripts/perf/audit.mjs responsive  Viewport sweep: overflow, overlap, tap targets, image sizing
 *   node scripts/perf/audit.mjs flows       Interaction flows: nav, lightbox, keyboard, menu, back/forward
 *   node scripts/perf/audit.mjs intro       Home radial intro + pan/zoom frame timing, image readiness
 *
 * Env: BASE (default http://127.0.0.1:3020), ENGINES (chromium,firefox,webkit), RUNS (3),
 *      RUNS_OTHER (1, Firefox/WebKit), OUT (results dir, default $TMPDIR/skmng-perf), ROUTES (comma list to limit).
 * Firefox / WebKit need `npx playwright-core install firefox webkit` once; Chromium uses
 * the installed Google Chrome. These are lab / emulated numbers, not field data.
 * Emulated viewports ≠ real iOS Safari / Android Chrome.
 */
import { chromium, firefox, webkit } from "playwright-core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const MODE = process.argv[2] ?? "load";
const BASE = process.env.BASE ?? "http://127.0.0.1:3020";
const RUNS = Number(process.env.RUNS ?? 3);
/** Firefox / WebKit expose fewer vitals (no LCP/CLS/long tasks in WebKit), so fewer repeats. */
const RUNS_OTHER = Number(process.env.RUNS_OTHER ?? 1);
const OUT = process.env.OUT ?? path.join(os.tmpdir(), "skmng-perf");
const ENGINES = (process.env.ENGINES ?? "chromium,firefox,webkit").split(",");
fs.mkdirSync(OUT, { recursive: true });

const ROUTES = [
  { id: "home", path: "/", settle: 9000 },
  { id: "project-index", path: "/series", settle: 6000 },
  { id: "project-jessim", path: "/series/JESSIM", settle: 6000 },
  { id: "project-tamara", path: "/series/TAMARA", settle: 6000 },
  { id: "journal", path: "/journal", settle: 4000 },
  { id: "journal-entry", path: "__first-journal__", settle: 4000 },
  { id: "info", path: "/info-contact", settle: 4000 },
].filter((r) => !process.env.ROUTES || process.env.ROUTES.split(",").includes(r.id));

/** Lighthouse "Slow 4G" DevTools-applied values + 4x CPU for a mid/low-end phone. */
const SLOW_4G = { latency: 562.5, downloadThroughput: 184_320, uploadThroughput: 84_375 };
const PROFILES = {
  "desktop-1440": { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  "mobile-390-throttled": {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    throttle: { net: SLOW_4G, cpu: 4 },
  },
  "mobile-390": { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function launch(name) {
  if (name === "chromium") return chromium.launch({ channel: "chrome" });
  if (name === "firefox") return firefox.launch();
  if (name === "webkit") return webkit.launch();
  throw new Error(`unknown engine ${name}`);
}

/** Firefox has no `isMobile`; strip unsupported options per engine. */
function contextOptions(engine, profile, extra = {}) {
  const opts = { ...profile };
  delete opts.throttle;
  if (engine === "firefox") delete opts.isMobile;
  return { ...opts, ...extra };
}

const OBSERVERS = `(() => {
  const p = (window.__perf = { lcp: null, lcpEl: null, shifts: [], longTasks: [], events: [], supported: PerformanceObserver.supportedEntryTypes || [] });
  const describe = (n) => n ? (n.nodeName + (n.className && typeof n.className === "string" ? "." + n.className.trim().split(/\\s+/).slice(0, 2).join(".") : "")) : "";
  const obs = (type, fn, extra = {}) => { try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true, ...extra }); } catch {} };
  obs("largest-contentful-paint", (e) => { p.lcp = e.startTime; p.lcpEl = e.url ? e.url.replace(/^.*[?&]url=/, "").slice(0, 80) : describe(e.element); });
  obs("layout-shift", (e) => { if (!e.hadRecentInput) p.shifts.push({ t: e.startTime, v: e.value, src: (e.sources || []).map((s) => describe(s.node)).join("|").slice(0, 120) }); });
  obs("longtask", (e) => p.longTasks.push({ t: e.startTime, d: e.duration }));
  obs("event", (e) => { if (e.interactionId) p.events.push({ id: e.interactionId, name: e.name, d: e.duration, t: e.startTime }); }, { durationThreshold: 16 });
})();`;

/** CLS = largest session window (gap < 1s, window < 5s), per the web-vitals definition. */
function clsFromShifts(shifts) {
  let best = 0, cur = 0, start = -Infinity, last = -Infinity;
  for (const s of shifts) {
    if (s.t - last > 1000 || s.t - start > 5000) { cur = 0; start = s.t; }
    cur += s.v; last = s.t; best = Math.max(best, cur);
  }
  return best;
}

async function collectPerf(page) {
  return page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const fcp = performance.getEntriesByName("first-contentful-paint")[0];
    const res = performance.getEntriesByType("resource");
    const transfer = res.reduce((s, r) => s + (r.transferSize || 0), 0);
    return {
      ...window.__perf,
      ttfb: nav ? nav.responseStart : null,
      fcp: fcp ? fcp.startTime : null,
      domContentLoaded: nav ? nav.domContentLoadedEventEnd : null,
      load: nav ? nav.loadEventEnd : null,
      resourceTransfer: transfer,
    };
  });
}

function summarisePerf(raw) {
  const fcp = raw.fcp ?? 0;
  const tbt = raw.supported.includes("longtask")
    ? raw.longTasks.filter((t) => t.t >= fcp).reduce((s, t) => s + Math.max(0, t.d - 50), 0)
    : null;
  const byInteraction = new Map();
  for (const e of raw.events) byInteraction.set(e.id, Math.max(byInteraction.get(e.id) ?? 0, e.d));
  return {
    ttfb: round(raw.ttfb),
    fcp: round(raw.fcp),
    lcp: raw.supported.includes("largest-contentful-paint") ? round(raw.lcp) : null,
    lcpEl: raw.lcpEl,
    cls: raw.supported.includes("layout-shift") ? +clsFromShifts(raw.shifts).toFixed(4) : null,
    shiftSources: [...new Set(raw.shifts.filter((s) => s.v > 0.001).map((s) => s.src))].slice(0, 4),
    tbt: tbt == null ? null : round(tbt),
    longTasks: raw.supported.includes("longtask") ? raw.longTasks.length : null,
    maxInteraction: raw.supported.includes("event") && byInteraction.size ? round(Math.max(...byInteraction.values())) : null,
    interactions: byInteraction.size,
    load: round(raw.load),
  };
}

const round = (v) => (v == null ? null : Math.round(v));

function trackNetwork(page) {
  const net = { requests: 0, failed: [], bytes: { document: 0, script: 0, stylesheet: 0, image: 0, font: 0, other: 0 }, images: 0 };
  page.on("requestfinished", async (req) => {
    net.requests++;
    const type = req.resourceType();
    const key = type in net.bytes ? type : "other";
    if (type === "image") net.images++;
    try {
      const s = await req.sizes();
      net.bytes[key] += s.responseBodySize + s.responseHeadersSize;
    } catch {}
    const res = await req.response().catch(() => null);
    // Vercel Analytics is only served on Vercel deployments; it 404s on a local `next start`.
    if (res && res.status() >= 400 && !req.url().includes("/_vercel/insights/")) net.failed.push(`${res.status()} ${req.url().slice(-80)}`);
  });
  page.on("requestfailed", (req) => {
    const f = req.failure()?.errorText ?? "";
    // Aborted prefetches / superseded image requests are expected noise.
    if (!/abort|cancel|NS_BINDING_ABORTED/i.test(f) && !req.url().includes("/_vercel/insights/")) net.failed.push(`${f} ${req.url().slice(-80)}`);
  });
  return net;
}

function trackErrors(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message.slice(0, 160)}`));
  page.on("console", (m) => {
    const local404 = /status of 404/.test(m.text()) && /_vercel\/insights/.test(m.location()?.url ?? "");
    if ((m.type() === "error" || /hydrat/i.test(m.text())) && !local404) errors.push(`console.${m.type()}: ${m.text().slice(0, 160)}`);
  });
  return errors;
}

async function applyThrottle(page, context, engine, profile) {
  if (!profile.throttle || engine !== "chromium") return false;
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, ...profile.throttle.net });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.throttle.cpu });
  return true;
}

async function resolveJournalEntry(browser) {
  const page = await browser.newPage();
  await page.goto(BASE + "/journal", { waitUntil: "domcontentloaded" });
  const href = await page.evaluate(() => [...document.querySelectorAll('a[href^="/journal/"]')].map((a) => a.getAttribute("href"))[0] ?? null);
  await page.close();
  return href;
}

function median(values) {
  const v = values.filter((x) => x != null).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2 * 1000) / 1000;
}

/* ───────────────────────────── load ───────────────────────────── */

async function modeLoad() {
  const rows = [];
  const plan = [
    ["chromium", "desktop-1440"],
    ["chromium", "mobile-390-throttled"],
    ["firefox", "desktop-1440"],
    ["firefox", "mobile-390"],
    ["webkit", "desktop-1440"],
    ["webkit", "mobile-390"],
  ].filter(([e]) => ENGINES.includes(e));

  for (const [engine, profileId] of plan) {
    const profile = PROFILES[profileId];
    const browser = await launch(engine);
    const needsJournal = ROUTES.some((r) => r.path === "__first-journal__");
    const journalHref = needsJournal ? await resolveJournalEntry(browser) : null;
    for (const route of ROUTES) {
      const routePath = route.path === "__first-journal__" ? journalHref : route.path;
      if (!routePath) continue;
      const settle = route.settle * (profile.throttle ? 1.8 : 1);
      for (const cache of ["cold", "warm"]) {
        const runs = [];
        const runCount = engine === "chromium" ? RUNS : RUNS_OTHER;
        for (let i = 0; i < runCount; i++) {
          const context = await browser.newContext(contextOptions(engine, profile));
          await context.addInitScript(OBSERVERS);
          let page = await context.newPage();
          if (cache === "warm") {
            // Prime the HTTP cache with one visit, then measure a fresh page in the same context.
            try {
              await page.goto(BASE + routePath, { waitUntil: "load", timeout: 90_000 });
              await sleep(settle);
            } catch (e) {
              runs.push({ error: `warm-prime: ${e.message.slice(0, 140)}`, errors: [] });
              await context.close();
              continue;
            }
            await page.close();
            page = await context.newPage();
          }
          const throttled = await applyThrottle(page, context, engine, profile);
          const net = trackNetwork(page);
          const errors = trackErrors(page);
          const t0 = Date.now();
          try {
            await page.goto(BASE + routePath, { waitUntil: "load", timeout: 120_000 });
            await sleep(settle);
            const perf = summarisePerf(await collectPerf(page));
            runs.push({ ...perf, wall: Date.now() - t0, net: structuredClone(net), errors: [...errors], throttled });
          } catch (e) {
            runs.push({ error: e.message.slice(0, 160), errors });
          }
          await context.close();
        }
        const ok = runs.filter((r) => !r.error);
        const pick = (k) => median(ok.map((r) => r[k]));
        const byteKeys = Object.keys(ok[0]?.net?.bytes ?? { document: 0, script: 0, stylesheet: 0, image: 0, font: 0, other: 0 });
        const row = {
          engine, profile: profileId, route: route.id, path: routePath, cache, runs: runs.length,
          ttfb: pick("ttfb"), fcp: pick("fcp"), lcp: pick("lcp"), cls: pick("cls"), tbt: pick("tbt"), load: pick("load"),
          lcpEl: ok.at(-1)?.lcpEl ?? null,
          shiftSources: ok.at(-1)?.shiftSources ?? [],
          requests: median(ok.map((r) => r.net?.requests)),
          kb: Object.fromEntries(byteKeys.map((k) => [k, Math.round(median(ok.map((r) => r.net?.bytes?.[k] ?? 0)) / 1024)])),
          transferKB: Math.round(median(ok.map((r) => r.resourceTransfer ?? 0)) / 1024),
          failed: [...new Set(runs.flatMap((r) => r.net?.failed ?? []))].slice(0, 5),
          errors: [...new Set(runs.flatMap((r) => r.errors ?? []))].slice(0, 5),
          runErrors: runs.filter((r) => r.error).map((r) => r.error),
        };
        rows.push(row);
        const kb = row.kb;
        console.log(
          `${engine.padEnd(8)} ${profileId.padEnd(21)} ${route.id.padEnd(15)} ${cache.padEnd(4)} ` +
          `ttfb ${row.ttfb} fcp ${row.fcp} lcp ${row.lcp} cls ${row.cls} tbt ${row.tbt} | ` +
          `req ${row.requests} js ${kb.script}KB css ${kb.stylesheet}KB img ${kb.image}KB font ${kb.font}KB doc ${kb.document}KB` +
          (row.errors.length || row.failed.length || row.runErrors.length ? ` | ERR ${[...row.errors, ...row.failed, ...row.runErrors].join(" ; ").slice(0, 200)}` : ""),
        );
      }
    }
    await browser.close();
  }
  write("load", rows);
}

/* ─────────────────────────── responsive ─────────────────────────── */

const VIEWPORTS = [
  { id: "320x568@2", viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { id: "360x780@3", viewport: { width: 360, height: 780 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  { id: "390x844@3", viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  { id: "430x932@3", viewport: { width: 430, height: 932 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  { id: "844x390@3-land", viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  { id: "768x1024@2", viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { id: "1024x768@2-land", viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { id: "1280x800@1", viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  { id: "1440x900@2", viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  { id: "1920x1080@1", viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
];

const LAYOUT_PROBE = `(() => {
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  const visible = (el) => { const cs = getComputedStyle(el); if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const visibleDeep = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity < 0.05) return false; } return true; };
  const name = (el) => el.tagName.toLowerCase() + (typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\\s+/).slice(0, 2).join(".") : "") + (el.textContent ? " '" + el.textContent.trim().slice(0, 24) + "'" : "");
  const docOverflowX = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - vw;
  const skip = (el) => el.closest(".sr-only, .sb-world, .sb-stage, [data-preloader-root], [aria-hidden='true'], .project-gallery__stage, .work-hover-bg");
  // Text cut by the viewport edge (would read as clipped on a phone).
  const clipped = [];
  for (const el of document.querySelectorAll("body *")) {
    if (clipped.length >= 6) break;
    if (skip(el) || !el.childNodes.length) continue;
    const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (!ownText || !visible(el) || !visibleDeep(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) continue;
    if (r.left < -1 || r.right > vw + 1) clipped.push(name(el) + " [" + Math.round(r.left) + "→" + Math.round(r.right) + "]");
  }
  // Fixed / sticky controls that overlap each other.
  const controls = [...document.querySelectorAll("a, button, [role='button']")].filter((el) => {
    if (skip(el) || !visible(el) || !visibleDeep(el)) return false;
    for (let e = el; e; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === "fixed" || p === "sticky") return true; }
    return false;
  });
  const overlaps = [];
  for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
    const a = controls[i].getBoundingClientRect(), b = controls[j].getBoundingClientRect();
    if (controls[i].contains(controls[j]) || controls[j].contains(controls[i])) continue;
    const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left), iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (ix > 2 && iy > 2) overlaps.push(name(controls[i]) + " × " + name(controls[j]));
  }
  // Small tap targets (WCAG 2.2 AA minimum is 24×24 CSS px).
  const small = [];
  for (const el of document.querySelectorAll("a, button, [role='button'], input, select")) {
    if (skip(el) || !visible(el) || !visibleDeep(el)) continue;
    const cs = getComputedStyle(el); if (cs.pointerEvents === "none") continue;
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;
    if (r.width < 24 || r.height < 24) small.push(name(el) + " " + Math.round(r.width) + "x" + Math.round(r.height));
  }
  // Delivered image resolution vs rendered box (object-fit: cover aware).
  const images = [];
  for (const img of document.images) {
    if (!img.currentSrc || !img.naturalWidth || skip(img) && !img.closest(".sb-world")) continue;
    const r = img.getBoundingClientRect();
    if (r.width < 40 || r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw || !visibleDeep(img)) continue;
    // naturalWidth is density-corrected for srcset picks; the optimizer's w= is the real pixel width.
    const wParam = Number(new URL(img.currentSrc, location.href).searchParams.get("w"));
    const pixels = wParam || img.naturalWidth;
    const aspect = img.naturalWidth / img.naturalHeight;
    const fit = getComputedStyle(img).objectFit;
    const need = (fit === "cover" ? Math.max(r.width, r.height * aspect) : r.width) * devicePixelRatio;
    images.push({ ratio: +(pixels / need).toFixed(2), w: Math.round(r.width), px: pixels, src: decodeURIComponent(img.currentSrc).replace(/^.*[?&]url=/, "").replace(/&.*$/, "").slice(-40) });
  }
  const oversized = images.filter((i) => i.ratio > 2.2);
  const undersized = images.filter((i) => i.ratio < 0.7);
  return { docOverflowX, clipped, overlaps: overlaps.slice(0, 6), smallTargets: small.slice(0, 8), smallTargetCount: small.length, images: images.length, oversized: oversized.slice(0, 4), undersized: undersized.slice(0, 4) };
})()`;

async function modeResponsive() {
  const rows = [];
  for (const engine of ENGINES) {
    const browser = await launch(engine);
    const needsJournal = ROUTES.some((r) => r.path === "__first-journal__");
    const journalHref = needsJournal ? await resolveJournalEntry(browser) : null;
    for (const vp of VIEWPORTS) {
      const { id, ...profile } = vp;
      for (const route of ROUTES) {
        const routePath = route.path === "__first-journal__" ? journalHref : route.path;
        if (!routePath) continue;
        const context = await browser.newContext(contextOptions(engine, profile));
        await context.addInitScript(OBSERVERS);
        const page = await context.newPage();
        const errors = trackErrors(page);
        let probe;
        try {
          await page.goto(BASE + routePath, { waitUntil: "load", timeout: 60_000 });
          await sleep(route.settle);
          probe = await page.evaluate(LAYOUT_PROBE);
          const perf = summarisePerf(await collectPerf(page));
          probe.cls = perf.cls;
          probe.shiftSources = perf.shiftSources;
          await page.screenshot({ path: path.join(OUT, `resp-${engine}-${id}-${route.id}.png`) });
        } catch (e) {
          probe = { error: e.message.slice(0, 160) };
        }
        await context.close();
        const row = { engine, viewport: id, route: route.id, ...probe, errors: [...new Set(errors)].slice(0, 4) };
        rows.push(row);
        const flags = [
          row.error && `ERROR ${row.error}`,
          row.docOverflowX > 1 && `overflowX ${row.docOverflowX}px`,
          row.clipped?.length && `clipped ${row.clipped.length}: ${row.clipped.slice(0, 2).join(", ")}`,
          row.overlaps?.length && `overlap ${row.overlaps.slice(0, 2).join(", ")}`,
          row.smallTargetCount && `small-targets ${row.smallTargetCount}`,
          row.oversized?.length && `oversized-img ${row.oversized.length} (x${row.oversized[0].ratio})`,
          row.undersized?.length && `undersized-img ${row.undersized.length} (x${row.undersized[0].ratio})`,
          row.cls > 0.05 && `cls ${row.cls} ${row.shiftSources?.join(",")}`,
          row.errors.length && `errors ${row.errors.join(" ; ").slice(0, 160)}`,
        ].filter(Boolean);
        console.log(`${engine.padEnd(8)} ${id.padEnd(16)} ${route.id.padEnd(15)} ${flags.length ? flags.join(" | ") : "ok"}`);
      }
    }
    await browser.close();
  }
  write("responsive", rows);
}

/* ───────────────────────────── flows ───────────────────────────── */

async function step(log, name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    log.push({ name, ok: true, ms: Date.now() - t0, ...(detail && typeof detail === "object" ? detail : {}) });
  } catch (e) {
    log.push({ name, ok: false, ms: Date.now() - t0, error: e.message.split("\n")[0].slice(0, 160) });
  }
}

async function tapOrClick(page, mobile, x, y) {
  if (mobile && page.touchscreen) {
    try { await page.touchscreen.tap(x, y); return; } catch {}
  }
  await page.mouse.click(x, y);
}

/** Mobile WebKit in Playwright has no wheel or touch-drag API; fall back to scripted scrolling. */
async function wheel(page, dx, dy, fallbackSelector) {
  try {
    await page.mouse.wheel(dx, dy);
    return "wheel";
  } catch {
    if (!fallbackSelector) return "unsupported";
    await page.evaluate(([sel, x, y]) => (document.querySelector(sel) ?? document.scrollingElement).scrollBy(x, y), [fallbackSelector, dx, dy]);
    return "scrollBy";
  }
}

async function interactionDelays(page) {
  return page.evaluate(() => {
    const p = window.__perf;
    if (!p.supported.includes("event")) return null;
    const by = new Map();
    for (const e of p.events) by.set(e.id, Math.max(by.get(e.id) ?? 0, e.d));
    const all = [...by.values()].sort((a, b) => b - a);
    p.events.length = 0;
    return { n: all.length, max: Math.round(all[0] ?? 0) };
  });
}

async function flowOnce(browser, engine, profileId, reducedMotion = false) {
  const profile = PROFILES[profileId];
  const mobile = Boolean(profile.hasTouch);
  const context = await browser.newContext(contextOptions(engine, profile, reducedMotion ? { reducedMotion: "reduce" } : {}));
  await context.addInitScript(OBSERVERS);
  const page = await context.newPage();
  const errors = trackErrors(page);
  const net = trackNetwork(page);
  const log = [];
  const { width: vw, height: vh } = profile.viewport;
  const delays = async (name) => {
    const d = await interactionDelays(page);
    if (d) log.push({ name: `${name}:event-timing`, ok: true, ms: "", ...d });
  };

  await step(log, "home-load", async () => {
    const t0 = Date.now();
    await page.goto(BASE + "/", { waitUntil: "load" });
    await page.waitForSelector(".sb-world-card", { timeout: 20_000 });
    return { cardsAfterMs: Date.now() - t0 };
  });
  await sleep(reducedMotion ? 1500 : 6000);

  await step(log, "home-pan", async () => {
    await page.mouse.move(vw / 2, vh / 2);
    let how;
    for (let i = 0; i < 40; i++) { how = await wheel(page, 30, 60); if (how === "unsupported") break; await sleep(16); }
    if (how === "unsupported") return { skipped: "no wheel/drag input in Playwright mobile WebKit" };
    await sleep(1200);
    return { cards: await page.locator(".sb-world-card").count() };
  });

  await step(log, "lightbox-open", async () => {
    const hit = await page.evaluate(() => {
      let best = null, bd = 1e9;
      for (const el of document.querySelectorAll(".sb-world-card__hit")) {
        const r = el.getBoundingClientRect();
        if (r.width < 20 || getComputedStyle(el.closest(".sb-world-card")).visibility === "hidden") continue;
        const d = Math.hypot(r.x + r.width / 2 - innerWidth / 2, r.y + r.height / 2 - innerHeight / 2);
        if (d < bd) { bd = d; best = { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }
      }
      return best;
    });
    if (!hit) throw new Error("no card under centre");
    await tapOrClick(page, mobile, hit.x, hit.y);
    await page.waitForSelector(".sb-viewer", { timeout: 8000 });
    await sleep(1800);
    return { url: new URL(page.url()).search };
  });
  await delays("lightbox-open");

  await step(log, "lightbox-keyboard", async () => {
    const before = page.url();
    await page.keyboard.press("ArrowRight");
    await sleep(900);
    await page.keyboard.press("ArrowRight");
    await sleep(900);
    if (page.url() === before) throw new Error("ArrowRight did not advance");
  });
  await delays("lightbox-next");

  await step(log, "lightbox-close-escape", async () => {
    await page.keyboard.press("Escape");
    await page.waitForSelector(".sb-viewer", { state: "detached", timeout: 6000 });
    await sleep(800);
    const focused = await page.evaluate(() => document.activeElement?.className?.toString().slice(0, 40) ?? "");
    return { focusReturnedTo: focused };
  });
  await delays("lightbox-close");

  await step(log, "keyboard-tab-focus-visible", async () => {
    // Safari only tabs to links/buttons with Option+Tab unless "Press Tab to highlight" is on.
    // Playwright WebKit follows the host OS setting: try plain Tab first, then Option+Tab.
    const focusedNow = () => page.evaluate(() => document.activeElement && document.activeElement !== document.body);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    if (engine === "webkit" && !(await focusedNow())) {
      await page.keyboard.press("Alt+Tab");
      await page.keyboard.press("Alt+Tab");
    }
    const f = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { el: el.tagName + "." + String(el.className).slice(0, 30), outline: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0, inView: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth };
    });
    if (!f) throw new Error("focus stayed on body");
    return f;
  });

  if (mobile && vw < 768) {
    await step(log, "mobile-menu-open-close", async () => {
      const toggle = page.locator("button[aria-controls][aria-expanded]").first();
      await toggle.tap({ timeout: 5000 }).catch(() => toggle.click());
      await page.waitForFunction(() => document.querySelector("button[aria-controls][aria-expanded]")?.getAttribute("aria-expanded") === "true", null, { timeout: 4000 });
      await sleep(700);
      await page.keyboard.press("Escape");
      await sleep(700);
      let state = await toggle.getAttribute("aria-expanded");
      if (state === "true") { await toggle.tap().catch(() => toggle.click()); await sleep(700); state = await toggle.getAttribute("aria-expanded"); }
      if (state !== "false") throw new Error("menu did not close");
    });
    await delays("menu");
  }

  await step(log, "nav-to-project", async () => {
    if (mobile && vw < 768) {
      const toggle = page.locator("button[aria-controls][aria-expanded]").first();
      const menuId = await toggle.getAttribute("aria-controls");
      await toggle.tap().catch(() => toggle.click());
      await sleep(900);
      await page.locator(`[id="${menuId}"] a[href="/series"]`).first().tap({ timeout: 8000 });
    } else {
      const link = page.locator('header a[href="/series"], header button:has-text("Series")').filter({ visible: true }).first();
      if (await link.count()) await link.click(); else await page.goto(BASE + "/series");
    }
    await page.waitForURL(/\/series$/, { timeout: 10_000 });
    await page.waitForSelector(".project-gallery__item", { state: "attached", timeout: 15_000 });
    // The directory only takes input once its intro has finished (the list fades in last).
    await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-pg-list]")).opacity === "1", null, { timeout: 20_000 });
    await sleep(500);
  });
  await delays("nav-to-project");

  await step(log, "open-project", async () => {
    // Desktop: a list click scrolls that project to the centre, clicking the centred image opens it.
    // Mobile: the list is hidden and tapping any image opens its project.
    if (!mobile) {
      await page.locator(".project-gallery__item[data-slug]").nth(1).click({ timeout: 8000 });
      await sleep(2000);
    }
    // Aim at the image nearest the middle: the strip has gaps, so the exact centre can miss.
    const target = await page.evaluate(() => {
      let best = null, bd = 1e9;
      for (const el of document.querySelectorAll(".project-gallery__plane")) {
        const r = el.getBoundingClientRect();
        if (r.width < 20 || r.bottom < 0 || r.top > innerHeight || +getComputedStyle(el).opacity < 0.5) continue;
        const x = Math.min(Math.max(innerWidth / 2, r.left + 4), r.right - 4);
        const y = Math.min(Math.max(innerHeight / 2, r.top + 4), r.bottom - 4);
        const d = Math.hypot(x - innerWidth / 2, y - innerHeight / 2);
        if (d < bd) { bd = d; best = { x, y }; }
      }
      return best;
    });
    if (!target) throw new Error("no project image in view");
    // Input is ignored until the directory's intro has finished, and the intro has no DOM "ready" flag:
    // retry the tap until the route changes (the wait before the first success is reported as `retries`).
    let retries = 0;
    for (; retries < 10; retries++) {
      await tapOrClick(page, mobile, target.x, target.y);
      try { await page.waitForURL(/\/series\/[^/]+$/, { timeout: 1500 }); break; } catch {}
    }
    await page.waitForURL(/\/series\/[^/]+$/, { timeout: 3000 });
    const slug = decodeURIComponent(new URL(page.url()).pathname.split("/").pop());
    await page.waitForSelector(".project-case", { timeout: 15_000 });
    await sleep(3000);
    return { slug, retries };
  });
  await delays("open-project");

  await step(log, "project-scroll", async () => {
    await page.mouse.move(vw / 2, vh / 2);
    let how;
    for (let i = 0; i < 30; i++) { how = await wheel(page, 0, 120, "[data-page-content]"); await sleep(30); }
    await sleep(1200);
    const imgs = await page.evaluate(() => [...document.querySelectorAll(".project-case img")].filter((i) => { const r = i.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).map((i) => i.complete && i.naturalWidth > 0));
    if (imgs.length && imgs.some((ok) => !ok)) throw new Error(`in-view images not loaded ${imgs.filter((x) => !x).length}/${imgs.length}`);
    return { inViewImages: imgs.length, input: how };
  });

  await step(log, "browser-back", async () => {
    await page.goBack();
    await page.waitForURL(/\/series$/, { timeout: 10_000 });
    await sleep(2500);
    const items = await page.locator(".project-gallery__plane").count();
    if (!items) throw new Error("project index empty after back");
    return { items };
  });

  await step(log, "browser-forward", async () => {
    await page.goForward();
    await page.waitForURL(/\/series\/[^/]+$/, { timeout: 10_000 });
    await page.waitForSelector(".project-case", { timeout: 15_000 });
    await sleep(2000);
  });

  const spaLongTasks = await page.evaluate(() => window.__perf.longTasks.map((t) => Math.round(t.d))).catch(() => []);
  await step(log, "nav-to-journal-info", async () => {
    await page.goto(BASE + "/journal", { waitUntil: "load" });
    await sleep(2500);
    const entry = page.locator('a[href^="/journal/"]').filter({ visible: true }).first();
    if (await entry.count()) {
      if (mobile) await entry.tap().catch(() => entry.click()); else await entry.click();
      await page.waitForURL(/\/journal\/.+/, { timeout: 10_000 });
      await sleep(2000);
    }
    await page.goto(BASE + "/info-contact", { waitUntil: "load" });
    await sleep(2500);
  });

  const perf = { longTasks: spaLongTasks.length, worst: Math.max(0, ...spaLongTasks), over100: spaLongTasks.filter((d) => d > 100).length };
  await context.close();
  return { log, errors: [...new Set(errors)], failed: [...new Set(net.failed)], perf };
}

async function modeFlows() {
  const rows = [];
  for (const engine of ENGINES) {
    const browser = await launch(engine);
    for (const [profileId, reduced] of [["desktop-1440", false], ["mobile-390", false], ["mobile-390", true]]) {
      const res = await flowOnce(browser, engine, profileId, reduced);
      rows.push({ engine, profile: profileId, reducedMotion: reduced, ...res });
      const label = `${engine.padEnd(8)} ${profileId}${reduced ? "+reduced-motion" : ""}`;
      console.log(label);
      for (const s of res.log) {
        const extra = Object.entries(s).filter(([k]) => !["name", "ok", "ms"].includes(k)).map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : v}`).join(" ");
        console.log(`   ${s.ok ? "ok  " : "FAIL"} ${s.name.padEnd(32)} ${String(s.ms).padStart(6)}ms ${extra}`);
      }
      if (res.perf) console.log(`   long tasks home→project (one document): ${res.perf.longTasks}, >100ms ${res.perf.over100}, worst ${res.perf.worst}ms`);
      if (res.errors.length) console.log(`   errors: ${res.errors.join(" ; ").slice(0, 300)}`);
      if (res.failed.length) console.log(`   failed requests: ${res.failed.join(" ; ").slice(0, 400)}`);
    }
    await browser.close();
  }
  write("flows", rows);
}

/* ───────────────────────────── intro ───────────────────────────── */

/** Percentile of a sorted numeric array (p in 0..1). */
function pct(sorted, p) {
  if (!sorted.length) return null;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1));
  return Math.round(sorted[i] * 100) / 100;
}

function frameStats(gaps) {
  const sorted = [...gaps].filter((g) => g > 0 && g < 5000).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const dropped = sorted.filter((g) => g > 33.4).length;
  const over50 = sorted.filter((g) => g > 50).length;
  const over100 = sorted.filter((g) => g > 100).length;
  const mid = Math.floor(sorted.length / 2);
  return {
    frames: sorted.length,
    median: sorted.length % 2 ? Math.round(sorted[mid] * 100) / 100 : Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 100) / 100,
    p95: pct(sorted, 0.95),
    p99: pct(sorted, 0.99),
    max: Math.round(sorted[sorted.length - 1] * 100) / 100,
    dropped33: dropped,
    over50,
    over100,
  };
}

const FRAME_PROBE_BOOT = `(() => {
  const s = (window.__frames = { gaps: [], phases: {}, last: 0, running: false, started: 0 });
  const tick = (t) => {
    if (!s.running) return;
    if (s.last) s.gaps.push(t - s.last);
    s.last = t;
    requestAnimationFrame(tick);
  };
  window.__framesStart = (phase) => {
    s.running = true;
    s.last = 0;
    s.started = performance.now();
    s.phases[phase] = s.gaps.length;
    requestAnimationFrame(tick);
  };
  window.__framesStop = (phase) => {
    s.phases[phase + ":end"] = s.gaps.length;
    s.running = false;
  };
  window.__framesSlice = (from, to) => s.gaps.slice(s.phases[from] ?? 0, s.phases[to] ?? s.gaps.length);
})();`;

const IMAGE_PROBE = `(() => {
  const cards = [...document.querySelectorAll(".sb-world-card")];
  const visible = [];
  const blank = [];
  const broken = [];
  for (const card of cards) {
    if (getComputedStyle(card).visibility === "hidden") continue;
    const r = card.getBoundingClientRect();
    if (r.width < 8 || r.bottom < -40 || r.top > innerHeight + 40 || r.right < -40 || r.left > innerWidth + 40) continue;
    const img = card.querySelector("img");
    const op = img ? +getComputedStyle(img).opacity : 0;
    const entry = {
      key: card.getAttribute("data-key") || card.style.left + "," + card.style.top,
      nw: img?.naturalWidth ?? 0,
      nh: img?.naturalHeight ?? 0,
      complete: !!img?.complete,
      opacity: op,
      src: (img?.currentSrc || img?.src || "").slice(-48),
    };
    visible.push(entry);
    if (!img || entry.nw === 0) blank.push(entry);
    if (img && img.complete && entry.nw === 0) broken.push(entry);
  }
  const stage = document.querySelector(".sb-stage");
  return {
    intro: stage?.getAttribute("data-intro") ?? null,
    visible: visible.length,
    blank: blank.length,
    broken: broken.length,
    blankSample: blank.slice(0, 4),
    apexReady: (() => {
      const apex = document.querySelector('.sb-world-card__hit[data-image-id]');
      const img = apex?.closest(".sb-world-card")?.querySelector("img");
      return !!(img && img.complete && img.naturalWidth > 0);
    })(),
  };
})()`;

async function introOnce(browser, engine, profileId, opts = {}) {
  const profile = PROFILES[profileId] ?? VIEWPORTS.find((v) => v.id === profileId);
  if (!profile) throw new Error(`unknown profile ${profileId}`);
  const { throttle, ...vp } = profile;
  const context = await browser.newContext(contextOptions(engine, { ...vp, ...(opts.reducedMotion ? { reducedMotion: "reduce" } : {}) }));
  await context.addInitScript(OBSERVERS);
  await context.addInitScript(FRAME_PROBE_BOOT);
  const page = await context.newPage();
  if (throttle && engine === "chromium") await applyThrottle(page, context, engine, profile);
  const errors = trackErrors(page);
  const net = trackNetwork(page);

  // Default home runs the branded preloader (LCP is intentionally gated).
  // opts.skipPreloader measures content-ready LCP after `?no-preloader`.
  const homePath = opts.skipPreloader ? "/?no-preloader=1" : "/";
  await page.goto(BASE + homePath, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.evaluate(() => window.__framesStart("intro"));
  await page.waitForSelector(".sb-stage", { timeout: 20_000 });

  // Wait for intro to finish (data-intro=done) or reduced-motion shortcut.
  const introDone = await page.waitForFunction(
    () => {
      const stage = document.querySelector(".sb-stage");
      const state = stage?.getAttribute("data-intro");
      return state === "done" || state === "skipped" || document.documentElement.dataset.preloading === "0" && state !== "running";
    },
    { timeout: 20_000 },
  ).then(() => true).catch(() => false);

  await page.evaluate(() => window.__framesStop("intro"));
  const midIntroImages = await page.evaluate(IMAGE_PROBE);
  const introGaps = await page.evaluate(() => window.__framesSlice("intro", "intro:end"));
  const perf = summarisePerf(await collectPerf(page));

  // Pan frame sample
  const { width: vw, height: vh } = profile.viewport;
  await page.evaluate(() => window.__framesStart("pan"));
  await page.mouse.move(vw / 2, vh / 2);
  let panHow = "wheel";
  for (let i = 0; i < 36; i++) {
    panHow = await wheel(page, 40, 55);
    if (panHow === "unsupported") break;
    await sleep(16);
  }
  await sleep(400);
  await page.evaluate(() => window.__framesStop("pan"));
  const panGaps = await page.evaluate(() => window.__framesSlice("pan", "pan:end"));
  const afterPanImages = await page.evaluate(IMAGE_PROBE);

  // Scroll zoom sample (desktop / engines with wheel)
  let zoomGaps = [];
  if (panHow !== "unsupported") {
    await page.evaluate(() => window.__framesStart("zoom"));
    for (let i = 0; i < 20; i++) {
      await page.mouse.wheel(0, i < 10 ? 120 : -120);
      await sleep(20);
    }
    await sleep(500);
    await page.evaluate(() => window.__framesStop("zoom"));
    zoomGaps = await page.evaluate(() => window.__framesSlice("zoom", "zoom:end"));
  }

  // Lightbox open/close image check
  let lightbox = { ok: false };
  try {
    const hit = await page.evaluate(() => {
      let best = null, bd = 1e9;
      for (const el of document.querySelectorAll(".sb-world-card__hit")) {
        const r = el.getBoundingClientRect();
        if (r.width < 20 || getComputedStyle(el.closest(".sb-world-card")).visibility === "hidden") continue;
        const d = Math.hypot(r.x + r.width / 2 - innerWidth / 2, r.y + r.height / 2 - innerHeight / 2);
        if (d < bd) { bd = d; best = { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }
      }
      return best;
    });
    if (hit) {
      await tapOrClick(page, Boolean(profile.hasTouch), hit.x, hit.y);
      await page.waitForSelector(".sb-viewer", { timeout: 8000 });
      await sleep(1200);
      const viewerImg = await page.evaluate(() => {
        const img = document.querySelector(".sb-viewer img");
        return img ? { nw: img.naturalWidth, nh: img.naturalHeight, complete: img.complete, src: (img.currentSrc || "").slice(-48) } : null;
      });
      await page.keyboard.press("Escape");
      await page.waitForSelector(".sb-viewer", { state: "detached", timeout: 6000 });
      lightbox = { ok: true, viewerImg };
    }
  } catch (e) {
    lightbox = { ok: false, error: e.message.slice(0, 120) };
  }

  const centering = await page.evaluate(() => {
    const stage = document.querySelector(".sb-stage");
    const scaler = document.querySelector(".sb-scaler");
    if (!stage || !scaler) return null;
    const sr = stage.getBoundingClientRect();
    const tr = getComputedStyle(scaler).transform;
    return {
      stageW: Math.round(sr.width),
      stageH: Math.round(sr.height),
      overflowX: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
      transform: tr.slice(0, 80),
    };
  });

  await context.close();
  return {
    engine,
    profile: profileId,
    reducedMotion: !!opts.reducedMotion,
    throttled: !!(throttle && engine === "chromium"),
    introDone,
    intro: frameStats(introGaps),
    pan: frameStats(panGaps),
    zoom: frameStats(zoomGaps),
    imagesMid: midIntroImages,
    imagesAfterPan: afterPanImages,
    lightbox,
    centering,
    vitals: { lcp: perf.lcp, cls: perf.cls, fcp: perf.fcp, tbt: perf.tbt, longTasks: perf.longTasks, maxInteraction: perf.maxInteraction },
    net: {
      requests: net.requests,
      images: net.images,
      imageKB: Math.round(net.bytes.image / 1024),
      transferKB: Math.round(Object.values(net.bytes).reduce((a, b) => a + b, 0) / 1024),
      failed: net.failed.slice(0, 6),
    },
    errors: [...new Set(errors)].slice(0, 6),
  };
}

async function modeIntro() {
  const rows = [];
  // INTRO_VPS=all (default) or comma ids / "core" for a faster after-fix set.
  const vpFilter = process.env.INTRO_VPS ?? "all";
  const coreIds = ["390x844@3", "768x1024@2", "1440x900@2", "1920x1080@1"];
  const homeViewports =
    vpFilter === "all"
      ? VIEWPORTS.map((v) => v.id)
      : vpFilter === "core"
        ? coreIds
        : vpFilter.split(",").map((s) => s.trim()).filter(Boolean);
  // Full viewport sweep on Chromium home; smoke on Firefox/WebKit at phone/tablet/desktop.
  const plan = [];
  for (const engine of ENGINES) {
    if (engine === "chromium") {
      for (const id of homeViewports) plan.push([engine, id, false, false]);
      if (vpFilter === "all" || vpFilter === "core") {
        plan.push([engine, "mobile-390-throttled", false, false]);
        plan.push([engine, "desktop-1440", true, false]); // reduced-motion
        plan.push([engine, "desktop-1440", false, true]); // content LCP (no preloader)
        plan.push([engine, "mobile-390", false, true]);
      }
    } else {
      for (const id of ["390x844@3", "768x1024@2", "1440x900@2"]) {
        if (homeViewports.includes(id) || vpFilter === "all" || vpFilter === "core") {
          plan.push([engine, id, false, false]);
        }
      }
    }
  }

  const runCount = Math.max(1, Number(process.env.RUNS ?? 2));
  for (const [engine, profileId, reduced, skipPreloader] of plan) {
    const browser = await launch(engine);
    const samples = [];
    const n = engine === "chromium" && !reduced && !skipPreloader && (profileId === "1440x900@2" || profileId === "mobile-390-throttled" || profileId === "desktop-1440")
      ? runCount
      : 1;
    for (let i = 0; i < n; i++) {
      try {
        samples.push(await introOnce(browser, engine, profileId, { reducedMotion: reduced, skipPreloader }));
      } catch (e) {
        samples.push({ engine, profile: profileId, error: e.message.slice(0, 160) });
      }
    }
    await browser.close();
    // Median frame stats across repeats when available
    const ok = samples.filter((s) => !s.error && s.intro);
    const pickFrame = (key) => {
      if (!ok.length) return samples[0]?.[key] ?? null;
      const med = (field) => median(ok.map((s) => s[key]?.[field]));
      return {
        frames: med("frames"),
        median: med("median"),
        p95: med("p95"),
        p99: med("p99"),
        max: med("max"),
        dropped33: med("dropped33"),
        over50: med("over50"),
        over100: med("over100"),
      };
    };
    const row = {
      ...samples.at(-1),
      skipPreloader: !!skipPreloader,
      runs: samples.length,
      intro: pickFrame("intro"),
      pan: pickFrame("pan"),
      zoom: pickFrame("zoom"),
      sampleErrors: samples.filter((s) => s.error).map((s) => s.error),
    };
    rows.push(row);
    const i = row.intro;
    const flags = [
      row.error && `ERROR ${row.error}`,
      !row.introDone && "intro-timeout",
      i?.over100 > 0 && `intro-stall>${i.max}ms`,
      i?.over50 > 2 && `intro-over50×${i.over50}`,
      row.imagesMid?.blank > 0 && `blank-imgs ${row.imagesMid.blank}`,
      row.imagesMid && !row.imagesMid.apexReady && "apex-not-ready",
      row.centering?.overflowX > 1 && `overflowX ${row.centering.overflowX}`,
      !row.lightbox?.ok && `lightbox ${row.lightbox?.error || "fail"}`,
      row.errors?.length && `errors ${row.errors.join(" ; ").slice(0, 120)}`,
      row.net?.failed?.length && `netfail ${row.net.failed[0]}`,
    ].filter(Boolean);
    const tag = `${reduced ? "RM" : ""}${skipPreloader ? "NP" : ""}`.padEnd(2) || "  ";
    console.log(
      `${engine.padEnd(8)} ${profileId.padEnd(22)}${tag} ` +
      `intro med ${i?.median ?? "-"} p95 ${i?.p95 ?? "-"} max ${i?.max ?? "-"} drop33 ${i?.dropped33 ?? "-"} | ` +
      `pan p95 ${row.pan?.p95 ?? "-"} | img ${row.net?.imageKB ?? "-"}KB blank ${row.imagesMid?.blank ?? "-"} ` +
      `lcp ${row.vitals?.lcp ?? "-"} cls ${row.vitals?.cls ?? "-"}` +
      (flags.length ? ` | ${flags.join(" | ")}` : " | ok"),
    );
  }
  write("intro", rows);
}

function write(name, rows) {
  const file = path.join(OUT, `${name}-${process.env.TAG ?? "run"}.json`);
  fs.writeFileSync(file, JSON.stringify(rows, null, 1));
  console.log(`\nwrote ${file}`);
}

const modes = { load: modeLoad, responsive: modeResponsive, flows: modeFlows, intro: modeIntro };
if (!modes[MODE]) {
  console.error(`usage: node scripts/perf/audit.mjs <${Object.keys(modes).join("|")}>`);
  process.exit(1);
}
await modes[MODE]();
