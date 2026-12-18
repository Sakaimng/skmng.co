# Engineering Toolkit

**Project:** skmng.co (`SKMNG.CO`)  
**Audited:** 2026-12-18  
**Scope:** Tools verified as installed, configured, connected, or unavailable in this Cursor agent session. No secrets are recorded here.

Update this file when tooling changes (new MCP plugins, CLI installs, auth state).

---

## Availability legend

| Status | Meaning |
|---|---|
| **Connected** | Invokable in this session (schema discoverable; calls succeed or only need per-call approval). |
| **Installed** | Present on disk (plugin cache / extension / npm) but not exposed as a live namespace this session. |
| **Configured** | Project or user config exists (e.g. `.vercel/project.json`) but CLI/MCP may still be missing. |
| **Unavailable** | Not installed, not authenticated, or not usable without user action. |

---

## 1. Runtime & project toolchain

| Tool | Availability | Capabilities | Best use cases | Invocation | Limitations | Dependencies |
|---|---|---|---|---|---|---|
| **Node.js** | Connected | Runtime for Next, scripts, agents | Builds, local scripts | `node` / `npm` in shell | Host reports **v22.0.0** (below npm 12 engine floor `^22.22.2`) | System Node |
| **npm** | Connected | Install, scripts, rebuild | Dep management | `npm` (v10.5.1 in PATH) | Newer `allowScripts` / `approve-scripts` need npm 11–12 | `package.json`, `allowScripts` |
| **Next.js 16.2.2** | Connected | App Router, Turbopack dev, image API | Site framework | `npm run dev` / `build` | Agent must read `node_modules/next/dist/docs/` (see `AGENTS.md`) | Node 22+ recommended |
| **React 19.2.4** | Connected | RSC + client components | UI | App Router conventions | Heavy client surface (~49 `"use client"` modules) | Next 16 |
| **TypeScript (strict)** | Connected | Typecheck | Correctness | `npx tsc --noEmit` | `scripts/` excluded from `tsconfig` | `tsconfig.json` |
| **ESLint (next/core-web-vitals + TS)** | Connected | Lint | PR hygiene | `npm run lint` | No custom perf rules beyond Next defaults | `eslint.config.mjs` |
| **Tailwind CSS v4 + PostCSS** | Connected | Utility CSS | Layout chrome | `@import` / classes in `globals.css` | Large hand-written CSS still dominates (~6.4k lines) | `@tailwindcss/postcss` |
| **GSAP 3.14.2** | Connected | Timeline animation | Preloader, galleries, chrome | Import from `gsap` / plugins | Bundle + main-thread cost; must clean up | Optional ScrollTrigger on shop |
| **sharp 0.34.5** | Connected | Asset pipeline / Next image helper | `optimize-assets`, manifests | npm scripts | Install script gated by `allowScripts`; **0.35+** drops install script | `allowScripts` entry |
| **playwright-core 1.65.2** | Connected | Lab perf / multi-engine | `npm run perf:*` | Needs browsers via `perf:install` | Lab metrics ≠ field RUM; not a full e2e suite | Chrome channel / FF / WebKit |
| **Vercel project link** | Configured | Deploy target `skmng.co` | Production host | Dashboard / deploy scripts | **Vercel CLI not installed** in this environment | `.vercel/project.json` |
| **@vercel/analytics** | Connected | Web analytics | Production usage | Root layout | Not a substitute for Core Web Vitals RUM | Production deploy |

### Project scripts (high signal)

| Script | Purpose |
|---|---|
| `dev` / `dev:next` | Local Turbopack on `127.0.0.1:3000` |
| `predev` / `optimize:assets` / `assets:*` | Bake archive grid, graph, work manifests |
| `build` | Manifest generation + `next build` |
| `deploy` / `deploy:preview` | Custom deploy wrapper (`scripts/deploy.mjs`) |
| `perf:load` / `responsive` / `flows` / `intro` | Playwright lab audits vs `next start` |

---

## 2. Cursor native agent tools (`cursor` namespace)

