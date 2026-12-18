# Architecture Audit

**Project:** skmng.co — Tokyo-based visual storyteller portfolio  
**Audited:** 2026-12-18  
**Method:** Static inspection of App Router, configs, deps, asset pipeline, and tooling. **No Core Web Vitals field measurements in this pass** — lab scripts exist but were not re-run for this document.

Legend for findings:

- **Verified** — Observed in code/config.
- **Potential** — Plausible risk; needs measurement or deeper profiling.

---

## 1. Existing architecture (verified)

### Stack

| Layer | Choice |
|---|---|
| Framework | **Next.js 16.2.2** App Router + Turbopack (`next.config.ts`) |
| UI | **React 19.2.4** (RSC pages + heavy client islands) |
| Language | TypeScript **strict** |
| Styling | Tailwind CSS **v4** + large hand-authored `globals.css` (~6409 lines) |
| Motion | **GSAP** (many client components + engines) |
| Images | `next/image` with **`images.unoptimized: true`** + pre-derived assets under `/public/derived`, `/public/graph` |
| Deploy | **Vercel** (`prj_…` / `skmng.co`), custom `scripts/deploy.mjs` |
| Analytics | `@vercel/analytics` |
| Data | **Filesystem manifests** (no DB, no `src/app/api`) |
| i18n | Client locale (`en`, `ja`, `zh-Hant`, `ko`, `fr`) via `localStorage` + blocking init script |
| Auth | Journal password cookie gate (`scrypt` + HMAC) |

### Routing

| Route | Role | Rendering notes |
|---|---|---|
| `/` | Photography archive (infinite world + lightbox) | `revalidate = 86400`; client experience |
| `/project`, `/project/[project]` | Work index + case studies | Server data from `works.server` |
| `/graph` | Poster exhibition | Server `graph.server` + client gallery |
| `/journal`, `/journal/[slug]` | Password-gated writing | Server entries + unlock action |
| `/info-contact` | Bio / contact | Mostly client motion |
| `/shop` | INPRNT prints | Gated by `SHOP_LAUNCHED` (dev-visible, prod 404 until launch) |
| `/robots.ts`, `/sitemap.ts` | SEO | Shop omitted when not public |

Redirects: `www` → apex; `/archive` → `/`; `/work` → `/project`.

### Component & state model

- **Shell:** `layout.tsx` mounts theme/locale boot scripts, SEO JSON-LD, deferred global header, page transition provider, background audio.
- **Chrome:** `SiteHeader` + `MobileNavDock` (large GSAP-driven client trees).
- **Experiences:** Archive / Project / Graph / Shop / Info are thick client modules (often 400–1800 lines).
- **State:** Mostly React local state + DOM/`sessionStorage`/`localStorage` + custom events (`workNavEvents`, chrome attrs). No Redux/Zustand.
- **Server modules:** `*.server.ts` for works, journal, graph, journal gate.

### Asset pipeline (verified strength)

- Raw libraries: `raw-assets/`, `raw-graph/`.
- Build-time generators: work manifest, archive grid/dimensions, graph assets, optimize-assets.
- Production tracing excludes huge photo trees from serverless functions (`outputFileTracingExcludes`).
- Long-cache immutable headers for `/assets`, `/derived`, `/graph`.
- Explicit bypass of Vercel Image Optimization after **402 `OPTIMIZED_IMAGE_REQUEST_PAYMENT_REQUIRED`** (documented in `next.config.ts`).

### Testing / perf tooling

- **No** unit/e2e config files found.
- **Yes** Playwright lab suite: `scripts/perf/audit.mjs` (load / responsive / flows / intro) with Slow-4G + CPU throttle profiles.

---

## 2. Major strengths (verified)

1. **Image strategy is deliberate** — pre-baked derivatives + `unoptimized` avoids broken Safari “?” and billing cliffs; cache headers are correct for static photography.
2. **Function size discipline** — tracing excludes prevent 250 MB+ deploy failures.
3. **SEO accessibility layer** — `SrOnlySeo`, JSON-LD, sitemap/robots, multilingual copy.
4. **Motion system is cohesive** — GSAP shared across chrome and galleries; reduced-motion branches exist in CSS for several surfaces.
5. **Perf lab exists** — uncommon and valuable for a portfolio site.
6. **Shop launch gate** — clean `SHOP_PUBLIC` / `SHOP_LAUNCHED` flag for nav, SEO, and route 404.

