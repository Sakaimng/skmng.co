# SKMNG.CO

Photography and graphic-design portfolio for [skmng.co](https://skmng.co), by Kai Ming Wong (WONG KAI MING).

## Stack

- Next.js 16 App Router, React 19, Tailwind CSS 4, GSAP
- English URLs are unprefixed; Japanese is crawlable under `/ja`
- 繁體中文, 한국어, and Français switch client-side
- Images stay unoptimised (`images.unoptimized`) and cold visits use AVIF/WebP files in `public/derived/`

## Local development

```bash
npm install
npm run dev
```

The dev server binds to `127.0.0.1`. Port 3000 is the default; use another port if it is already taken.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Generate manifests, then `next build` |
| `npm start` | Production server |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Type-check |
| `npm run test:smoke` | Playwright smoke against a running production server |

## Deployment

Vercel functions are pinned to Tokyo (`hnd1`) in `vercel.json`. Master archives (`raw-assets/`, `raw-graph/`) and `BLOGS/` stay in git and are excluded from the Vercel upload via `.vercelignore`.

Do not re-enable Vercel Image Optimisation unless quota and billing are confirmed healthy (`NEXT_PUBLIC_VERCEL_IMAGE_OPTIMIZATION=1`).
