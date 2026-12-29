import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from '../data';
import { ART_KINDS, buildArtRequest, buildPrompt, checkArt, findClashes, MOTION_FRAMES, motionFrame, snapToPalette, styleWords } from './artStyle';
import { getTileMovementCost } from './tiles';
import { battleProblems, buildForce, toCandidates } from './force';
import { createInitialEconomyState, sellInventoryItem, wearItem } from './economy';
import { GameSession } from './gameSession';
import { createInitialRoster, joinByScene, visibleCandidates } from './roster';
import { upgradeSave } from './saves';
import { checkStory, opensWith, switchedOnBy } from './storyCheck';
import { hiddenBy, startsFight, wrapDialogue } from './storyEngine';
import { getSolidAt } from './townEngine';
import { brokenPointers, unmadeMaps, usesOf } from './uses';
import { decideEnemyAction } from './ai';
import { EVERYONE, StoryLinkSchema, type AIProfileDef, type BattleMap, type StoryLink } from '../schemas/gameSchemas';
import { useWorkbenchStore } from '../store/workbenchStore';

const data = loadValidatedGameData();

function skipScene(g: GameSession) {
  for (let i = 0; g.playing; i++) {
    if (i > 50) throw new Error('scene never ends');
    g.advance();
  }
}

function winBattle(g: GameSession) {
  g.battle!.outcome = 'victory';
  g.battleOver();
}

