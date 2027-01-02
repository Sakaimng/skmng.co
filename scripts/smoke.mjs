#!/usr/bin/env node
/**
 * Thin Playwright smoke against a running production build.
 *
 *   BASE=http://127.0.0.1:3020 npm run test:smoke
 *
 * Covers: home boot, route GETs, hidden journal, hidden shop, graph. Soft-nav clicks are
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
  const project = await page.goto(`${BASE}/series`, {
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

  // —— Hidden journal ——
  const journal = await page.goto(`${BASE}/journal`, {
    waitUntil: "domcontentloaded",
  });
  assert(journal && journal.status() === 404, `journal: HTTP ${journal?.status()}`);
  assert(
    (await page.locator('input[type="password"]').count()) === 0,
    "journal: password gate still visible",
  );

  // —— Hidden shop ——
  const shop = await page.goto(`${BASE}/shop`, {
    waitUntil: "domcontentloaded",
  });
  assert(shop && shop.status() === 404, `shop: HTTP ${shop?.status()}`);
  const jaShop = await page.goto(`${BASE}/ja/shop`, {
    waitUntil: "domcontentloaded",
  });
  assert(jaShop && jaShop.status() === 404, `ja shop: HTTP ${jaShop?.status()}`);
  await page.goto(`${BASE}/?no-preloader=1`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(800);
  await dismissBookPopup(page);
  assert(
    (await page.locator('a[href="/shop"], a[href="/ja/shop"]').count()) === 0,
    "shop: still linked from the page",
  );
  assert(
    !(await page.locator("nav, .mobile-nav-dock").innerText()).match(/\bSHOP\b|ショップ/),
    "shop: still listed in the navigation",
  );

  // —— Graph ——
  const graphRes = await page.goto(`${BASE}/graph`, {
    waitUntil: "domcontentloaded",
  });
  assert(graphRes && graphRes.ok(), `graph: HTTP ${graphRes?.status()}`);

  // —— Japanese routes ——
  const jaHome = await page.goto(`${BASE}/ja?no-preloader=1`, {
    waitUntil: "domcontentloaded",
  });
  assert(jaHome && jaHome.ok(), `ja home: HTTP ${jaHome?.status()}`);
  assert(
    (await page.locator("html").getAttribute("lang")) === "ja",
    "ja home: html lang is not ja",
  );
  const jaSeries = await page.goto(`${BASE}/ja/series`, {
    waitUntil: "domcontentloaded",
  });
  assert(jaSeries && jaSeries.ok(), `ja series: HTTP ${jaSeries?.status()}`);
  const jaInfo = await page.goto(`${BASE}/ja/info-contact`, {
    waitUntil: "domcontentloaded",
  });
  assert(jaInfo && jaInfo.ok(), `ja info: HTTP ${jaInfo?.status()}`);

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
