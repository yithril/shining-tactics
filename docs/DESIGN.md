# Shining Tactics — Design & Architecture Spec

Mirrored from the finalized design session (`game_design_doc.md`). See [`docs/tasks/00-roadmap.md`](./tasks/00-roadmap.md) for ordered build progress.

## Locked Stack
- **Renderer / Input:** Phaser 3.90 (`960×540` HD-2D target, `pixelArt: true`, `antialias: false`, `roundPixels: true`, `64×64` tiles, Mouse + Keyboard + Gamepad; current procedural prototype slice runs at `480×270` until `64×64` PixelLab sprites swap in)
- **ECS:** Koota (`^0.5.0`)
- **Schemas / Validation:** Zod (`^3.24.0`)
- **FSM / Event Bus:** XState (`^5.19.2`) + `mitt` (`^3.0.1`)
- **Workbench UI & Undo/Redo:** React 19 + Vite + Zustand + Zundo
- **Choreography:** Data-driven **Action / VFX Sequence Timeline** (JSON step list per skill: `windup`, `dash`, `vfx`, `sfx`, `hit_flash`, `damage`, `shake`)
- **Pathfinding / Audio / Saves:** `easystarjs` + `howler` + `idb-keyval` (IndexedDB)
- **Testing:** Vitest (pure-function unit tests + quick integration smoke tests)
- **Hosting:** GitHub + **GitHub Pages** (`.github/workflows/deploy-pages.yml`) / **Cloudflare Pages** static deployment (plus `dist-itch/` zip export for **itch.io** demos; `Act 1, Ch.1` target)

## Core Combat & RPG Pillars
- Classic *Shining Force* stats (`HP`, `MP`, `ATT`, `DEF`, `AGI`, `MOV`), randomized growth, `Hit`/`Dodge`/`Crit`/`Double-Attack`, and weapon ranges.
- **Victory, Defeat & `Egress`:** Leader-fall defeat + rout-all default victory, **per-battle alternate win conditions** in map JSON, and retreat via **`Egress` spell** or **escape tile** (keeps XP & loot; encounter resets/respawns enemies on return).
- **Hybrid Shop & HQ Economy (Deferred to Phase 3):** Baseline buy/sell shops in towns + weapon upgrades & unique services at HQ (no foraging/gathering).
- **Custom Recruitment System (Deferred to Phase 3):** *Persona*-style leader bond thresholds + timing windows + mutually exclusive **rival conflicts** (modeled cleanly with Koota Relations and our pure JSON condition evaluator).
- Flat 4-way grid, speed-based turns, 4-icon square menus, diagonal zoomed battle cutscenes (orchestrated timing via Action/VFX Sequencer later), and hopping active turn cursor (cursor locks on active unit -> move freely -> confirm button opens 4-icon menu).
- **Strict Unit Collision & Path Validation (Post-Demo Polish):** Characters cannot walk through *any* occupied tile (allies or enemies), and kinetic skills like `Lance Charge` must validate every intervening tile so units cannot charge over impassable terrain like water.
- Dynamic transformable terrain (e.g., `water` + `ice` → `frozen_ice` for 3 turns; revert triggers `swept` or `instant_death` hazard).
- Universal Reactions (1 per turn cycle across all classes, still checking MP/resource cost).
- Modular Disciplines (2 base + 3rd on Promotion, shared character level, dynamic combo titles). **Skills/Attacks are decoupled** in a standalone library (`skills.json`) and attached to Disciplines via `{ level, skillId }` unlock tables.
- Overworld **World Map** with unique **`mapId`s** across every map, walkable **entrance portals** (`targetMapId` + spawn coords), and **fast travel** between unlocked locations.
- Free-roaming towns (with NPCs, **pushable wooden crates, floor switches, and treasure chests**), Priest saving/reviving/promoting (IndexedDB), toggleable Permadeath, **12-unit Force cap (`1 Leader + max 11 allies`, Leave/Dismiss support)**, and *Suikoden*-style expandable HQ.

## Pixel Art Style Contract — 64×64 Updated Genesis (HD-2D, Locked)
- Virtual Resolution: `960×540` (16:9, exact `2×` integer scale to 1080p / `4×` to 4K; `pixelArt: true`, `antialias: false`, `roundPixels: true`; current procedural slice runs on `480×270` until `64×64` sprites swap in)
- Map / Town Tiles: `64×64` px
- Overworld / Map Sprites: `64×64` px (tall sprites up to `64×96`), 4-directional with classic *Shining Force* 2-frame **march-in-place idle motion** on the battlefield
- Battle Cutscene Sprites: `128×128` px side-view
- Portraits: `96×96` px
- Square Menu Icons: `32×32` px (matches PixelLab `pixflux` minimum natively)
- PixelLab Style Params: `outline: "selective outline"`, `shading: "detailed shading"`, `detail: "highly detailed"`
- Dialogue Box & Font: Crisp high-resolution integer-aligned bitmap pixel font (e.g., **`m5x7`** or equivalent clean HD pixel font — replaces raw tiny `5×7` text for readability), max `3 lines × 34 chars`.
- **In-World Shopkeeper UX (Deferred Polish):** Entering shops via talking to in-world shopkeepers; every shopkeeper has a **`96×96` portrait**, and one unified shop menu lets you cycle through your party members, inspect equipped gear, buy/equip on the spot, swap items, or sell old gear without leaving the menu.
- **Workbench Dependency-Tree Order (Locked):** Home Hub and `Game Rules` sub-hub follow strict authoring order — **Assets → Game Rules (Terrain → Items → AI → Skills → Disciplines) → Characters → Battle Maps → Towns & HQ → Campaign & Acts** — so prerequisites always appear before the things that reference them.
- **Unbounded List Compaction Rule (Locked):** Any editor list that can grow indefinitely (maps, acts, nodes, story flags, characters, tracks, skills) uses **collapsible folders/groups + search filter + 2-screen drill-down** rather than overflowing top tab bars.
- **Story Flags & Conditional Unlocks (Live):** Define named `storyFlags` in `6 · Campaign & Acts` (e.g., `talked_to_aldous`, `ch1_cleared`) and attach `unlockFlag` prerequisites directly to Campaign nodes and Map/World portals inside the editor.
- **Post-Promotion Tile Property Editor (Deferred Polish):** After promoting a tile asset in **Asset Studio**, allow editing gameplay tile properties directly on the tile (freezable, burnable, fall-in hazard, movement costs) without bouncing to separate tabs.