describe('the story from start to finish', () => {
  it('opens with the storyteller, then the first town', () => {
    const g = new GameSession(data);
    g.startStory();
    expect(g.view).toBe('stage');
    expect(g.overlay).toMatchObject({ kind: 'say', who: 'storyteller' });
    skipScene(g);
    expect([g.view, g.mapId]).toEqual(['town', 'oakhaven_town']);
  });

  it('winning the bridge ends the act, and the demo then stops', () => {
    const g = new GameSession(data);
    g.startStory();
    skipScene(g);
    expect(g.goTo('ch1_frozen_bridge')).toBe(true);
    winBattle(g);
    expect(g.story.flags).toContain('ch1_cleared');
    expect(g.view).toBe('stage');
    skipScene(g);
    expect(g.view).toBe('title');
    // Act 2 is a draft, so the player cannot wander into it.
    expect(g.goTo('mermaid_cove')).toBe(false);
  });

  it('the storyteller comforts the player after losing, then returns them to town', () => {
    const g = new GameSession(data);
    g.startStory();
    skipScene(g);
    g.goTo('ch1_frozen_bridge');
    g.battle!.outcome = 'defeat';
    g.battleOver();
    while (!(g.overlay?.kind === 'say' && g.overlay.who)) g.advance();
    expect(g.overlay).toMatchObject({ who: 'storyteller' });
    skipScene(g);
    expect([g.view, g.mapId]).toEqual(['town', 'oakhaven_town']);
  });

  it('talk to the mermaid, the stone moves, enter the cave, the battle begins', () => {
    const g = new GameSession(data, { testing: true });
    g.startAt('mermaid_cove');
    expect(getSolidAt(g.town!, 9, 3)?.id).toBe('stone');
    g.walkedTo({ col: 9, row: 2 });
    expect(g.view).toBe('town');

    g.interact(getSolidAt(g.town!, 4, 5)!, { col: 4, row: 5 });
    skipScene(g);
    expect(getSolidAt(g.town!, 9, 3)).toBeUndefined();
    g.walkedTo({ col: 9, row: 2 });
    skipScene(g);
    expect([g.view, g.mapId]).toEqual(['battle', 'sea_cave']);

    const gold = g.economy.gold;
    winBattle(g);
    skipScene(g);
    expect([g.view, g.mapId]).toEqual(['town', 'mermaid_cove']);
    expect(g.economy.gold).toBe(gold + 150);
    // The cave stays quiet once it is won, and the stone stays moved.
    g.walkedTo({ col: 9, row: 2 });
    expect(g.view).toBe('town');
    g.visitMap('mermaid_cove');
    expect(getSolidAt(g.town!, 9, 3)).toBeUndefined();
  });

  it('a scene locked behind a moment starts as soon as the moment comes', () => {
    const own = structuredClone(data);
    own.campaign.acts[0].nodes = [
      { id: 't', kind: 'town', label: 'Town', refId: 'oakhaven_town' },
      { id: 'after_talk', kind: 'cutscene', label: 'After', refId: 'after_talk', unlockFlag: 'talked_to_aldous' },
    ];
    own.storyLinks.push({ id: 'x', mapId: '', when: 'stop', target: 'after_talk', steps: [{ do: 'title', text: 'Later' }] });
    const g = new GameSession(own);
    g.startStory();
    expect(g.view).toBe('town');
    g.interact(g.town!.things.find((t) => t.id === 'priest_aldous')!, { col: 0, row: 0 });
    skipScene(g);
    expect(g.story.fired).toContain('x');
  });

  it('leaving HQ puts the player back at its door', () => {
    const g = new GameSession(data, { testing: true });
    g.startAt('oakhaven_town');
    const door = g.town!.portals.find((p) => p.targetMapId === 'oakhaven_hq')!;
    g.town = { ...g.town!, playerCol: door.col, playerRow: door.row };
    g.walkedTo(door, door);
    expect(g.view).toBe('hq');
    const out = g.hall!.portals[0];
    g.walkedTo(out, out);
    expect(g.view).toBe('town');
    expect([g.town!.playerCol, g.town!.playerRow]).toEqual([door.col, door.row + 1]);
  });

  it('gives gifts once, even when the scene plays again', () => {
    const own = structuredClone(data);
    own.storyLinks.push({ id: 'gift', mapId: 'oakhaven_town', when: 'talk', target: 'toren_town', steps: [{ do: 'gold', amount: 10 }, { do: 'say', who: 'toren_town', text: 'Hi' }] });
    const g = new GameSession(own, { testing: true });
    g.startAt('oakhaven_town');
    const before = g.economy.gold;
    const toren = g.town!.things.find((t) => t.id === 'toren_town')!;
    g.interact(toren, toren);
    skipScene(g);
    g.interact(toren, toren);
    expect(g.playing).toBe(true);
    skipScene(g);
    expect(g.economy.gold).toBe(before + 10);
  });

  it('plays battle scenes on their turn and brings enemies in', () => {
    const own = structuredClone(data);
    own.storyLinks.push({ id: 'amb', mapId: 'sea_cave', when: 'turn', turn: 2, steps: [{ do: 'foe', characterId: own.characters.find((c) => c.faction === 'enemy')!.id, col: 7, row: 4 }] });
    const g = new GameSession(own, { testing: true });
    g.startAt('sea_cave');
    const n = g.battle!.units.length;
    let resumed = 0;
    g.battleBeat({ turn: 1, fallen: [] }, () => { resumed += 1; });
    expect(g.battle!.units.length).toBe(n);
    g.battleBeat({ turn: 2, fallen: [] }, () => { resumed += 1; });
    expect(g.battle!.units.length).toBe(n + 1);
    expect(resumed).toBe(2);
  });

  it('comes back from a save with everything in place', () => {
    const g = new GameSession(data, { testing: true });
    g.startAt('oakhaven_town');
    const chest = g.town!.things.find((t) => t.kind === 'chest')!;
    g.interact(chest, chest);
    skipScene(g);
    const save = JSON.parse(JSON.stringify(g.toSave()));
    const h = new GameSession(data, { testing: true });
    h.load(save);
    expect(h.mapId).toBe('oakhaven_town');
    expect(h.town!.things.find((t) => t.id === chest.id)!.opened).toBe(true);
    expect(h.economy).toEqual(g.economy);
  });

  it('still opens saves from the old version', () => {
    const s = upgradeSave({ savedAt: 'x', activeIds: ['kael'], bonds: {}, unlockedFlags: ['ch1_cleared'], gold: 5, inventory: [] })!;
    const g = new GameSession(data);
    g.load(s);
    expect(g.economy.gold).toBe(5);
    expect(g.story.flags).toContain('ch1_cleared');
    expect(upgradeSave({ nonsense: 1 })).toBeNull();
  });
});

