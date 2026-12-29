import type { CharacterDef, CutsceneConfig, CutsceneTiming, Skill } from '../schemas/gameSchemas';
import type { BattleCutscenePayload, CastTarget, CutsceneUnit } from './battleEngine';
import { CONDITIONS, wardsOf } from './conditions';
import { isKind } from './spells';
import { lookOf, spotFor, type Weapon } from './looks';

/** A skill's own timing if it has one, otherwise the default for that kind of action. */
export function resolveCutsceneTiming(
  payload: BattleCutscenePayload,
  config: CutsceneConfig,
  skills: ReadonlyMap<string, Skill>,
): CutsceneTiming {
  const own = payload.skillId ? skills.get(payload.skillId)?.cutsceneTiming : undefined;
  return own ?? config[payload.kind === 'steal' ? 'attack' : payload.kind];
}

export type PreviewOutcome = 'hit' | 'crit' | 'miss' | 'double' | 'ko';

/** `'attack'`, `'herb'`, or a skill id. */
export type PreviewAction = string;

function unitOf(c: CharacterDef, weapon: Weapon): CutsceneUnit {
  return {
    id: c.id,
    name: c.name,
    faction: c.faction,
    level: c.level,
    look: lookOf(c),
    weapon,
    hp: c.stats.hp,
    maxHp: c.stats.hp,
    mp: c.stats.mp,
    maxMp: c.stats.mp,
  };
}

/**
 * Builds a made-up cutscene for the Workbench preview. Damage numbers are
 * illustrative only; the real battle uses the combat rules.
 */
export function buildPreviewCutscene(
  actor: CharacterDef,
  target: CharacterDef,
  action: PreviewAction,
  outcome: PreviewOutcome,
  skills: ReadonlyMap<string, Skill>,
  weapon: Weapon = { kind: 'sword' },
  foeWeapon: Weapon = { kind: 'sword' },
): BattleCutscenePayload {
  const a = unitOf(actor, weapon);
  const t = unitOf(target, foeWeapon);
  const skill = skills.get(action);

  if (action === 'herb') {
    const me: CastTarget = { ...a, hp: a.maxHp, hpBefore: Math.max(1, a.maxHp - 10), note: '+10', line: `${a.name} recovers 10 health.`, ko: false };
    return {
      kind: 'item',
      actionName: 'Healing Herb',
      element: 'holy',
      caster: { ...a, hp: me.hpBefore },
      targets: [me],
      message: `${a.name} uses Healing Herb (+10 HP).`,
      after: [],
    };
  }

  if (skill?.effects.includes('steal')) {
    const got = outcome !== 'miss';
    return { kind: 'steal', skillId: skill.id, actionName: skill.name, thief: a, victim: t, itemName: 'Healing Herb', got, after: a.faction === 'player' ? [`${a.name} gains ${got ? 10 : 2} experience.`] : [] };
  }

  const oneBlow = Boolean(skill?.shape === 'single' && (skill.effects.includes('strike') || skill.effects.includes('execute')));
  if (skill && !skill.effects.includes('dash_move') && !oneBlow) {
    const has = (e: Skill['effects'][number]) => skill.effects.includes(e);
    // The other one is a friend for a spell that only helps, and an enemy for the rest.
    const friend = isKind(skill);
    const gained = friend && has('heal') ? Math.min(skill.power, t.maxHp - 1) : 0;
    const harm = has('strike') ? Math.max(1, Math.round(((actor.stats.att - target.stats.def) * (skill.blow?.pct ?? 100)) / 100)) : skill.power;
    const damage = !friend && (has('damage') || has('strike')) && harm > 0 ? (outcome === 'ko' ? t.maxHp : Math.min(t.maxHp - 1, harm)) : 0;
    const hpBefore = t.maxHp - gained;
    const own: Partial<Record<Skill['effects'][number], [string, string]>> = {
      cure_poison: ['CURED', `${t.name} is cured!`], dispel: ['DISPELLED', `The magic on ${t.name} is gone!`], revive: ['+10', `${t.name} is back on their feet!`], kill_chance: ['RESISTS', `${t.name} holds on to life.`],
    };
    const shown: Array<[string, string]> = [
      ...skill.effects.flatMap((e) => (own[e] ? [own[e]!] : [])),
      ...(damage ? [[`-${damage}`, `${t.name} takes ${damage} damage.`] as [string, string]] : []),
      ...(!friend && has('apply_slow') ? [['SLOWER', `${t.name} slows down!`] as [string, string]] : []),
      ...(has('condition') ? (skill.gives ?? []).map((g) => [CONDITIONS[g.id].name.toUpperCase(), `${t.name} ${CONDITIONS[g.id].says}`] as [string, string]) : []),
      ...(gained ? [[`+${gained}`, `${t.name} recovers ${gained} health.`] as [string, string]] : []),
      ...(friend && has('apply_haste') ? [['FASTER', `${t.name} speeds up!`] as [string, string]] : []),
    ];
    return {
      kind: 'spell',
      skillId: skill.id,
      actionName: skill.name,
      ...(has('strike') ? { physical: true } : {}),
      element: skill.element,
      spot: spotFor(a.look, skill),
      caster: { ...a, mp: a.mp! - Math.min(a.mp!, skill.mpCost), mpBefore: a.mp },
      targets: shown.length ? [{ ...t, wards: wardsOf((skill.gives ?? []).map((g) => ({ id: g.id, element: skill.element }))), hp: t.maxHp - damage, hpBefore, note: shown.map((x) => x[0]).join(' '), line: shown.map((x) => x[1]).join(' '), ko: damage >= t.maxHp }] : [],
      message: has('transform_tile') ? 'The ground changes!' : `${skill.name}!`,
      after: a.faction === 'player' ? [`${a.name} gains 10 experience.`] : [],
    };
  }

  const base = Math.max(1, Math.round((Math.max(1, actor.stats.att - target.stats.def) * (skill?.blow?.pct ?? 100)) / 100)) + (skill?.power ?? 0);
  const strikes =
    outcome === 'miss'
      ? [{ hit: false, crit: false, damage: 0 }]
      : outcome === 'double'
        ? [{ hit: true, crit: false, damage: base }, { hit: true, crit: false, damage: base }]
        : outcome === 'ko'
          ? [{ hit: true, crit: false, damage: t.maxHp }]
          : [{ hit: true, crit: outcome === 'crit', damage: outcome === 'crit' ? base * 2 : base }];
  const totalDamage = strikes.reduce((sum, s) => sum + s.damage, 0);
  const hpAfter = Math.max(0, t.maxHp - totalDamage);
  return {
    kind: 'attack',
    ranged: !skill && actor.weaponRange[1] > 1,
    skillId: skill?.id,
    attacker: a,
    defender: t,
    defenderHpAfter: hpAfter,
    skillName: skill?.name ?? 'Attack',
    isCharge: Boolean(skill && (!oneBlow || skill.blow?.arrives)),
    strikes,
    totalDamage,
    defenderKo: hpAfter <= 0,
    after: a.faction === 'player' && totalDamage > 0 ? [`${a.name} gains ${hpAfter <= 0 ? 24 : 9} experience.`] : [],
  };
}