| Tool | Availability | Capabilities | Best use cases | Invocation | Limitations |
|---|---|---|---|---|---|
| **Shell** | Connected | Commands, git, builds | Investigation, scripts | Built-in Shell tool | Sandbox may rewrite npm cache env (`cache` / `devdir` warnings) |
| **Read / Write / StrReplace / Grep / Glob** | Connected | Code & asset IO | Implementation | Built-in file tools | Respect `.cursorignore` / secrets |
| **AwaitShell** | Connected | Background job wait | Long builds | `cursor` namespace | — |
| **ReadLints** | Connected | IDE diagnostics | Post-edit check | After TSX edits | Not a full `tsc` |
| **TodoWrite / CreateGoal / UpdateGoal** | Connected | Task tracking | Multi-step work | Explicit goals only when requested | — |
| **Task** | Connected | Spawn subagents | Explore, CI, Bugbot, security, deploy, perf | `Task` + `subagent_type` | Model slug restrictions apply |
| **WebSearch / WebFetch / XSearch** | Connected | Live docs & discussion | Technology selection | Prefer official docs | Fetch may fail on some sites |
| **GenerateImage / GenerateVideo** | Connected | Media generation | Only when user asks | Explicit user request | Not for routine UI work |
| **SwitchMode** | Connected | Plan vs Agent | Ambiguous architecture | Proactive when trade-offs are large | — |
| **FetchMcpResource** | Connected | MCP resources | Rare | Needs live MCP | — |

### Available subagent types (via Task)

| Subagent | Best for | Notes |
|---|---|---|
| `explore` / `generalPurpose` | Codebase search | Prefer for wide scans |
| `ci-investigator` | Failing PR checks | Single check focus |
| `bugbot` / `security-review` | Review of local diffs | Only when user asks |
| `deployment-expert` | Vercel deploy / env / domains | Needs Vercel access |
| `performance-optimizer` | CWV / caching / images | Pair with `perf:*` scripts |
| `ai-architect` | AI SDK / agents on Vercel | Not primary for this marketing site |
| `best-of-n-runner` | Isolated experiments | Separate worktrees |
| `cursor-guide` | Cursor product how-to | — |

---

## 3. Browser & desktop automation

| Tool | Availability | Capabilities | Best use cases | Invocation | Limitations | Dependencies |
|---|---|---|---|---|---|---|
| **cursor-ide-browser** | Connected (`ready`) | Navigate, snapshot, click, type, screenshot, CDP | Visual QA, a11y tree, local `127.0.0.1` verification | Lock → act → unlock | No iframe internals; CDP `Input.*` denied | Local or public URL |
| **cursor-computer-use** | Connected (`ready`) | macOS app AX + screenshots | Native app UI (Figma desktop, etc.) | App-scoped targets preferred | Fixed 1280×800 canvas; screen-scope needs escalation | Accessibility / Screen Recording as needed |
| **Project Playwright lab** | Installed | Multi-engine CWV proxies | Regression of load/responsive/flows | `npm run perf:*` against `next start` | Emulated; not field data | `playwright-core` browsers |

---

## 4. Cursor plugins (cached) — MCP connectors

Plugins exist under `~/.cursor/plugins/cache/cursor-public/`. In **this** agent session, `GetDynamicTools` did **not** expose `plugin-*` namespaces (search returned no matches). Treat them as **Installed / not connected here** until authenticated and attached to the session.

| Tool | Availability | Capabilities | Best use cases | Invocation | Limitations | Dependencies |
|---|---|---|---|---|---|---|
| **Figma MCP** | Installed (cache + skills) | Design context, write to canvas, Code Connect | Design → code, shop/UI from Figma | Plugin MCP `https://mcp.figma.com/mcp` + skills under plugin cache | Needs OAuth Connect in Cursor Settings → Tools & MCP | Figma account; org approval possible |
| **Vercel MCP** | Installed | Deployments, logs, project ops | Prod investigation | `https://mcp.vercel.com` | Needs auth; CLI also missing | Vercel team access |
| **Gmail MCP** | Installed | Mail via Google MCP | Not needed for site builds | Google MCP URL | Auth + least privilege | Google account |
| **Google Calendar MCP** | Installed | Calendar | Ops scheduling only | Google MCP URL | Auth | Google account |
| **Google Drive MCP** | Installed | Drive files | Asset ingest if authorized | Cursor REST MCP URL | Auth; not for secrets | Google account |

### Figma skills (on disk; usable when agent skills load)

Examples: `figma-use`, `figma-design-to-code`, `figma-generate-design`, `figma-code-connect`, FigJam / Slides / shaders / library generators. **Always load the relevant `SKILL.md` before calling Figma MCP tools.**

### Vercel / marketplace skills

Many Vercel skills are available under plugin/skills caches (AI SDK, env vars, deployments, Next cache components, etc.). Prefer them when the task is Vercel- or Next-specific; still verify against `node_modules/next/dist/docs/`.