describe('the Force', () => {
  it('takes the team picked at HQ, with their gear, into battle', () => {
    const roster = createInitialRoster(toCandidates(data.characters));
    const heroes = data.characters.filter((c) => roster.activeIds.includes(c.id));
    const eco = createInitialEconomyState(data.items, heroes);
    const kael = (e: typeof eco) => buildForce(data.characters, roster, e).find((c) => c.id === 'kael')!.stats.att;
    const bare = data.characters.find((c) => c.id === 'kael')!.stats.att;
    expect(kael(eco)).toBeGreaterThan(bare);
    expect(kael(wearItem(eco, 'kael', 'weapon', null))).toBe(bare);
    const inst = eco.worn.kael.weapon!;
    expect(sellInventoryItem(eco, inst, data.items).ok).toBe(false);
  });

  it('keeps scene heroes out of HQ until a scene brings them', () => {
    const cands = toCandidates(data.characters).map((c) => (c.isLeader ? c : { ...c, joins: 'scene' as const }));
    const r = createInitialRoster(cands);
    const hero = cands.find((c) => !c.isLeader)!;
    expect(visibleCandidates(r).some((c) => c.id === hero.id)).toBe(false);
    expect(visibleCandidates(joinByScene(r, hero.id)).some((c) => c.id === hero.id)).toBe(true);
  });

  it('every battle in the game can be started', () => {
    for (const m of data.battleMaps) expect(battleProblems(m, data.characters, data.tiles)).toEqual([]);
  });

  it('a monster left where it cannot stand is reported', () => {
    const m = data.battleMaps[0];
    const wall = data.tiles.find((t) => getTileMovementCost(t, data.characters.find((c) => c.id === m.placements[0].characterId)!.movementClass) === null)!;
    const p = m.placements[0];
    const rowsData = m.rowsData.map((line, r) => (r === p.row ? line.slice(0, p.col) + wall.code + line.slice(p.col + 1) : line));
    expect(battleProblems({ ...m, rowsData }, data.characters, data.tiles)[0]).toContain(wall.name);
  });
});

describe('the story check', () => {
  it('passes Act 1 and finds the missing Act 2 map', () => {
    expect(checkStory(data, new Set(['act_1'])).every((r) => r.reached)).toBe(true);
    const stuck = checkStory(data).filter((r) => r.problem);
    expect(stuck.map((r) => r.stop.id)).toEqual(['battle_ch2']);
  });

  it('finds a moment nothing switches on', () => {
    const own = structuredClone(data);
    own.storyLinks = own.storyLinks.filter((l) => l.id !== 'mermaid_talk');
    const stuck = checkStory(own).find((r) => r.problem)!;
    expect(stuck.stop.id).toBe('cave_battle');
    expect(stuck.problem).toContain('nothing switches it on');
    expect(switchedOnBy(data, 'stone_moved')).toEqual(['Talking to Mermaid (Mermaid Cove)']);
    expect(opensWith(data, 'stone_moved').length).toBeGreaterThan(0);
  });

  it('splits long talk into boxes that fit', () => {
    for (const box of wrapDialogue('word '.repeat(80) + 'x'.repeat(50))) {
      expect(box.split('\n').length).toBeLessThanOrEqual(3);
      for (const line of box.split('\n')) expect(line.length).toBeLessThanOrEqual(34);
    }
  });
});

describe('deleting and copying', () => {
  it('knows where things are used and finds nothing broken in the starting game', () => {
    expect(usesOf(data, 'items', 'bronze_lance')).toContain('Kael starts with it');
    expect(usesOf(data, 'things', 'stone').length).toBeGreaterThan(0);
    expect(brokenPointers(data)).toEqual([]);
    const own = structuredClone(data);
    own.storyFlags = own.storyFlags.filter((f) => f.id !== 'stone_moved');
    expect(brokenPointers(own).length).toBeGreaterThan(0);
  });

  it('copies of towns get their own people', () => {
    const s = useWorkbenchStore.getState();
    const id = s.copyEntity('townMaps', 'mermaid_cove');
    const towns = useWorkbenchStore.getState().townMaps;
    const ids = towns.flatMap((t) => t.things.map((x) => x.id));
    expect(new Set(ids).size).toBe(ids.length);
    useWorkbenchStore.getState().removeEntity('townMaps', id);
    expect(useWorkbenchStore.getState().townMaps.length).toBe(towns.length - 1);
  });
});

