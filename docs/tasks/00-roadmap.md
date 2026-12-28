# Master Build Roadmap — Shining Tactics

Ordered execution checklists. Tasks are checked off (`[x]`) as each phase is verified against TypeScript, pure-function unit tests, and build checks.

| Phase | Checklist File | Goal | Status |
| :--- | :--- | :--- | :--- |
| **01** | [`01-scaffold-and-schemas.md`](./01-scaffold-and-schemas.md) | Repo scaffold, libraries, PixelLab proxy, Zod schemas, starter JSON (6 chars + map), pure engine core, live Phaser preview & progress UI | Done (10/10) |
| **02** | [`02-vertical-slice-battle.md`](./02-vertical-slice-battle.md) | Playable Ch.1 battle (weighted A* movement, 4-icon menu, Knight Charge, Frost Bolt ice/melt, Reactions, diagonal Battle Cutscene, Enemy AI) | Done (12/12) |
| **03** | [`03-towns-hq-and-saves.md`](./03-towns-hq-and-saves.md) | Oakhaven Town, walkable *Suikoden* HQ Hall & Lounge + Recruit Celebration, Branching Promotions, World Map + Fast Travel, Hybrid Shop/Forge, Howler Audio, Priest Saves | Done (11/11) |
| **04** | [`04-minimalist-workbench.md`](./04-minimalist-workbench.md) | Official UI Stylesheet (`ui-kit.css`), strict ID Registry, Zustand+Zundo undo/redo, 6-card Workbench Hub (`Campaign`, `Maps`, `Towns/HQ`, `Characters`, `Rules + VFX Timeline`, `Assets · PixelLab Studio`) | Done (8/8) |
| **05** | [`05-publish-pipeline.md`](./05-publish-pipeline.md) | Zod pre-build validator, `build:game` stripping editor/staging/drafts/keys, GitHub Pages / Cloudflare Pages / itch.io deploy for Act 1 Ch.1 demo | In Progress (5/6 — awaiting repo push) |
| **06** | [`06-no-code-workbench.md`](./06-no-code-workbench.md) | Everything the Workbench edits is what the game plays: towns, campaign order, story events, enemy behaviour | In Progress |

## Standing Rules (Always Enforced)
- **Data-Driven & Open-Closed:** Disciplines, skills, tiles, AI profiles, and triggers live in JSON—no hardcoded map/character checks in the core engine.
- **Libraries Over Custom Code:** Phaser 3.90, Koota ECS, Zod, XState, mitt, Zustand + Zundo, Howler, `easystarjs`, `idb-keyval`.
- **Lean Testing:** Unit test pure functions only + quick integration smoke tests.
- **Art Style Contract:** `64×64 Updated Genesis (HD-2D)` (`960×540` target, `64×64` tiles/sprites, `128×128` cutscenes, `96×96` portraits, `32×32` icons, `pixelArt: true`, locked Global Style Prompt Anchor in `src/game/artStyleConfig.ts`). Current procedural prototype runs at `480×270` until HD-2D art swaps in.
- **Stream-Safe Secrets:** `PIXELLAB_API_KEY` lives exclusively in gitignored `.env.local` behind Vite's dev-only `/api/pixellab/*` proxy.
- **Minimalist Workbench UX:** Strictly 1–2 focused actions per screen with breadcrumb drill-down.
