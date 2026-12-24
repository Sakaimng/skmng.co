#!/usr/bin/env node
/**
 * Thin Playwright smoke against a running production build.
 *
 *   BASE=http://127.0.0.1:3020 npm run test:smoke
 *
 * Covers: home boot, route GETs, journal gate UI, graph. Soft-nav clicks are
 * avoided (archive cards + book popup intercept pointers); navigation is via URL.
 */
import { chromium } from "playwright-core";

const BASE = process.env.BASE ?? "http://127.0.0.1:3020";
const TIMEOUT = Number(process.env.SMOKE_TIMEOUT_MS ?? 45_000);

const failures = [];

function assert(cond, msg) {
  if (!cond) failures.push(msg);
}

async function dismissBookPopup(page) {
  const close = page.locator(
    '.book-popup button[aria-label*="Close"], .book-popup__close, button.book-popup__backdrop',
  );
  if (await close.count()) {
    await close.first().click({ force: true }).catch(() => {});
    await page.waitForTimeout(300);
  }
}

async function main() {
  const browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  page.setDefaultTimeout(TIMEOUT);

  const consoleErrors = [];
  page.on("pageerror", (err) => consoleErrors.push(String(err)));

  // —— Home ——
  const home = await page.goto(`${BASE}/?no-preloader=1`, {
    waitUntil: "domcontentloaded",
  });
  assert(home && home.ok(), `home: HTTP ${home?.status()}`);
  await page.waitForTimeout(2000);
  await dismissBookPopup(page);
  assert(
    (await page.locator(".sb-archive, [data-page-shell], main, body").count()) >=
      1,
    "home: shell missing",
  );

  // —— Project index ——
  const project = await page.goto(`${BASE}/project`, {
    waitUntil: "domcontentloaded",
  });
  assert(project && project.ok(), `project: HTTP ${project?.status()}`);
  await page.waitForTimeout(800);

  // —— Info ——
  const info = await page.goto(`${BASE}/info-contact`, {
    waitUntil: "domcontentloaded",
  });
  assert(info && info.ok(), `info: HTTP ${info?.status()}`);
  assert(
    (await page.locator("body").innerText()).length > 40,
    "info: empty body",
  );

  // —— Locale toggle (optional) ——
  const langBtn = page
    .locator(
      'button[aria-haspopup="listbox"], [data-language-toggle], .language-menu__trigger',
    )
    .first();
  if (await langBtn.count()) {
    await langBtn.click({ force: true }).catch(() => {});
    await page.waitForTimeout(300);
  }

  // —— Journal gate ——
  const journal = await page.goto(`${BASE}/journal`, {
    waitUntil: "domcontentloaded",
  });
  assert(journal && journal.ok(), `journal: HTTP ${journal?.status()}`);
  const gate = page.locator(
    'input[type="password"], form[action*="journal"], [data-journal-gate]',
  );
  const unlocked = page.locator(
    "article, [data-journal-entry], main a[href*='/journal/']",
  );
  assert(
    (await gate.count()) > 0 || (await unlocked.count()) > 0,
    "journal: neither gate nor entries visible",
  );

  // —— Graph ——
  const graphRes = await page.goto(`${BASE}/graph`, {
    waitUntil: "domcontentloaded",
  });
  assert(graphRes && graphRes.ok(), `graph: HTTP ${graphRes?.status()}`);

  // —— Japanese home (crawlable /ja) ——
  const jaHome = await page.goto(`${BASE}/ja?no-preloader=1`, {
    waitUntil: "domcontentloaded",
  });
  assert(jaHome && jaHome.ok(), `ja home: HTTP ${jaHome?.status()}`);
  const htmlLang = await page.locator("html").getAttribute("lang");
  assert(htmlLang === "ja", `ja home: expected lang=ja, got ${htmlLang}`);

  // —— Icons / manifest ——
  for (const path of [
    "/favicon.ico",
    "/apple-touch-icon.png",
    "/manifest.webmanifest",
    "/og/share-1200x630.jpg",
  ]) {
    const res = await page.goto(`${BASE}${path}`, {
      waitUntil: "domcontentloaded",
    });
    assert(res && res.ok(), `${path}: HTTP ${res?.status()}`);
  }

  await browser.close();

  const fatalConsole = consoleErrors.filter(
    (e) => !/ResizeObserver|hydration|favicon/i.test(e),
  );
  for (const err of fatalConsole.slice(0, 5)) {
    failures.push(`pageerror: ${err.slice(0, 160)}`);
  }

  if (failures.length) {
    console.error("SMOKE FAIL");
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log("SMOKE OK");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