---

## 3. Weaknesses & bottlenecks

### A. Client JS weight & main thread (verified architecture risk; potential CWV impact)

| Observation | Detail |
|---|---|
| ~**49** `"use client"` modules | Almost all interactive surface is client |
| Mega-modules | `projectGalleryEngine.ts` (~1816), `ArchiveInfiniteWorld.tsx` (~1694), `GraphPosterGallery.tsx` (~989), `SiteHeader.tsx` (~838) |
| GSAP ubiquity | Preloader, archive, graph, work, shop, chrome, info — high parse/eval + animation cost |
| Fonts | System Helvetica stack (good for bytes); no `next/font` (intentional) |

**Impact (potential):** Elevated TBT / INP on mid mobile; LCP may be image-bound on `/` despite good caching.

**Do not rewrite blindly** — split and lazy-load first; measure with `perf:load`.

### B. CSS scale (verified)

- `globals.css` ~6409 lines mixing design tokens, chrome, archive, graph, shop, dock.
- Tailwind v4 present but much styling is bespoke.

**Impact (potential):** Dev/HMR cost, hard ownership boundaries, accidental specificity conflicts (recent sound-toggle label issue was a symptom class).

### C. Image optimization disabled (verified trade-off)

| Existing | Problem | Notes |
|---|---|---|
| `images.unoptimized: true` | No automatic AVIF/WebP negotiation via `/_next/image` | Formats still listed in config but unused while unoptimized |
| Sources up to ~1.7 MB called out in config comments | Mobile bytes | Mitigated by `/derived` pipeline — **verify** coverage for LCP candidates |

**Status:** Correct defensive choice given Vercel quota history. Re-enable only with billing/quota proof + fallback (`ImageOptimizerFallback` already exists).

### D. React Compiler unused (verified)

- `babel-plugin-react-compiler` is in `devDependencies`.
- **Not** enabled in `next.config.ts`.

**Impact:** Dead weight / false confidence; enabling may reduce manual memo needs but needs regression pass on GSAP-heavy trees.

### E. Dependency freshness (verified via `npm outdated`)

| Package | Current | Latest (registry) | Notes |
|---|---|---|---|
| `next` / `eslint-config-next` | 16.2.2 | 16.5.3 | Patch/minor — read migration notes in bundled docs |
| `react` / `react-dom` | 19.2.4 | 19.3.1 | Minor |
| `sharp` | 0.34.5 | 0.35.6 | 0.35 removes install script (nicer with `allowScripts`) |
| `gsap` | 3.14.2 | 3.15.1 | Minor |
| `tailwindcss` | 4.2.2 | 4.3.5 | Minor |
| `typescript` | 5.9.3 | 7.x latest tag | **Do not jump majors** without plan; “Latest” here is misleading for app stability |
| `@types/node` | 20.x | 26.x latest | Keep aligned with runtime Node 22 |

Node host **v22.0.0** is behind current 22 LTS patches — affects npm 12 tooling.

### F. Security / reliability (verified + potential)

| Item | Severity | Notes |
|---|---|---|
| Journal password hash + salt in source | Medium (verified) | Offline-attackable if repo leaks; acceptable for low-sensitivity journal but prefer env-stored secrets |
| No middleware | Info | Fine without auth edge needs; shop gate is page-level |
| No automated unit/e2e beyond perf lab | Medium (verified) | Regressions rely on manual + optional `perf:*` |
| Blob token in `.env.local` | OK if gitignored | Confirmed `.env*` ignored |

### G. Shop / third-party embed (verified)

- INPRNT script embed + editorial chapters.
- Third-party JS on `/shop` when launched — isolate (already route-scoped).
- Still unfinished publicly (`SHOP_LAUNCHED = false`).

### H. DX / ops (verified)