describe('the locked art style', () => {
  const style = data.gameStyle;
  it('puts the same style words in every prompt', () => {
    for (const kind of Object.keys(ART_KINDS) as Array<keyof typeof ART_KINDS>) {
      expect(buildPrompt(style, kind, 'a thing')).toContain(styleWords(style, kind));
      // Portraits are painted, not drawn like the map, so they have their own words.
      if (kind !== 'portraits') expect(buildPrompt(style, kind, 'a thing')).toContain(style.look);
    }
  });

  it('warns about words that fight the style', () => {
    expect(findClashes('a realistic knight')).toEqual(['realistic']);
    expect(findClashes('a knight with a paintbrush')).toEqual([]);
  });

  it('asks for the right kind of picture', () => {
    const hero = buildArtRequest(style, 'characters', 'knight', { master: 'M', palette: 'P' });
    expect(hero.path).toContain('bitforge');
    expect(hero.body.image_size).toEqual({ width: 64, height: 64 });
    expect(buildArtRequest(style, 'scenes', 'fairy', { master: 'M', palette: 'P' }).path).toContain('pixflux');
    const tile = buildArtRequest({ ...style, tileMaker: 'crisp' }, 'tiles', 'sand', { palette: 'P' });
    expect(tile.body).toMatchObject({ mode: 'crisp', tile_size: { width: 64, height: 64 }, wall_height: 0 });
  });

  it('moves every pixel to the palette and cleans the edges', () => {
    const px = new Uint8ClampedArray(64 * 64 * 4);
    for (let i = 0; i < px.length; i += 4) px.set([i % 256, (i * 7) % 256, (i * 3) % 256, i % 3 ? 255 : 60], i);
    const out = snapToPalette(px, style.palette);
    const checks = checkArt('characters', 64, 64, out, style.palette);
    expect(checks.every((c) => c.ok)).toBe(true);
    expect(checkArt('characters', 64, 64, px, style.palette).some((c) => !c.ok)).toBe(true);
  });

  it('moves tiles without losing or inventing colours', () => {
    const px = new Uint8ClampedArray(32 * 32 * 4).map((_, i) => (i % 4 === 3 ? 255 : (i * 31) % 256));
    const colours = (p: Uint8ClampedArray) => new Set(Array.from({ length: p.length / 4 }, (_, i) => p.slice(i * 4, i * 4 + 3).join()));
    expect(motionFrame(px, 32, 32, 'water', 0)).toEqual(px);
    for (let f = 1; f < MOTION_FRAMES; f++) {
      const w = motionFrame(px, 32, 32, 'water', f);
      expect(w).not.toEqual(px);
      expect([...colours(w)].every((c) => colours(px).has(c))).toBe(true);
    }
  });
});

describe('links left half done', () => {
  it('are listed until everything is chosen', () => {
    const link = { id: 'x', mapId: 'mermaid_cove', when: 'step' as const, steps: [{ do: 'moment' as const, flag: '' }] };
    const before = unmadeMaps(data).length;
    expect(unmadeMaps({ ...data, storyLinks: [...data.storyLinks, link] })).toHaveLength(before + 2);
    const done = { ...link, col: 1, row: 1, steps: [{ do: 'moment' as const, flag: 'stone_moved' }] };
    expect(unmadeMaps({ ...data, storyLinks: [...data.storyLinks, done] })).toHaveLength(before);
  });
});

