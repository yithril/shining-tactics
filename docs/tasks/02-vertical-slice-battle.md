# Phase 02 — Playable Vertical Slice Battle

- [x] Wire weighted A* movement range calculation (`easystarjs` + Dijkstra flood-fill) respecting movement classes (Flyers over mountains, water frozen into walkable ice)
- [x] Build AGI-based turn order timeline and hopping active-turn cursor
- [x] Upgrade battlefield troops to classic 2-frame *Shining Force* **march-in-place idle animation**
- [x] Add classic *Shining Force* 4-icon square cross menu hovering around the active unit (`ATK`, `SKL`, `HRB`, `STY`)
- [x] Implement flexible targeting overlays (`line`/bolt, `cone`, `diamond`, `single tile`) and weapon attack ranges (spears, bows)
- [x] Implement kinetic skills (`Lance Charge` moving sprite up to target for boosted attack)
- [x] Implement dynamic terrain spells (`Frost Bolt` freezing `water` into walkable `frozen_ice` for 3 turns) and melt hazard execution (`swept` / `instant_death`)
- [x] Implement Universal Reactions (1 per turn cycle, checking MP cost: Lyra `Ward`, Kael `Parry`)
- [x] Build diagonal zoomed **Battle Cutscene** scene (smaller enemy upper-left, larger hero lower-right foreground, HP bar drain, Hit/Dodge/Crit/Double-Attack)
- [x] Wire starter Enemy AI profiles (`aggressive`, `guard_zone`, `support_caster`, `boss_stationary`)
- [x] Wire victory/defeat flow (leader falls or rout all), **per-battle alternate win conditions**, classic **`Egress` spell** & escape-tile retreat to HQ/Priest, and toggleable Permadeath option
- [x] Add mouse + keyboard + Phaser Gamepad controller input support

## Post-Demo Combat Polish Notes (Logged)
- [ ] **Strict Unit Collision:** Characters cannot walk through *any* occupied tile (allies or enemies)—must route around each other
- [ ] **Intervening Terrain Validation:** Kinetic movement skills like `Lance Charge` must check every tile along the line and reject charging across invalid terrain (e.g., water, pits, mountains unless transformed into ice/bridge or unit is a flyer)
- [x] **Cutscene Timing:** Six editable beats (entrance, wind-up, strike, impact, recover, pause), previewed in the Workbench under Library, Battle timing (replaces the unused VFX step list)
- [ ] **Hand-drawn attack & spell animation frames:** Fighters are still posed placeholder shapes; frame animation approach to be decided
- [x] **Spell & Item Cutscenes:** All spells and consumable items (Healing Herbs included) trigger cutscenes
- [x] **Target Lock-On & Empty-Target Feedback:** Attacks and skills lock onto the nearest valid target, arrows cycle targets, and "Nothing in range" shows when there are none
