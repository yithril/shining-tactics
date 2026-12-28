# Phase 05 — Dev-to-Prod Validation & GitHub / Cloudflare Pages Publish

- [x] Add Zod pre-build validation CLI (`npm run validate:data`) checking all `src/data/*.json` files, asset references, and dialogue line limits (`3 × 34 chars`)
- [x] Configure `VITE_BUILD_TARGET=game` build entry (`src/PlayerApp.tsx` + `npm run build:game`, relative `./` base) stripping Workbench UI, `assets/staging/`, `draft` Acts/Chapters, and dev proxies
- [x] Add Workbench `Publish` screen wired to release scope toggle (`Act 1 Demo` vs `All Ready Acts`) and live `build:game` validation runner
- [x] Verify zero secrets or `PIXELLAB_API_KEY` strings exist in production `dist/` output
- [x] Add **GitHub Pages** Actions workflow (`.github/workflows/deploy-pages.yml`), **Cloudflare Pages** instructions (`npm run build:game` → `dist`), and **itch.io** zip script (`npm run zip:itch`)
- [ ] Push to GitHub `main`, enable Pages (`Source: GitHub Actions`) or Cloudflare Pages, and verify **Act 1, Chapter 1** demo + IndexedDB Priest saves persist live