describe('every kind of link', () => {
  const said = (g: GameSession) => {
    const o = g.overlay;
    skipScene(g);
    return o?.kind === 'say' ? o.text : null;
  };
  /** The starting game with extra links that each say their own name. */
  const withLinks = (...links: Array<Partial<StoryLink> & Pick<StoryLink, 'when' | 'mapId'>>) => ({
    ...data,
    storyLinks: [...data.storyLinks, ...links.map((l) => ({ id: `x_${l.when}`, steps: [{ do: 'say' as const, who: 'kael', text: l.when }], ...l }))],
  });

  it('works in towns: enter, look, chest, crate and use', () => {
    const own = withLinks(
      { when: 'enter', mapId: 'mermaid_cove' },
      { when: 'look', mapId: 'mermaid_cove', target: 'stone' },
      { when: 'use', mapId: 'mermaid_cove', target: 'mermaid' },
      { when: 'chest', mapId: 'oakhaven_town', target: 'courtyard_chest' },
      { when: 'crate', mapId: 'oakhaven_town', target: 'floor_switch' },
    );
    const lance = own.items[0].id;
    own.storyLinks.find((l) => l.id === 'x_use')!.itemId = lance;
    const g = new GameSession(own, { testing: true });
    g.startAt('mermaid_cove');
    expect(said(g)).toBe('enter');
    g.interact(getSolidAt(g.town!, 9, 3)!, { col: 9, row: 3 });
    expect(said(g)).toBe('look');
    g.economy = { ...g.economy, inventory: [{ ...g.economy.inventory[0], itemId: lance }] };
    g.interact(getSolidAt(g.town!, 4, 5)!, { col: 4, row: 5 });
    expect(said(g)).toBe('use');

    g.visitMap('oakhaven_town');
    skipScene(g);
    g.interact(getSolidAt(g.town!, 12, 5)!, { col: 12, row: 5 });
    expect(said(g)).toMatch(/^Found/);
    g.pressedSwitch('floor_switch');
    expect(said(g)).toBe('crate');
  });

  it('works in battle: someone falls, and the battle is lost', () => {
    const g = new GameSession(withLinks({ when: 'fall', mapId: 'sea_cave', target: 'lyra' }, { when: 'lose', mapId: 'sea_cave' }), { testing: true });
    g.startAt('sea_cave');
    skipScene(g);
    let resumed = false;
    g.battleBeat({ fallen: ['lyra'] }, () => { resumed = true; });
    expect(said(g)).toBe('fall');
    expect(resumed).toBe(true);
    g.battle!.outcome = 'defeat';
    g.battleOver();
    while (!(g.overlay?.kind === 'say' && g.overlay.who)) g.advance();
    expect(said(g)).toBe('lose');
  });

  it('a shopkeeper opens a shop with only their own items', () => {
    const base = withLinks({ when: 'talk', mapId: 'mermaid_cove', target: 'mermaid', steps: [{ do: 'say', who: 'mermaid', text: 'Shells and swords!' }] });
    const own = { ...base, townMaps: base.townMaps.map((t) => ({ ...t, things: t.things.map((x) => (x.id === 'mermaid' ? { ...x, sells: ['iron_sword'] } : x)) })) };
    const g = new GameSession(own, { testing: true });
    g.startAt('mermaid_cove');
    const keeper = g.town!.things.find((t) => t.id === 'mermaid')!;
    g.interact(keeper, { col: keeper.col, row: keeper.row });
    expect(g.view).toBe('town');
    skipScene(g);
    expect(g.view).toBe('shop');
    expect(g.stock.map((i) => i.id)).toEqual(['iron_sword']);
    g.closeShop();
    expect(g.view).toBe('town');
    // The old kind of shop still sells everything.
    g.openShop();
    expect(g.stock.length).toBe(data.items.filter((i) => i.kind !== 'story').length);
    expect(usesOf(own, 'items', 'iron_sword').some((u) => u.endsWith('sells it'))).toBe(true);
  });

  it('a hero can stand in a town, look like themselves, and leave when they join', () => {
    const hero = data.characters.find((c) => c.id === 'marcus')!;
    const base = withLinks({ when: 'talk', mapId: 'mermaid_cove', target: 'mermaid', steps: [{ do: 'join', characterId: hero.id }] });
    const own = { ...base, townMaps: base.townMaps.map((t) => ({ ...t, things: t.things.map((x) => (x.id === 'mermaid' ? { ...x, characterId: hero.id, leavesOnJoin: true } : x)) })) };
    const g = new GameSession(own, { testing: true });
    g.startAt('mermaid_cove');
    const there = () => g.town!.things.find((t) => t.id === 'mermaid')!;
    expect([there().name, there().color, there().hidden]).toEqual([hero.name, hero.spritePalette.primary, false]);
    g.interact(there(), { col: there().col, row: there().row });
    skipScene(g);
    expect(there().hidden).toBe(true);
    expect(usesOf(own, 'characters', hero.id)).toContain(own.townMaps.find((t) => t.id === 'mermaid_cove')!.name);
  });

  it('steps can show, hide and move things, give items, bring heroes and open the shop', () => {
    const own = withLinks({
      when: 'look', mapId: 'mermaid_cove', target: 'stone',
      steps: [
        { do: 'move', thingId: 'mermaid', how: 'hide' },
        { do: 'move', thingId: 'stone', how: 'to', col: 10, row: 5 },
        { do: 'item', itemId: data.items[1].id },
        { do: 'join', characterId: 'marcus' },
        { do: 'shop' },
      ],
    });
    const g = new GameSession(own, { testing: true });
    g.startAt('mermaid_cove');
    g.interact(getSolidAt(g.town!, 9, 3)!, { col: 9, row: 3 });
    skipScene(g);
    expect(g.view).toBe('shop');
    expect(g.economy.inventory.some((i) => i.itemId === data.items[1].id)).toBe(true);
    expect(g.roster.activeIds).toContain('marcus');
    g.closeShop();
    skipScene(g);
    expect(getSolidAt(g.town!, 4, 5)).toBeUndefined();
    expect(getSolidAt(g.town!, 10, 5)?.id).toBe('stone');
  });
});

