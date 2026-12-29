import type { AssetManifestEntry } from '../schemas/gameSchemas';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import { loadValidatedGameData } from '../data';
import { decideEnemyAction } from './ai';
import { BattleEngine } from './battleEngine';
import { battleTurnMachine } from './battleMachine';
import { resolveBasicAttack, rollLevelUpStats } from './combat';
import { selectBattleTrack } from './audio';
import { getUnlockedSkillIds, resolveClassTitle, withPlainNames } from './disciplines';
import { makeUniqueId, slugifyGameId, validateProjectIds } from './idRegistry';
import { useWorkbenchStore } from '../store/workbenchStore';
import {
  buyTownItem,
  createInitialEconomyState,
  sellInventoryItem,
  upgradeItemAtHq,
  wearItem,
} from './economy';
import { findGridPath, getReachableTiles, tileKey } from './pathfinding';
import {
  filterCampaignForRelease,
  resolveAssetUrl,
  validateDialogueLines,
} from './publish';
import {
  createInitialRoster,
  dismissMember,
  getMemberTitle,
  increaseBond,
  MAX_FORCE_SIZE,
  getPromotionOptions,
  promoteMember,
  recruitMember,
} from './roster';
import { getSkillAffectedTiles } from './targeting';
import { applyElementToTile, buildTileRegistry, tickDynamicTiles } from './tiles';
import { buildForce, toCandidates } from './force';
import { NO_GAINS } from './growth';
import { createStoryState } from './storyEngine';
import { applyStoryToTown, createTownState, isSwitchPressed, tryMoveOrPushInTown, wanderStep } from './townEngine';
import { createBattleWorld } from './world';
import { createWorldMapState, fastTravelTo, tryMoveOnWorldMap } from './worldMap';
import { TEST_MAP } from './testMap';

function seqRng(values: number[]) {
  let i = 0;
  return () => values[i++ % values.length];
}