- Vercel CLI missing.
- Figma/Vercel MCP plugins cached but **not connected** in this agent session.
- README still mostly create-next-app boilerplate (low trust for onboarding).

---

## 4. Performance bottlenecks (prioritized)

| Priority | Area | Verified / Potential | Evidence | First measurement |
|---|---|---|---|---|
| P0 | Home archive LCP + intro JS | Potential | Large client world + many images; preloader | `npm run build && next start` + `perf:load` / `perf:intro` |
| P0 | Mobile INP on archive/graph drag | Potential | GSAP + pointer handlers in large components | `perf:flows` + Browser CDP Performance |
| P1 | Project gallery engine cost | Potential | 1.8k-line engine always in client graph for work routes | Route-level code splitting audit |
| P1 | Unoptimized full-res paths | Potential | If any LCP still hits `/assets` originals | Network panel on cold mobile |
| P2 | Global CSS parse | Potential | 6k+ lines on every route | Coverage / unused CSS later |
| P2 | Audio assets (~3.5 MB) | Verified size | Lazy until opt-in (good) | Confirm no eager preload |

**Targets (aspirational — not claimed):** LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 on throttled mobile lab + field when instrumented.

---

## 5. Recommended improvements

Each item: situation → problem → solution → benefit → downside → complexity → necessity.

### R1. Establish a measured baseline

- **Situation:** Perf scripts exist; this audit did not run them.
- **Problem:** Cannot prioritize without numbers.
- **Solution:** Run `perf:load` + `perf:intro` on production build; store results under a dated `docs/perf/` or CI artifact.
- **Benefit:** Turns “potential” into verified.
- **Downside:** Time / flaky lab variance.
- **Complexity:** Low.
- **Necessity:** **Required** before major refactors.

### R2. Route-level / experience-level code splitting

- **Situation:** Heavy experiences imported eagerly into route client trees.
- **Problem:** Users pay for archive engine on routes that do not need it (and vice versa).
- **Solution:** Dynamic `import()` for lightbox/archive world/graph gallery where SSR HTML is not required; keep RSC shells thin.
- **Benefit:** Lower initial JS; better INP/LCP contention.
- **Downside:** Risk of loading waterfalls / layout flash — needs careful placeholders.
- **Complexity:** Medium.
- **Necessity:** **High** if lab shows long tasks > 50–100 ms on load.

### R3. Keep image pipeline; optionally graduate formats

- **Situation:** Unoptimized + derivatives.
- **Problem:** Bytes still matter on cellular.
- **Solution:** Extend generators to emit AVIF/WebP siblings + `<picture>` or `getImageProps` sources; keep Vercel optimizer off until quota is safe.
- **Benefit:** Smaller LCP without 402 risk.
- **Downside:** More disk / build time.
- **Complexity:** Medium.
- **Necessity:** Optional → High if LCP is image-byte bound.

### R4. Re-enable Vercel Image Optimization only with guardrails

- **Situation:** Disabled after payment errors.
- **Problem:** Misses automatic resizing CDN.
- **Solution:** Confirm plan/quota; enable per-path; keep `ImageOptimizerFallback`.
- **Benefit:** Simpler responsive delivery.
- **Downside:** Cost / broken images if quota trips again.
- **Complexity:** Low–medium.
- **Necessity:** **Optional**.

### R5. Wire or remove React Compiler

- **Situation:** Plugin installed, unused.
- **Problem:** Noise; missed automatic memoization opportunity.
- **Solution:** Enable via Next docs **or** remove dependency.
- **Benefit:** Clarity + possible render savings.
- **Downside:** Compiler edge cases with imperative GSAP refs.
- **Complexity:** Medium (if enable); Low (if remove).
- **Necessity:** Optional (decide consciously).

### R6. Dependency hygiene (safe minors)

- **Situation:** Next 16.2 → 16.5, GSAP/Tailwind/sharp minors available.
- **Problem:** Missing fixes/perf.
- **Solution:** Upgrade Next with bundled migration guides; bump sharp to 0.35+ (no install script); patch GSAP/Tailwind.
- **Benefit:** Security/bugfixes; simpler `allowScripts`.
- **Downside:** Regression risk on motion/image.
- **Complexity:** Medium for Next; Low for sharp/tailwind.
- **Necessity:** Recommended (not emergency).

