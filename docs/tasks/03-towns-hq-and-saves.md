# Phase 03 — Towns, Suikoden HQ, Dialogue & Priest Saves

- [x] Build free-roaming **Oakhaven Town** scene (`TownScene.ts`, `480×270`, strict collision, Arrows/WASD/Gamepad/Mouse)
- [x] Add **interactable & pushable objects** in town (2 pushable wooden crates, emerald floor switch, openable Treasure Chest)
- [x] Build crisp retro bottom **dialogue box** with `64×64` procedural portrait & 3-line overflow limit
- [x] Add **Priest Sanctuary** Save/Load backed by **IndexedDB (`idb-keyval`)** (`saves.ts`)
- [x] Build **HQ Recruitment Hall mockup** (`HqRosterView.tsx` + `roster.ts` + 14 characters) enforcing **1 Leader + max 11 allies (12/12)**, **Leave/Dismiss** (leader protected), **Bond thresholds**, and **Rival conflicts** (`Ser Aldric` vs `Marcus`)
- [x] Implement Branching Promotion flow (picking a 3rd Discipline to update class title and unlock level-up skills)
- [x] Add `WorldMap` / overworld scene with unique **`mapId`s** for every map, walkable entrance portals (`targetMapId` + spawn coords), and **fast travel** to unlocked locations
- [x] Implement **Hybrid Economy**: baseline buy/sell shops in towns + weapon upgrades & unique services via recruited HQ specialists (no foraging/gathering)
- [x] Wire `howler` audio manager with `loopStart`/`loopEnd` BGM playback and SFX hooks
- [x] Build walkable **HQ Great Hall & Lounge** map where active Force members line up in the main hall and reserve/off-duty allies hang out in the back area (classic *Shining Force* HQ feel)
- [x] Add **Recruit Celebration** emote/animation + fanfare whenever a new ally joins the Force