describe('things from the bag', () => {
  it('heal in battle, are gone afterwards, and are kept when they would not help', () => {
    const own = structuredClone(data);
    own.items.push({ id: 'elixir', name: 'Elixir', kind: 'consumable', buyPrice: 1, sellPrice: 0, statBonus: { healHp: 7, mp: 2 } });
    const g = new GameSession(own, { testing: true });
    g.economy = { ...g.economy, inventory: [...g.economy.inventory, { instanceId: 'a', itemId: 'elixir', name: 'Elixir', tier: 0, bonusAtt: 0, bonusDef: 0, bonusMp: 2 }] };
    g.goTo('ch1_frozen_bridge');
    const hero = g.battle!.units.find((u) => u.faction === 'player')!;
    g.battle!.activeUnitId = hero.id;
    expect(g.battle!.performItem('elixir')).toBeNull();
    hero.hp = 3;
    expect(g.battle!.performItem('elixir')).toMatchObject({ actionName: 'Elixir', caster: { hp: 3 } });
    expect(hero.hp).toBe(10);
    expect(g.battle!.performItem('elixir')).toBeNull();
    g.battle!.outcome = 'victory';
    g.battleOver();
    expect(g.economy.inventory.some((i) => i.itemId === 'elixir')).toBe(false);
    expect(g.economy.inventory.some((i) => i.itemId === 'healing_herb')).toBe(true);
  });
});

describe('winning a battle', () => {
  const sent = () => {
    const own = structuredClone(data);
    own.storyLinks.push(
      { id: 'won', mapId: 'ch1_frozen_bridge', when: 'win', steps: [{ do: 'map', mapId: 'mermaid_cove', col: 4, row: 4 }] },
      { id: 'later', mapId: 'mermaid_cove', when: 'talk', target: 'mermaid', onlyIf: [{ flag: 'ch1_cleared' }], steps: [{ do: 'say', who: 'mermaid', text: 'You won!' }] },
    );
    return own;
  };
  const win = (g: GameSession) => { g.battle!.outcome = 'victory'; g.battleOver(); };

  it('shows the scene that follows, then puts the player on the chosen square, where people say something new', () => {
    const g = new GameSession(sent(), { testing: true });
    g.startAt('ch1_frozen_bridge');
    win(g);
    expect(g.view).toBe('stage');
    skipScene(g);
    expect([g.mapId, g.town?.playerCol, g.town?.playerRow]).toEqual(['mermaid_cove', 4, 4]);
    g.interact(g.town!.things.find((t) => t.id === 'mermaid')!, { col: 0, row: 0 });
    expect(g.overlay).toMatchObject({ kind: 'say', text: 'You won!' });
  });

  it('goes straight into another battle after the scene, and the story check knows the next map does not simply begin', () => {
    const own = sent();
    own.storyLinks.find((l) => l.id === 'won')!.steps = [{ do: 'fight', mapId: 'sea_cave' }];
    const g = new GameSession(own, { testing: true });
    g.startAt('ch1_frozen_bridge');
    win(g);
    skipScene(g);
    expect([g.view, g.mapId]).toEqual(['battle', 'sea_cave']);

    own.storyLinks.find((l) => l.id === 'won')!.steps = [{ do: 'map', mapId: 'oakhaven_town' }];
    own.townMaps.forEach((t) => { t.portals = t.portals.filter((p) => p.targetMapId === 'ch1_frozen_bridge'); });
    own.worldMap.portals = [];
    expect(checkStory(own).find((r) => r.stop.id === 'cove')?.problem).toBe('There is no door or scene that leads here.');
  });

  it('starts from talking to someone, who goes back to their usual words once it is won', () => {
    const own = structuredClone(data);
    own.storyLinks.push({ id: 'army', mapId: 'oakhaven_town', when: 'talk', target: 'garrick', steps: [{ do: 'say', who: 'garrick', text: 'I brought my army.' }, { do: 'fight', mapId: 'sea_cave' }] });
    const g = new GameSession(own, { testing: true });
    const talk = () => g.interact(g.town!.things.find((t) => t.id === 'garrick')!, { col: 0, row: 0 });
    g.startAt('oakhaven_town');
    talk();
    expect(g.overlay).toMatchObject({ text: 'I brought my army.' });
    skipScene(g);
    expect(g.mapId).toBe('sea_cave');
    win(g);
    skipScene(g);
    g.visitMap('oakhaven_town');
    talk();
    expect(g.overlay).not.toMatchObject({ text: 'I brought my army.' });
  });

  it('goes on with the story when no place was chosen', () => {
    const g = new GameSession(structuredClone(data), { testing: true });
    g.startAt('ch1_frozen_bridge');
    win(g);
    skipScene(g);
    expect(g.mapId).toBe('mermaid_cove');
    expect([g.town?.playerCol, g.town?.playerRow]).not.toEqual([4, 4]);
  });
});