describe('Pure Engine Functions', () => {
  const data = loadValidatedGameData();

  it('resolves modular discipline combo titles regardless of order', () => {
    expect(resolveClassTitle(['centaur', 'warrior'], data.comboTitles)).toBe('Knight');
    expect(resolveClassTitle(['warrior', 'centaur'], data.comboTitles)).toBe('Knight');
    expect(resolveClassTitle(['centaur', 'mage'], data.comboTitles)).toBe('Spellrider');
    expect(resolveClassTitle(['healer', 'mage'], data.comboTitles)).toBe('Oracle');
    expect(resolveClassTitle(['healer'], data.comboTitles)).toBe('Cleric');
    const own = withPlainNames(data.comboTitles, [...data.disciplines, { ...data.disciplines[0], id: 'new_class', name: 'Sea Witch' }]);
    expect([resolveClassTitle(['new_class'], own), resolveClassTitle(['new_class', 'healer'], own), resolveClassTitle(['healer'], own)]).toEqual(['Sea Witch', 'Sea Witch', 'Cleric']);
  });

  it('collects unlocked skills across disciplines using one shared character level', () => {
    const healerLv1 = getUnlockedSkillIds(['healer'], 1, data.disciplines);
    expect(healerLv1).toEqual(expect.arrayContaining(['heal']));
    expect(healerLv1).not.toContain('haste');

    const healerLv2 = getUnlockedSkillIds(['healer'], 2, data.disciplines);
    expect(healerLv2).toContain('haste');
  });

  it('freezes water with ice and emits swept hazard when ice melts', () => {
    const registry = buildTileRegistry(data.tiles);
    const waterTile = {
      col: 7,
      row: 2,
      baseTileId: 'water',
      currentTileId: 'water',
      remainingTurns: null,
    };

    const frozen = applyElementToTile(waterTile, 'ice', registry);
    expect(frozen.currentTileId).toBe('frozen_ice');
    expect(frozen.remainingTurns).toBe(3);

    const t1 = tickDynamicTiles([frozen], registry);
    expect(t1.nextTiles[0].remainingTurns).toBe(2);
    expect(t1.reverted).toHaveLength(0);

    const t2 = tickDynamicTiles(t1.nextTiles, registry);
    const t3 = tickDynamicTiles(t2.nextTiles, registry);
    expect(t3.nextTiles[0].currentTileId).toBe('water');
    expect(t3.reverted[0].hazard).toBe('swept');
  });

  it('blocks mounted units on water until frozen into ice, and paths across frozen water via easystarjs', () => {
    const engine = new BattleEngine(
      TEST_MAP,
      data.tiles,
      data.characters,
      data.disciplines,
      data.comboTitles,
      data.skills,
    );
    const reachableBefore = getReachableTiles(
      engine.map.cols,
      engine.map.rows,
      engine.runtimeTiles,
      engine.tileRegistry,
      { col: 6, row: 2 },
      3,
      'mounted',
      [],
      'kael',
      'player',
    );
    expect(reachableBefore.has(tileKey(7, 2))).toBe(false);

    // Freeze river tile (7, 2)
    const idx = 2 * engine.map.cols + 7;
    engine.runtimeTiles[idx] = applyElementToTile(engine.runtimeTiles[idx], 'ice', engine.tileRegistry);

    const reachableAfter = getReachableTiles(
      engine.map.cols,
      engine.map.rows,
      engine.runtimeTiles,
      engine.tileRegistry,
      { col: 6, row: 2 },
      3,
      'mounted',
      [],
      'kael',
      'player',
    );
    expect(reachableAfter.has(tileKey(7, 2))).toBe(true);

    const path = findGridPath(
      engine.map.cols,
      engine.map.rows,
      engine.runtimeTiles,
      engine.tileRegistry,
      { col: 6, row: 2 },
      { col: 8, row: 2 },
      'mounted',
      new Set(),
    );
    expect(path.some((p) => p.col === 7 && p.row === 2)).toBe(true);
  });

  it('computes line bolt and diamond AOE targeting shapes cleanly', () => {
    const frostBolt = data.skills.find((s) => s.id === 'frost_bolt')!;
    const line = getSkillAffectedTiles({ col: 2, row: 2 }, { col: 4, row: 2 }, frostBolt, 15, 9);
    expect(line).toEqual([
      { col: 3, row: 2 },
      { col: 4, row: 2 },
      { col: 5, row: 2 },
      { col: 6, row: 2 },
    ]);

    const slow = data.skills.find((s) => s.id === 'slow')!;
    const diamond = getSkillAffectedTiles({ col: 2, row: 2 }, { col: 5, row: 4 }, slow, 15, 9);
    expect(diamond).toHaveLength(5);
  });

  it('resolves hit, crit, dodge, and AGI-based double-attack deterministically', () => {
    const fastAttacker = { hp: 20, mp: 4, att: 12, def: 6, agi: 12, mov: 5 };
    const slowDefender = { hp: 20, mp: 0, att: 8, def: 5, agi: 6, mov: 4 };

    const critDouble = resolveBasicAttack(
      fastAttacker,
      slowDefender,
      0,
      seqRng([0.5, 0.01, 0.5, 0.5, 0.9, 0.5]),
    );
    expect(critDouble.strikes).toHaveLength(2);
    expect(critDouble.strikes[0].crit).toBe(true);
    expect(critDouble.strikes[1].hit).toBe(true);

    const dodged = resolveBasicAttack(
      { ...fastAttacker, agi: 6 },
      slowDefender,
      0,
      seqRng([0.0]),
    );
    expect(dodged.strikes[0]).toEqual({ hit: false, crit: false, damage: 0 });
  });

  it('rolls randomized level-up stats inside discipline ranges', () => {
    const warrior = data.disciplines.find((d) => d.id === 'warrior')!;
    const minRoll = rollLevelUpStats(warrior.growthRanges, seqRng([0.0]));
    const maxRoll = rollLevelUpStats(warrior.growthRanges, seqRng([0.999]));

    expect(minRoll.hp).toBe(warrior.growthRanges.hp[0]);
    expect(maxRoll.hp).toBe(warrior.growthRanges.hp[1]);
    expect(maxRoll.att).toBe(warrior.growthRanges.att[1]);
  });

  it('freezes water with Frost Bolt, and retreats with Egress', () => {
    const engine = new BattleEngine(
      TEST_MAP,
      data.tiles,
      data.characters,
      data.disciplines,
      data.comboTitles,
      data.skills,
    );

    const kael = engine.getUnit('kael')!;

    // Frost Bolt freezes river tile at (7, 2)
    const toren = engine.getUnit('toren')!;
    toren.col = 5;
    toren.row = 2;
    engine.activeUnitId = toren.id;
    const frost = engine.performSkill('frost_bolt', 7, 2, seqRng([0.5]));
    expect(frost.frozeTiles?.some((t) => t.col === 7 && t.row === 2)).toBe(true);
    expect(engine.getTileAt(7, 2)?.currentTileId).toBe('frozen_ice');

    // Egress retreats cleanly
    engine.activeUnitId = kael.id;
    engine.performSkill('egress', kael.col, kael.row);
    expect(engine.outcome).toBe('egressed');
  });

  it('supports tile-by-tile movement through allies, stop validation, and undo to turnOrigin', () => {
    const engine = new BattleEngine(
      // Open ground, so rocks and trees added to the real map cannot get in the way.
      { ...TEST_MAP, rowsData: TEST_MAP.rowsData.map((r) => 'G'.repeat(r.length)), topRows: undefined },
      data.tiles,
      data.characters,
      data.disciplines,
      data.comboTitles,
      data.skills,
    );
    const kael = engine.getUnit('kael')!;
    const lyra = engine.getUnit('lyra')!;
    engine.activeUnitId = kael.id;
    const startCol = kael.col;
    const startRow = kael.row;

    // Step onto Lyra's tile (allowed to walk through, forbidden to stop on)
    expect(engine.stepActiveUnitTo(lyra.col, lyra.row)).toBe(true);
    expect(engine.canStopActiveUnitHere()).toBe(false);

    // Step one tile past Lyra -> valid stopping tile
    expect(engine.stepActiveUnitTo(lyra.col, lyra.row + 1)).toBe(true);
    expect(engine.canStopActiveUnitHere()).toBe(true);
    expect(engine.hasMovedThisTurn).toBe(true);

    // Undo snaps cleanly back to turnOrigin
    expect(engine.undoActiveMove()).toBe(true);
    expect(kael.col).toBe(startCol);
    expect(kael.row).toBe(startRow);
    expect(engine.hasMovedThisTurn).toBe(false);
  });

  it('enemy support caster heals wounded ally via decideEnemyAction', () => {
    const engine = new BattleEngine(
      TEST_MAP,
      data.tiles,
      data.characters,
      data.disciplines,
      data.comboTitles,
      data.skills,
    );
    const boss = engine.getUnit('boss_varn')!;
    const shaman = engine.getUnit('goblin_shaman')!;
    boss.hp = 10;

    const decision = decideEnemyAction(
      shaman,
      engine.units,
      engine.map,
      engine.runtimeTiles,
      engine.tileRegistry,
      engine.skillRegistry,
      data.aiProfiles,
    );
    expect(decision.kind).toBe('skill');
    if (decision.kind === 'skill') {
      expect(decision.skillId).toBe('heal');
    }
  });

  it('lets villagers wander near their place, never onto the player or into a doorway', () => {
    const door = { id: 'd', label: 'Out', col: 3, row: 1, targetMapId: 'x', targetCol: 0, targetRow: 0, fastTravelEnabled: false };
    const floor = data.tiles.find((t) => t.moveCosts.foot !== null && !t.stands)!.code;
    const map = { ...data.townMaps[0], id: 'w', cols: 5, rows: 3, groundRows: Array(3).fill(floor.repeat(5)), topRows: undefined, start: { col: 0, row: 0 }, portals: [door], things: [{ id: 'v', kind: 'person' as const, name: 'V', col: 2, row: 1, wander: 1 }] };
    const story = createStoryState();
    let town = createTownState(map, data.tiles, story);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const to = wanderStep(town, 'v', () => ((i * 7) % 11) / 11);
      if (to) town = { ...town, things: town.things.map((t) => ({ ...t, ...to })) };
      seen.add(`${town.things[0].col},${town.things[0].row}`);
    }
    expect(seen.size).toBeGreaterThan(3);
    expect([...seen].every((s) => /^[123],[012]$/.test(s) && s !== '3,1')).toBe(true);
    // A new event in the story leaves them where they strolled to. A scene that moves them does not.
    town = { ...town, things: town.things.map((t) => ({ ...t, col: 1, row: 0 })) };
    expect(applyStoryToTown(town, map, story).things[0]).toMatchObject({ col: 1, row: 0 });
    expect(applyStoryToTown(town, map, { ...story, things: { w: { v: { col: 4, row: 2 } } } }).things[0]).toMatchObject({ col: 4, row: 2 });
    // Nowhere to go but the player's own square.
    const stuck = { ...town, walkable: town.walkable.map((r) => r.map(() => false)), portals: [], playerCol: 1, playerRow: 1 };
    stuck.walkable[1][1] = true;
    expect(wanderStep(stuck, 'v')).toBeNull();
  });

  it('pushes town crates onto switches and stops at walls and locked doors', () => {
    const map = data.townMaps.find((m) => m.id === 'oakhaven_town')!;
    const base = createTownState(map, data.tiles, createStoryState());
    const crate = base.things.find((t) => t.id === 'crate_switch')!;
    const sw = base.things.find((t) => t.kind === 'switch')!;
    expect([sw.col, sw.row]).toEqual([crate.col - 1, crate.row]);
    const town = { ...base, playerCol: crate.col + 1, playerRow: crate.row };
    const push = tryMoveOrPushInTown(town, -1, 0);
    expect(push.moved).toBe(true);
    expect(push.pushedCrateId).toBe('crate_switch');
    expect(push.pressedSwitchId).toBe(sw.id);
    expect(isSwitchPressed(push.state, sw)).toBe(true);

    // The fountain at (6,4) cannot be walked on
    expect(tryMoveOrPushInTown({ ...base, playerCol: 6, playerRow: 3 }, 0, 1).moved).toBe(false);

    const door = map.portals[0];
    const locked = createTownState({ ...map, portals: [{ ...door, unlockFlag: 'later' }] }, data.tiles, createStoryState());
    const bump = tryMoveOrPushInTown({ ...locked, playerCol: door.col, playerRow: door.row + 1 }, 0, -1);
    expect(bump.moved).toBe(false);
    expect(bump.lockedPortal?.id).toBe(door.id);
  });

  it('enforces HQ roster cap (1 leader + 11 allies), leave/dismiss, bond thresholds, and rival conflicts', () => {
    let state = createInitialRoster(toCandidates(data.characters));
    expect(state.activeIds).toEqual(['kael', 'lyra', 'toren']);

    // Leader cannot leave
    const dismissLeader = dismissMember(state, 'kael');
    expect(dismissLeader.ok).toBe(false);

    // Ser Aldric needs Bond 2 first
    const lowBond = recruitMember(state, 'ser_aldric');
    expect(lowBond.ok).toBe(false);
    expect(lowBond.message).toContain('Bond 2');

    // Raise bond, recruit Ser Aldric, verify Marcus is blocked by rival conflict
    state = increaseBond(state, 'ser_aldric', 1);
    const aldricJoin = recruitMember(state, 'ser_aldric');
    expect(aldricJoin.ok).toBe(true);
    state = aldricJoin.state;

    const rivalBlocked = recruitMember(state, 'marcus');
    expect(rivalBlocked.ok).toBe(false);
    expect(rivalBlocked.message).toContain('Ser Aldric');

    // Dismiss Ser Aldric -> Marcus can now join
    const aldricLeave = dismissMember(state, 'ser_aldric');
    expect(aldricLeave.ok).toBe(true);
    state = aldricLeave.state;

    const marcusJoin = recruitMember(state, 'marcus');
    expect(marcusJoin.ok).toBe(true);
    state = marcusJoin.state;

    // Fill up to exact cap (1 leader + 11 allies = 12 total)
    const fillers = ['elena', 'bram', 'sable', 'rowan', 'mira', 'fen', 'corin', 'nyx'];
    for (const id of fillers) {
      const r = recruitMember(state, id);
      expect(r.ok).toBe(true);
      state = r.state;
    }
    expect(state.activeIds).toHaveLength(MAX_FORCE_SIZE);

    // Attempting to recruit 12th non-leader ally (Darius = 13th member) must fail
    const overCap = recruitMember(state, 'darius');
    expect(overCap.ok).toBe(false);
    expect(overCap.message).toContain('max 11 allies');

    // Have Bram leave -> Darius can now join
    state = dismissMember(state, 'bram').state;
    const dariusJoin = recruitMember(state, 'darius');
    expect(dariusJoin.ok).toBe(true);
    expect(dariusJoin.state.activeIds).toHaveLength(MAX_FORCE_SIZE);
  });

  it('offers only the promotions set for that hero, from the right level, and only once', () => {
    const [healer, mage] = ['healer', 'mage'];
    const palette = data.characters[0].spritePalette;
    const cast = data.characters.map((c) => (c.id === 'kael'
      ? { ...c, promotions: [
        { disciplineId: healer, name: 'Dawn Knight', look: 'colors' as const, palette },
        { disciplineId: mage, name: '', look: 'colors' as const, palette },
        { disciplineId: 'warrior', name: 'Already has this', look: 'colors' as const, palette },
      ] }
      : { ...c, promotions: undefined }));
    const state = createInitialRoster(toCandidates(cast));
    const promote = (s: typeof state, id: string, d: string) => promoteMember(s, id, d, data.disciplines, data.comboTitles, 10);
    expect(getPromotionOptions(state, 'kael', data.disciplines, data.comboTitles).map((o) => o.resultingTitle)).toEqual(['Dawn Knight', 'Arcane Cavalier']);
    expect(getPromotionOptions(state, 'lyra', data.disciplines, data.comboTitles)).toEqual([]);
    expect(promote(state, 'kael', healer).message).toBe('Kael can be promoted at level 10.');

    const ready = { ...state, progress: { kael: { level: 10, exp: 0, gains: NO_GAINS } } };
    const done = promote(ready, 'kael', healer);
    expect(done.ok).toBe(true);
    expect(getMemberTitle(done.state, 'kael', data.comboTitles)).toBe('Dawn Knight');
    expect(buildForce(cast, done.state, createInitialEconomyState())[0]).toMatchObject({ title: 'Dawn Knight', disciplines: ['centaur', 'warrior', 'healer'] });
    expect(promote(done.state, 'kael', mage).ok).toBe(false);
    expect(getPromotionOptions(done.state, 'kael', data.disciplines, data.comboTitles)).toEqual([]);
  });

  it('handles hybrid town buy/sell and Garrick HQ forge upgrades without foraging', () => {
    let econ = createInitialEconomyState(data.items, data.characters.filter((c) => c.id === 'kael'));
    const swordDef = data.items.find((i) => i.id === 'iron_sword')!;

    const buyRes = buyTownItem(econ, swordDef);
    expect(buyRes.ok).toBe(true);
    expect(buyRes.state.gold).toBe(econ.gold - swordDef.buyPrice);
    econ = buyRes.state;

    // Upgrade bronze_lance (item_1) via Garrick -> Steel Lance (+3 ATT)
    const upgRes = upgradeItemAtHq(econ, 'item_1', data.items);
    expect(upgRes.ok).toBe(true);
    const forged = upgRes.state.inventory.find((i) => i.instanceId === 'item_1')!;
    expect(forged.name).toBe('Steel Lance');
    expect(forged.bonusAtt).toBe(6);
    expect(forged.tier).toBe(1);
    econ = upgRes.state;

    // Worn gear cannot be sold until it is taken off
    expect(sellInventoryItem(econ, 'item_1', data.items).ok).toBe(false);
    econ = wearItem(econ, 'kael', 'weapon', null);

    // Selling forged gear yields higher resale value (bronze_lance base sell 40 * 1.75 = 70)
    const sellRes = sellInventoryItem(econ, 'item_1', data.items);
    expect(sellRes.ok).toBe(true);
    expect(sellRes.state.gold).toBe(econ.gold + 70);
  });

  it('enforces overworld terrain collision, mapId portals, and unlock-gated fast travel', () => {
    const lockedState = createWorldMapState(data.worldMap, [], 3, 5);

    // Stepping south from (3,7) into ocean (3,8) is blocked
    const oceanCheck = tryMoveOnWorldMap({ ...lockedState, playerCol: 3, playerRow: 7 }, 0, 1);
    expect(oceanCheck.moved).toBe(false);

    // Walking into Oakhaven HQ portal at (5,3) emits targetMapId
    const enterHq = tryMoveOnWorldMap({ ...lockedState, playerCol: 5, playerRow: 4 }, 0, -1);
    expect(enterHq.moved).toBe(true);
    expect(enterHq.enteredPortal?.targetMapId).toBe('oakhaven_hq');

    // Sunspire Citadel blocked until ch1_cleared is unlocked
    expect(fastTravelTo(lockedState, 'sunspire_citadel').ok).toBe(false);

    const unlockedState = createWorldMapState(data.worldMap, ['ch1_cleared'], 3, 5);
    const jump = fastTravelTo(unlockedState, 'sunspire_citadel');
    expect(jump.ok).toBe(true);
    expect(jump.portal?.targetMapId).toBe('sunspire_citadel');
  });

  it('validates unique IDs and cross-entity references via idRegistry', () => {
    expect(slugifyGameId('Ch.2 Ice Cavern!')).toBe('ch_2_ice_cavern');
    expect(makeUniqueId('oakhaven_town', ['oakhaven_town', 'oakhaven_town_2'])).toBe('oakhaven_town_3');

    // The Workbench loads the list of kept pictures when it opens, so load it here too.
    const kept = JSON.parse(readFileSync('public/assets/approved/manifest.json', 'utf8')) as AssetManifestEntry[];
    const base = { ...useWorkbenchStore.getState(), approvedAssets: kept };
    const okReport = validateProjectIds(base);
    expect(okReport.ok).toBe(true);

    const broken = validateProjectIds({
      ...base,
      worldMap: {
        ...base.worldMap,
        portals: [
          ...base.worldMap.portals,
          { id: 'bad_portal', label: 'Nowhere', col: 1, row: 1, targetMapId: 'missing_map', targetCol: 0, targetRow: 0, fastTravelEnabled: true },
        ],
      },
      disciplines: [
        ...base.disciplines,
        { id: 'centaur', name: 'Dup', growthRanges: { hp: [1, 1], mp: [0, 0], att: [1, 1], def: [1, 1], agi: [1, 1] }, unlocks: [{ level: 1, skillId: 'no_such_skill' }] },
      ],
    });
    expect(broken.ok).toBe(false);
    expect(broken.errors.some((e) => e.includes('missing_map'))).toBe(true);
    expect(broken.errors.some((e) => e.includes('Duplicate discipline'))).toBe(true);
    expect(broken.errors.some((e) => e.includes('no_such_skill'))).toBe(true);
  });

  it('supports zustand + zundo undo/redo for Workbench edits', () => {
    useWorkbenchStore.temporal.getState().clear();
    const before = useWorkbenchStore.getState().skills.length;

    useWorkbenchStore.getState().addSkill('Thunder Bolt');
    expect(useWorkbenchStore.getState().skills).toHaveLength(before + 1);

    useWorkbenchStore.temporal.getState().undo();
    expect(useWorkbenchStore.getState().skills).toHaveLength(before);

    useWorkbenchStore.temporal.getState().redo();
    expect(useWorkbenchStore.getState().skills).toHaveLength(before + 1);

    // Restore clean baseline for other tests
    useWorkbenchStore.temporal.getState().undo();
  });

  it('selects battle music by override > boss > pool rules and supports undoable map delete', () => {
    const tracks = [
      { id: 'theme_main', name: 'Main Battle', file: '/a.mp3', role: 'battle_default' as const, loopStartMs: 0, loopEndMs: 0, weight: 1 },
      { id: 'theme_alt', name: 'Frost Skirmish', file: '/b.mp3', role: 'battle_variant' as const, loopStartMs: 0, loopEndMs: 0, weight: 3 },
      { id: 'theme_boss', name: 'Varn Theme', file: '/c.mp3', role: 'battle_boss' as const, loopStartMs: 0, loopEndMs: 0, weight: 1 },
    ];

    expect(selectBattleTrack(tracks, { mapBgmTrackId: 'theme_alt', hasBoss: true, battleIndex: 0, mode: 'boss_override' })?.id).toBe('theme_alt');
    expect(selectBattleTrack(tracks, { hasBoss: true, battleIndex: 0, mode: 'boss_override' })?.id).toBe('theme_boss');
    expect(selectBattleTrack(tracks, { hasBoss: false, battleIndex: 0, mode: 'single' })?.id).toBe('theme_main');
    expect(selectBattleTrack(tracks, { hasBoss: false, battleIndex: 1, mode: 'rotate' })?.id).toBe('theme_alt');
    expect(selectBattleTrack(tracks, { hasBoss: false, battleIndex: 0, mode: 'random', rng: () => 0.8 })?.id).toBe('theme_alt');

    useWorkbenchStore.temporal.getState().clear();
    const initialCount = useWorkbenchStore.getState().battleMaps.length;
    const newId = useWorkbenchStore.getState().addBattleMap('Temp Map', 'Act 2');
    expect(useWorkbenchStore.getState().battleMaps).toHaveLength(initialCount + 1);
    useWorkbenchStore.getState().deleteBattleMap(newId);
    expect(useWorkbenchStore.getState().battleMaps).toHaveLength(initialCount);
    useWorkbenchStore.temporal.getState().undo();
    expect(useWorkbenchStore.getState().battleMaps).toHaveLength(initialCount + 1);
    useWorkbenchStore.temporal.getState().undo();
    expect(useWorkbenchStore.getState().battleMaps).toHaveLength(initialCount);
  });

  it('resolves subpath asset URLs, strips draft acts, and checks 3x34 dialogue limits', () => {
    expect(resolveAssetUrl('/assets/approved/tiles/tile_228.png', './')).toBe(
      './assets/approved/tiles/tile_228.png',
    );
    expect(resolveAssetUrl('/assets/approved/audio/watchful_march.mp3', '/shining-tactics/')).toBe(
      '/shining-tactics/assets/approved/audio/watchful_march.mp3',
    );
    expect(resolveAssetUrl('/assets/approved/tiles/tile_859.png', '/')).toBe(
      '/assets/approved/tiles/tile_859.png',
    );
    expect(resolveAssetUrl('https://cdn.example.com/a.png', './')).toBe(
      'https://cdn.example.com/a.png',
    );

    const demoCampaign = filterCampaignForRelease(data.campaign, 'act1_demo');
    expect(demoCampaign.acts).toHaveLength(1);
    expect(demoCampaign.acts[0].releaseStatus).toBe('ready');

    const badDialogue = validateDialogueLines([
      {
        source: 'test_npc',
        lines: ['This single dialogue line is way too long for 34 chars!'],
      },
      {
        source: 'tall_npc',
        lines: ['One', 'Two', 'Three', 'Four'],
      },
    ]);
    expect(badDialogue).toHaveLength(2);
    expect(
      validateDialogueLines([{ source: 'ok_npc', lines: ['Short line one', 'Short line two'] }]),
    ).toHaveLength(0);
  });
});

