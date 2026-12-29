import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GameDataSchema, loadValidatedGameData } from '../data';
import { BattleEngine } from './battleEngine';
import { mulberry32 } from './testRng';
import { heroesAt, playOnce } from './difficulty';
import { createInitialEconomyState } from './economy';
import { buildForce, canWear, toCandidates } from './force';
import { NO_GAINS } from './growth';
import { canPay, costOf, pay, rollKitLevel, skillIdsOf, usualGains } from './kit';
import { createInitialRoster, getMemberTitle, getPromotionOptions, promoteMember } from './roster';
import { TEST_MAP } from './testMap';

/** Everything else is tested on the fixed cast in src/testData. This is the real game. */
const real = (name: string) => JSON.parse(fs.readFileSync(`src/data/${name}.json`, 'utf8'));
const data = GameDataSchema.parse({
  ...loadValidatedGameData(),
  characters: real('characters'), skills: real('skills'), items: real('items'), disciplines: real('disciplines'), comboTitles: real('combo-titles'),
  storyLinks: real('story_links'), storyFlags: real('story_flags'), townMaps: real('town_maps'), settings: real('game_settings'),
});
const heroes = data.characters.filter((c) => c.faction === 'player');
const by = (id: string) => heroes.find((c) => c.id === id)!;
const skill = (id: string) => data.skills.find((s) => s.id === id)!;

describe('The heroes from the spreadsheet', () => {
  it('are thirty, led by Amos, each with their own kit', () => {
    expect(heroes).toHaveLength(30);
    expect(heroes.filter((c) => c.isLeader).map((c) => c.id)).toEqual(['amos']);
    for (const c of heroes) expect(c.kit!.skills.length + c.kit!.passives.length, c.name).toBeGreaterThan(1);
  });

  it('four of them join already promoted', () => {
    expect(heroes.filter((c) => c.kit!.startsPromoted).map((c) => c.id).sort()).toEqual(['bastion', 'kados', 'teodor', 'zath']);
    for (const id of ['bastion', 'kados', 'teodor', 'zath']) expect(by(id).promotions ?? []).toHaveLength(0);
  });

  it('everyone can use the weapon they start with', () => {
    for (const c of heroes) if (c.gear?.weaponId) expect(canWear(data.items.find((i) => i.id === c.gear!.weaponId), [], c.kit), c.name).toBe(true);
    expect(canWear(data.items.find((i) => i.id === 'iron_axe'), [], by('tristran').kit)).toBe(false);
  });

  it('fight the first battle without anything breaking, whoever is sent', () => {
    for (let i = 0; i < heroes.length; i += 4) {
      const force = heroesAt(data, ['amos', ...heroes.slice(i, i + 4).map((c) => c.id)], 20);
      const game = playOnce(data, TEST_MAP, force, mulberry32(i + 1));
      expect(game.rounds).toBeGreaterThan(0);
    }
  });

  it('shoot from where their weapon reaches', () => {
    const range = (id: string, reach?: number) => heroesAt({ ...data, items: data.items.map((i) => ({ ...i, reach })) }, [id], 1)[0].weaponRange;
    expect(range('rook')).toEqual([2, 3]);
    expect(range('rook', 2)).toEqual([2, 2]);
    expect(range('fizzle')).toEqual([1, 2]);
    expect(range('thane')).toEqual([1, 1]);
  });

  it('never offer a skill in battle that the game cannot do yet', () => {
    const force = heroesAt(data, heroes.slice(0, 12).map((c) => c.id), 40);
    const e = new BattleEngine(TEST_MAP, data.tiles, data.characters, data.disciplines, data.comboTitles, data.skills, false, force);
    for (const u of e.units) for (const id of u.skills) expect(skill(id).soon, id).toBeFalsy();
  });
});

describe('Levels and promotion', () => {
  it('give something at every level and end near the usual', () => {
    for (const c of heroes) {
      const rng = mulberry32(7);
      let sum = { ...NO_GAINS };
      for (let up = 1; up <= 39; up++) {
        const got = rollKitLevel(c.kit!, up, sum, rng);
        expect(got.hp + got.mp + got.att + got.def + got.agi, c.name).toBeGreaterThan(0);
        sum = { hp: sum.hp + got.hp, mp: sum.mp + got.mp, att: sum.att + got.att, def: sum.def + got.def, agi: sum.agi + got.agi };
      }
      const usual = usualGains(c.kit!, 39);
      for (const k of ['hp', 'mp'] as const) expect(sum[k], `${c.name} ${k}`).toBeGreaterThanOrEqual(usual[k] - 6);
      for (const k of ['att', 'def', 'agi'] as const) expect(sum[k], `${c.name} ${k}`).toBeGreaterThanOrEqual(usual[k] - 4);
    }
  });

  it('open the promoted skills only after promoting', () => {
    const tristran = by('tristran').kit!;
    const at = (promoted: boolean) => skillIdsOf({ kit: tristran, disciplines: [], level: 40, promoted }, []);
    expect(at(true).length).toBeGreaterThan(at(false).length);
    const start = createInitialRoster(toCandidates(data.characters));
    const ready = { ...start, progress: { ...start.progress, amos: { level: 10, exp: 0, gains: NO_GAINS } } };
    expect(getMemberTitle(ready, 'amos', data.comboTitles)).toBe('Mouse Fighter');
    const [option] = getPromotionOptions(ready, 'amos', data.disciplines, data.comboTitles);
    expect(option.resultingTitle).toBe('Mouse Knight');
    const done = promoteMember(ready, 'amos', option.disciplineId, data.disciplines, data.comboTitles, data.settings.promoteLevel);
    expect(getMemberTitle(done.state, 'amos', data.comboTitles)).toBe('Mouse Knight');
    expect(buildForce(data.characters, done.state, createInitialEconomyState(data.items, heroes), data.items).find((f) => f.id === 'amos')!.promoted).toBe(true);
  });
});

describe('Paying for skills', () => {
  it('takes health from those without magic, but never the last point', () => {
    const hurt = { hp: 2, mp: 0, stats: { hp: 40, mp: 0 } };
    const dear = data.skills.find((s) => s.hpPct && !s.mpCost)!;
    expect(costOf(dear, hurt).hp).toBeGreaterThan(1);
    expect(canPay(dear, hurt)).toBe(true);
    const giveBack = pay(dear, hurt);
    expect(hurt.hp).toBe(1);
    giveBack();
    expect(hurt.hp).toBe(2);
  });

  it('takes magic from casters', () => {
    const mage = { hp: 10, mp: 1, stats: { hp: 10, mp: 8 } };
    expect(canPay(skill('blaze_1'), mage)).toBe(skill('blaze_1').mpCost <= 1);
    expect(costOf(skill('blaze_1'), mage)).toEqual({ mp: skill('blaze_1').mpCost, hp: 0 });
  });
});
