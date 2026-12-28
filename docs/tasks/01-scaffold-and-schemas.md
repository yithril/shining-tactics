# Phase 01 — Scaffold, Schemas & Starter Cast

- [x] Initialize git repository, `.gitignore`, `.env.example`, `tsconfig.json`, and `vite.config.ts`
- [x] Install core libraries (`phaser@3.90.0`, `koota`, `zod`, `xstate`, `mitt`, `zustand`, `zundo`, `howler`, `idb-keyval`, `easystarjs`, `react`, `vitest`)
- [x] Add stream-safe dev-only `/api/pixellab/*` proxy in `vite.config.ts` (key never bundled or leaked)
- [x] Define Zod schemas in `src/schemas/gameSchemas.ts` for Disciplines, Combo Titles, Skills, Tiles, Characters, Battle Maps, World Map Portals, and Campaign
- [x] Author starter JSON data (`disciplines.json`, `combo-titles.json`, `skills.json`, `tiles.json`, `characters.json`, `maps/ch1_frozen_bridge.json`)
- [x] Create 6 starter characters for the initial battle (3 heroes: Kael, Lyra, Toren; 3 enemies: General Varn, Goblin Raider, Goblin Shaman)
- [x] Implement pure simulation layer (`disciplines.ts`, `tiles.ts`, `combat.ts`, `battleMachine.ts`, `events.ts`, `world.ts`) with zero Phaser imports
- [x] Add lean pure-function Vitest unit tests + 1 Zod/Koota/XState integration smoke test (6/6 passing)
- [x] Build live Phaser 3.90 `BattlePreviewScene` (`480×270`, `32×32` tiles, clickable unit inspection, idle bob) and Build Progress dashboard in `src/App.tsx`
- [x] Pass `tsc --noEmit`, `vitest run`, and `vite build`, then start local dev server on `http://localhost:5173`