### R7. Node / npm toolchain

- **Situation:** Node 22.0.0; npm 10.5.1; npm 12 features used in ecosystem.
- **Problem:** Engine warnings; weaker install-script UX.
- **Solution:** Upgrade Node to current 22.x LTS patch; optionally npm 11+.
- **Benefit:** Tooling parity.
- **Downside:** Local env churn.
- **Complexity:** Low.
- **Necessity:** Recommended for DX.

### R8. CSS modularization

- **Situation:** Monolithic `globals.css`.
- **Problem:** Conflict surface (chrome/shop/sound).
- **Solution:** Split by domain (`chrome.css`, `archive.css`, `graph.css`, `shop.css`) imported from `globals.css`; keep tokens central.
- **Benefit:** Safer edits; clearer ownership.
- **Downside:** Import order care.
- **Complexity:** Medium.
- **Necessity:** Optional but valuable before more shop work.

### R9. Journal secret hardening

- **Situation:** Hash/salt in repo.
- **Problem:** Source disclosure reduces gate strength.
- **Solution:** Move salt/hash (or pepper) to env; rotate password.
- **Benefit:** Better secrecy.
- **Downside:** Env setup for preview/prod.
- **Complexity:** Low.
- **Necessity:** Recommended.

### R10. Connect Figma + Vercel MCP; install Vercel CLI

- **Situation:** Plugins cached; CLI missing; MCP not in session.
- **Problem:** Slower design/deploy loops.
- **Solution:** OAuth Connect + `npm i -g vercel`.
- **Benefit:** Matches toolkit recommendations.
- **Downside:** Auth friction.
- **Complexity:** Low.
- **Necessity:** Optional DX.

### R11. Shop launch readiness

- **Situation:** Feature-complete-ish; gated.
- **Problem:** Third-party embed + UX polish unfinished.
- **Solution:** Finish INPRNT UX; set `SHOP_LAUNCHED`; verify SEO/nav.
- **Benefit:** Revenue surface.
- **Downside:** Embed performance on mobile.
- **Complexity:** Product-dependent.
- **Necessity:** Product decision.

### R12. Testing layer

- **Situation:** Perf lab only.
- **Problem:** No smoke tests for nav/locale/journal unlock.
- **Solution:** Thin Playwright smoke beside `perf:flows`.
- **Benefit:** Safer refactors.
- **Downside:** Maintenance.
- **Complexity:** Medium.
- **Necessity:** Optional → Recommended before large splits.

---

## 6. Technical risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Re-enabling image optimizer without quota | Medium | High (broken images) | Keep fallback; feature-flag |
| Aggressive code-splitting of GSAP trees | Medium | Medium (flicker) | Preserve chrome continuity; test handoff keys |
| Next minor upgrade motion regressions | Medium | Medium | `perf:flows` + visual browser pass |
| Shop embed blocking main thread | Medium | Medium | Defer script; isolate route |
| Monolith CSS merge conflicts | High (observed) | Low–Medium | Split files; smaller PRs |

---

## 7. Prioritised implementation plan

### Phase 0 — Measure (1–2 days) — **do first**

1. Production build locally; run `perf:load`, `perf:intro`, sample `perf:flows`.
2. Record LCP element, transfer size, long tasks per route.
3. Optionally enable Vercel Analytics/Speed Insights field view if not already sufficient.

**Exit:** Baseline table in `docs/perf/YYYY-MM-DD.md`.

### Phase 1 — High ROI, low regret (3–7 days)

1. R7 Node patch upgrade (local/CI).
2. R6 sharp → 0.35.x; refresh `allowScripts`.
3. R9 journal secrets to env.
4. R10 Vercel CLI + MCP connect (DX).
5. Dynamic import candidates identified from Phase 0 (only where measured).

### Phase 2 — Performance structure (1–2 weeks)