describe('Integration Smoke Test', () => {
  it('validates starter JSON, spawns placed units into Koota ECS, and transitions XState turn FSM', () => {
    const data = loadValidatedGameData();

    const battleWorld = createBattleWorld(
      TEST_MAP,
      data.characters,
      data.disciplines,
      data.comboTitles,
    );
    expect(battleWorld.unitCount).toBe(TEST_MAP.placements.length);

    const order = battleWorld.getTurnOrder();
    const agi = (id: string) => data.characters.find((c) => c.id === id)!.stats.agi;
    expect(agi(order[0].characterId)).toBe(Math.max(...TEST_MAP.placements.map((p) => agi(p.characterId))));

    const actor = createActor(battleTurnMachine);
    actor.start();
    actor.send({
      type: 'UNIT_SELECTED',
      unitId: order[0].characterId,
      faction: 'player',
    });
    expect(actor.getSnapshot().value).toBe('playerInput');

    actor.send({ type: 'COMMIT_COMMAND' });
    actor.send({ type: 'COMMAND_RESOLVED' });
    expect(actor.getSnapshot().value).toBe('playVisuals');

    actor.send({ type: 'VISUALS_DONE' });
    actor.send({ type: 'BATTLE_CONTINUE' });
    expect(actor.getSnapshot().value).toBe('selectNextUnit');
    expect(actor.getSnapshot().context.turnNumber).toBe(2);
  });
});