describe('battle settings from the Workbench', () => {
  const start = (win?: BattleMap['win']) => {
    const own = structuredClone(data);
    if (win) own.battleMaps.find((m) => m.id === 'ch1_frozen_bridge')!.win = win;
    const g = new GameSession(own, { testing: true });
    g.startAt('ch1_frozen_bridge');
    return g.battle!;
  };

  it('can be won by beating one enemy or by lasting long enough', () => {
    const boss = start({ kind: 'target', characterId: 'boss_varn' });
    boss.units.find((u) => u.characterId !== 'boss_varn' && u.faction === 'enemy')!.alive = false;
    boss['checkOutcome']();
    expect(boss.outcome).toBe('ongoing');
    boss.units.find((u) => u.characterId === 'boss_varn')!.alive = false;
    boss['checkOutcome']();
    expect(boss.outcome).toBe('victory');

    const last = start({ kind: 'survive', turns: 3 });
    last.turnNumber = 3;
    last['checkOutcome']();
    expect(last.outcome).toBe('ongoing');
    last.turnNumber = 4;
    last['checkOutcome']();
    expect(last.outcome).toBe('victory');
  });

  it('a behaviour you made changes how an enemy acts', () => {
    const b = start();
    const foe = b.units.find((u) => u.faction === 'enemy' && !u.skills.includes('heal'))!;
    foe.stats = { ...foe.stats, mov: 2 }; // too slow to reach anyone this turn
    const act = (p: Partial<AIProfileDef>) => {
      foe.aiProfile = 'mine';
      const mine = { ...data.aiProfiles[0], id: 'mine', aggression: 100, guardRadius: 0, stays: undefined, ...p };
      const { moveTo } = decideEnemyAction(foe, b.units, b.map, b.runtimeTiles, b.tileRegistry, b.skillRegistry, [mine]);
      return moveTo.col !== foe.col || moveTo.row !== foe.row;
    };
    expect(act({})).toBe(true);
    expect(act({ stays: true })).toBe(false);
    expect(act({ guardRadius: 1 })).toBe(false);
    expect(act({ aggression: 0 })).toBe(false);
  });
});