1. R2 split archive/graph/work engines behind dynamic boundaries.
2. R3 AVIF/WebP in asset pipeline for LCP set.
3. R8 CSS domain split while editing shop/chrome.
4. R12 smoke tests for nav + journal + lightbox open/close.

### Phase 3 — Optional modernization

1. R5 React Compiler decision.
2. R4 Image Optimization reconsideration.
3. R6 Next 16.5.x after reading bundled upgrade docs.
4. R11 Shop public launch.

**Explicit non-goals for now:** Full rewrite, new CSS framework, new state library, Edge runtime revival, adding a database.

---

## 8. Outdated vs modern alternatives (research posture)

| Area | Current | Modern alternative | Recommendation |
|---|---|---|---|
| Framework | Next 16 App Router | Stay on Next 16.x | Upgrade within 16.x using **official bundled docs**, not blog nostalgia |
| Images | Unoptimized + derivatives | Vercel IO **or** prebuilt AVIF/WebP | Prefer **prebuilt modern formats** until IO quota is trusted |
| Motion | GSAP | CSS / WAAPI / Motion One | **Keep GSAP** where timelines justify cost; don’t replace wholesale |
| CSS | Tailwind 4 + globals | Same | **Keep**; modularize files |
| Data | File manifests | CMS/DB | **Keep** — correct for this site scale |
| i18n | Client dictionary | next-intl / RSC locale segments | Optional later; current approach fits art-directed site |
| Testing | Perf Playwright | + smoke e2e | Extend existing Playwright, don’t add Jest unless unit logic grows |

Official sources to consult before upgrades:

- `node_modules/next/dist/docs/` (project rule)
- https://nextjs.org/docs
- https://react.dev
- https://tailwindcss.com/docs
- https://sharp.pixelplumbing.com
- https://greensock.com/docs/

---

## 9. Summary verdict

skmng.co is a **sophisticated, motion-led App Router portfolio** with a mature asset pipeline and intentional Vercel constraints — not a naive CRUD app. The largest engineering risks are **client JS / main-thread cost**, **unmeasured CWV**, and **operational gaps** (CLI/MCP), not missing frameworks.

**Next step:** Phase 0 measurement, then only the R-items justified by data. No architectural migration should start without that baseline.

---

## 10. Implementation status (2026-12-18)

Executed against this audit without redesign. Baseline: [`docs/perf/2026-12-18.md`](./perf/2026-12-18.md).

| Item | Status | Notes |
|---|---|---|
| Phase 0 lab baseline | Done | Chromium `perf:load` on home / project / info |
| R6 deps | Done | Next **16.5.3**, React **19.3.1**, GSAP **3.15.1**, sharp **0.35.6**; Tailwind pinned **~4.2.2** (4.3.x breaks build via ESM `magic-string` on Node 22.0.0) |
| R9 journal secrets | Done | `JOURNAL_PASSWORD_*` env with legacy fallback; `.env.example` |
| R10 Vercel CLI | Done | `vercel` in devDependencies (`npx vercel`) |
| R10 MCP connect | Deferred | Requires user OAuth in Cursor |
| R5 React Compiler | Done | `reactCompiler` in `next.config.ts` (disable with `REACT_COMPILER=0`) |
| R2 dynamic experiences | Done | Archive / graph / work heavy children via `next/dynamic` |
| R8 CSS domain split | Done | `src/app/styles/{archive,mobile-nav,project,graph,book-popup,shop}.css` imported from `globals.css` |
| R3 AVIF/WebP pipeline | Done | `generate-archive-grid.mjs` writes JPEG+WebP+AVIF; archive cards use `<picture>` with JPEG fallback |
| R12 smoke | Done | `npm run test:smoke` |
| R4 Image Optimization | Gated | `NEXT_PUBLIC_VERCEL_IMAGE_OPTIMIZATION=1` to opt in; **default remains off** |
| R7 Node patch | Deferred | Host still Node **22.0.0** — upgrade local/CI Node separately |
| R11 Shop public launch | Deferred | `SHOP_LAUNCHED` still `false` (product decision) |

---

*Companion document: [`ENGINEERING_TOOLKIT.md`](./ENGINEERING_TOOLKIT.md).*