---

## 5. Git hosts & IDE extensions

| Tool | Availability | Capabilities | Best use cases | Invocation | Limitations |
|---|---|---|---|---|---|
| **Git + GitHub (`gh`)** | Connected (user rule) | PRs, checks, releases | Ship via GitHub | Shell `gh` / `git` | This workspace is a GitHub clone; Origin MCP is separate |
| **cursor-origin MCP** | Connected (`ready`) | Origin-hosted repos, PRs, checks | Only Origin-hosted remotes | Origin owner/name — **not** GitHub owner/repo | Invisible for pure GitHub remotes |
| **VS Code/Cursor extensions** | Installed | Claude Code, Remote SSH, GitHub Actions, PR, ChatGPT, Codex Audio | Editor productivity | Extensions UI | Not agent tools |

---

## 6. Project AI / agent rules

| Asset | Availability | Role |
|---|---|---|
| `AGENTS.md` / `CLAUDE.md` | Present | Force reading Next bundled docs before coding |
| Parent `skmng.co/AGENTS.md` | Workspace rule | Same Next-agent note |
| `.claude/` | Present | Claude-local config (not audited in depth) |
| `.vscode/` | Present | Editor + Tailwind v4 at-rule hints |
| Cursor user skills | Available to agent | create-rule, create-skill, Vercel/Figma/Google Drive skills, etc. |

---

## 7. Recommended tool combinations

| Task | Primary | Secondary | Fallback |
|---|---|---|---|
| Implement UI from design | Figma MCP + `figma-design-to-code` skill | Browser snapshot | Screenshots / manual specs |
| Fix visual / motion bug | Browser MCP + CDP metrics | Computer Use (if native) | Playwright `perf:flows` |
| Performance regression | `npm run perf:load` (+ engines) | Browser Performance CDP | Vercel analytics / Speed Insights (if enabled) |
| Deploy / env / logs | Vercel MCP (when connected) | `scripts/deploy.mjs` | Dashboard; install `vercel` CLI |
| Dependency / security review | `npm outdated`, advisory | `security-review` subagent | Manual review |
| Architecture exploration | `explore` / `generalPurpose` Task | Grep/Glob | — |
| Docs / API currency | WebSearch + official docs fetch | `node_modules/next/dist/docs/` | — |

---

## 8. Overlaps & conflicts

- **Browser MCP vs Playwright:** Browser = interactive agent QA; Playwright = repeatable lab suite. Prefer Playwright for regressions, Browser for one-off visual checks.
- **Vercel MCP vs deploy script vs CLI:** Script is project-native; CLI unlocks `env pull` / logs locally (currently missing); MCP needs auth.
- **Origin MCP vs GitHub `gh`:** Use `gh` for this GitHub repo; Origin tools will not see it unless mirrored to Origin.
- **next/image vs unoptimized:** Config intentionally bypasses Vercel Image Optimization (402 history). Do not “fix” by re-enabling without quota confirmation.

---

## 9. Security considerations

- Never paste tokens from `.env.local` into docs or chat logs.
- Journal gate uses server crypto + cookie (`journalGate.server.ts`); treat password material as sensitive even when hashed.
- `allowScripts` pins install scripts for `sharp`, `esbuild`, `unrs-resolver` — review on version bumps.
- Do not run destructive Vercel/GitHub operations without explicit user approval.
- MCP OAuth: authenticate one server at a time via `mcp_auth` when a namespace reports `needsAuth`.

---

## 10. Gaps to close (tooling)

1. ~~Install **Vercel CLI**~~ — shipped as `vercel` devDependency (`npx vercel`). Global install still optional.
2. **Connect Figma + Vercel MCP** in Cursor Settings → Tools & MCP (OAuth) so `plugin-*` namespaces appear — **user action**.
3. Upgrade **Node** from 22.0.0 to a current 22.x LTS patch (Tailwind 4.3+ / tooling engines expect ≥22.12).
4. ~~React Compiler~~ — enabled in `next.config.ts` (`REACT_COMPILER=0` to disable).
5. ~~Smoke e2e~~ — `npm run test:smoke` beside `perf:*`.

See also [`ARCHITECTURE_AUDIT.md` §10](./ARCHITECTURE_AUDIT.md) for the 2026-12-18 implementation matrix.

---

*Last verified against live `GetDynamicTools` catalog and local filesystem on 2026-12-18.*
