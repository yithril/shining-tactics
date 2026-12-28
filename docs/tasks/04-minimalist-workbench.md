# Phase 04 — Minimalist No-Code Workbench

- [x] Build 6-card Workbench Home Hub (`Campaign & Acts`, `Battle Maps`, `Towns & HQ`, `Characters`, `Game Rules`, `Assets · PixelLab`) + top-bar `Playtest` / `Publish`
- [x] Enforce 1–2 focused actions per screen with clickable breadcrumb drill-down and `zustand` + `zundo` undo/redo
- [x] Build `Campaign & Acts` visual node flow with `SHIP` vs `DRAFT` chapter stage flags
- [x] Build interactive 3-layer `Battle Maps`, `Towns & HQ`, and **World Map** tile painter with unique `mapId`s and clickable entrance portal links (`targetMapId` + spawn coords)
- [x] Build `Characters` showcase combining 2–3 Disciplines + live matched asset preview
- [x] Build `Game Rules` sub-hub (`Disciplines & Combos` attaching reusable `skillId`s via `{ level, skillId }` unlock tables, standalone `Spells & Skills` library + **Action / VFX Sequence Timeline** editor, `Items & Gear`, `Terrain & Hazards`, `Enemy AI`)
- [x] Build `Assets · PixelLab` Studio with saved prompt template categories (`Characters`, `Swords`, `Tiles`), anchor-first generation via `/api/pixellab/*`, and `Staging -> Promote` manifest writer
- [x] Verify PixelLab live API connection once user adds `PIXELLAB_API_KEY` to `.env.local`
- [ ] Post-promotion tile property editor: edit freezable/burnable/fall-in hazard flags and movement costs directly after promoting a tile in Asset Studio