describe('target lock-on and cast cutscenes', () => {
  const setup = () => {
    const data = loadValidatedGameData();
    const engine = new BattleEngine(
      TEST_MAP,
      data.tiles,
      data.characters,
      data.disciplines,
      data.comboTitles,
      data.skills,
    );
    const hero = engine.units.find((u) => u.faction === 'player')!;
    const foe = engine.units.find((u) => u.faction === 'enemy')!;
    engine.activeUnitId = hero.id;
    for (const u of engine.units) if (u !== hero && u !== foe) u.alive = false;
    hero.col = 2;
    hero.row = 0;
    return { engine, hero, foe };
  };

  it('locks a basic attack onto a foe in range and reports nothing otherwise', () => {
    const { engine, hero, foe } = setup();
    foe.col = hero.col + hero.weaponRange[0];
    foe.row = hero.row;
    expect(engine.getLockOnTargets(null)).toEqual([{ col: foe.col, row: foe.row }]);
    foe.col = 14;
    foe.row = 8;
    expect(engine.getLockOnTargets(null)).toEqual([]);
    expect(engine.getLockOnTargets('lance_charge')).toEqual([]);
  });

  it('locks a support spell onto allies, not foes', () => {
    const { engine, hero, foe } = setup();
    foe.col = 3;
    foe.row = 0;
    expect(engine.getLockOnTargets('heal')).toEqual([{ col: hero.col, row: hero.row }]);
  });

  it('returns a cutscene for spells and herbs', () => {
    const { engine, hero } = setup();
    hero.mp = 20;
    hero.hp = 1;
    const res = engine.performSkill('heal', hero.col, hero.row);
    expect(res.cutscene).toMatchObject({ kind: 'spell', targets: [{ hpBefore: 1 }] });
    const herbs = hero.herbsLeft;
    hero.hp = hero.stats.hp;
    expect(engine.performHerb()).toBeNull();
    hero.hp = 1;
    expect(engine.performHerb()).toMatchObject({ kind: 'item', caster: { hp: 1 }, targets: [{ hpBefore: 1, hp: Math.min(hero.stats.hp, 11) }] });
    expect(hero.herbsLeft).toBe(herbs - 1);
    hero.herbsLeft = 0;
    expect(engine.performHerb()).toBeNull();
  });
});

describe('skills created in the Workbench', () => {
  it('do damage in battle', () => {
    const data = loadValidatedGameData();
    const id = useWorkbenchStore.getState().addSkill('Rock Toss');
    const engine = new BattleEngine(
      TEST_MAP,
      data.tiles,
      data.characters,
      data.disciplines,
      data.comboTitles,
      useWorkbenchStore.getState().skills,
    );
    const caster = engine.getActiveUnit();
    const foe = engine.units.find((u) => u.faction !== caster.faction)!;
    caster.mp = 20;
    foe.col = caster.col + 1;
    foe.row = caster.row;
    const before = foe.hp;
    expect(engine.performSkill(id, foe.col, foe.row).ok).toBe(true);
    expect(foe.hp).toBeLessThan(before);
  });
});

describe('new tiles', () => {
  it('get a map letter no other tile uses', () => {
    useWorkbenchStore.getState().addTileDef('Lava');
    useWorkbenchStore.getState().addTileDef('Lava Rock');
    const codes = useWorkbenchStore.getState().tiles.map((t) => t.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});