describe('questions, answers and conditions', () => {
  const ask = (answers: Array<{ text: string; steps: StoryLink['steps'] }>) => ({ do: 'ask' as const, who: 'elder', text: 'Will you help?', answers });
  const person = data.townMaps[0].things.find((t) => t.kind === 'person')!;
  const talk = (id: string, steps: StoryLink['steps'], onlyIf?: StoryLink['onlyIf']): StoryLink => ({ id, mapId: data.townMaps[0].id, when: 'talk', target: person.id, onlyIf, steps });
  const play = (links: StoryLink[]) => {
    const g = new GameSession({ ...data, storyLinks: links }, { testing: true });
    g.startAt(data.townMaps[0].id);
    const speak = () => g.interact({ ...person, hidden: false, opened: false, asleep: false, home: person }, person);
    return { g, speak };
  };
  const question = talk('q', [
    ask([
      { text: 'Yes', steps: [{ do: 'moment', flag: 'promised' }, { do: 'gold', amount: 10 }] },
      { text: 'No', steps: [{ do: 'say', who: person.id, text: 'A pity.' }] },
    ]),
    { do: 'say', who: person.id, text: 'Farewell.' },
  ]);

  it('plays only the chosen answer, then the rest of the talk', () => {
    const { g, speak } = play([question]);
    speak();
    expect(g.overlay).toMatchObject({ kind: 'ask', answers: ['Yes', 'No'] });
    g.answer(1);
    expect(g.overlay).toMatchObject({ kind: 'say', text: 'A pity.' });
    g.advance();
    expect(g.overlay).toMatchObject({ kind: 'say', text: 'Farewell.' });
    g.advance();
    expect(g.playing).toBe(false);
    expect(g.story.flags).not.toContain('promised');
  });

  it('still gives the present when the player says no first, and only once', () => {
    const { g, speak } = play([question]);
    const gold = g.economy.gold;
    speak(); g.answer(1); skipScene(g);
    speak(); g.answer(0); skipScene(g);
    expect(g.economy.gold).toBe(gold + 10);
    speak(); g.answer(0); skipScene(g);
    expect(g.economy.gold).toBe(gold + 10);
    expect(g.story.flags).toContain('promised');
  });

  it('shows a long question in full before the answers', () => {
    const { g, speak } = play([talk('q', [{ ...ask([{ text: 'Yes', steps: [] }]), text: 'word '.repeat(60) }])]);
    speak();
    expect(g.overlay?.kind).toBe('say');
    g.advance();
    while (g.overlay?.kind === 'say') g.advance();
    expect(g.overlay?.kind).toBe('ask');
  });

  it('waits for every condition, and for things that have not happened', () => {
    const say = (text: string): StoryLink['steps'] => [{ do: 'say', who: person.id, text }];
    const { g, speak } = play([talk('a', say('first')), talk('b', say('both'), [{ flag: 'x' }, { flag: 'y' }]), talk('c', say('x, no z'), [{ flag: 'x' }, { flag: 'w' }, { flag: 'z', not: true }])]);
    const hears = (...flags: string[]) => { g.story = { ...g.story, flags }; speak(); const o = g.overlay; skipScene(g); return o && 'text' in o ? o.text : ''; };
    expect(hears('x')).toBe('first');
    expect(hears('x', 'y')).toBe('both');
    expect(hears('x', 'y', 'w')).toBe('x, no z');
    expect(hears('x', 'y', 'w', 'z')).toBe('both');
  });

  it('puts a whole village to sleep and wakes it again', () => {
    const { mapId } = talk('a', []);
    const { g, speak } = play([talk('a', [{ do: 'sleep', who: EVERYONE, mapId }, { do: 'say', who: 'storyteller', text: 'Silence.' }])]);
    const people = () => g.town!.things.filter((t) => t.kind === 'person');
    speak();
    // The scene waits while the souls leave.
    expect(g.overlay?.kind).toBe('watch');
    expect(people().every((t) => t.asleep)).toBe(true);
    skipScene(g);
    // Asleep, nobody says their lines, and a saved game remembers it.
    const before = g.story.fired.length;
    g.interact(people().find((t) => t.id === person.id)!, person);
    expect(g.overlay).toMatchObject({ kind: 'say', who: '' });
    expect(g.story.fired.length).toBe(before);
    skipScene(g);
    g.tryLink(talk('one', [{ do: 'sleep', who: person.id, mapId, wake: true }]));
    skipScene(g);
    expect(g.story.things[mapId][person.id].asleep).toBe(false);
    expect(brokenPointers({ ...data, storyLinks: [talk('b', [{ do: 'sleep', who: 'nobody', mapId }])] })).toHaveLength(1);
  });

  it('reads the older way of writing one condition', () => {
    expect(StoryLinkSchema.parse({ ...talk('a', []), onlyIf: 'x' }).onlyIf).toEqual([{ flag: 'x' }]);
  });

  it('finds flags, battles and items inside answers', () => {
    const d = { ...data, storyLinks: [talk('q', [ask([{ text: 'Yes', steps: [ask([{ text: 'Sure', steps: [{ do: 'moment', flag: 'deep' }, { do: 'item', itemId: data.items[0].id }] }])] }])])] };
    expect(switchedOnBy(d, 'deep')).toHaveLength(1);
    expect(usesOf(d, 'items', data.items[0].id).some((u) => u.startsWith('Scene'))).toBe(true);
    expect(startsFight(talk('f', [ask([{ text: 'Fight', steps: [{ do: 'fight', mapId: 'b' }] }])]), 'b')).toBe(true);
  });

  it('knows when a talk can never be used', () => {
    const a = talk('a', [], [{ flag: 'x' }]);
    expect(hiddenBy([a, talk('b', [])], a)?.id).toBe('b');
    expect(hiddenBy([a, talk('b', [], [{ flag: 'x' }, { flag: 'y' }])], a)).toBeUndefined();
  });

  it('tries one talk by itself, with what it waits for already done', () => {
    const { g } = play([]);
    g.tryLink({ ...question, onlyIf: [{ flag: 'won' }] });
    g.answer(0);
    skipScene(g);
    expect(g.story.flags).toEqual(['won', 'promised']);
    expect(g.tried?.map((x) => x.do)).toEqual(['ask', 'moment', 'gold', 'say']);
    g.tryLink(talk('f', [{ do: 'fight', mapId: data.battleMaps[0].id }]));
    expect(g.tried?.map((x) => x.do)).toEqual(['fight']);
  });
});
