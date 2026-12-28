import type { CharacterDef, CutsceneConfig, CutsceneTiming, Skill } from '../schemas/gameSchemas';
import type { BattleCutscenePayload, CastTarget, CutsceneUnit } from './battleEngine';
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

  if (skill && !skill.effects.includes('dash_move')) {
    const supportive = skill.effects.includes('heal') || skill.effects.includes('apply_haste');
    const heals = skill.effects.includes('heal');
    const damage = !supportive && skill.power > 0 ? (outcome === 'ko' ? t.maxHp : Math.min(t.maxHp - 1, skill.power)) : 0;
    const gained = heals ? Math.min(skill.power, t.maxHp - 1) : 0;
    const hpBefore = heals ? t.maxHp - gained : t.maxHp;
    const note = heals
      ? `+${gained}`
      : damage > 0
        ? `-${damage}`
        : skill.effects.includes('apply_haste')
          ? 'FASTER'
          : 'SLOWER';
    const line = heals
      ? `${t.name} recovers ${gained} health.`
      : damage > 0
        ? `${t.name} takes ${damage} damage.`
        : `${t.name} ${supportive ? 'speeds up' : 'slows down'}!`;
    return {
      kind: 'spell',
      skillId: skill.id,
      actionName: skill.name,
      element: skill.element,
      spot: spotFor(a.look, skill),
      caster: a,
      targets: [{ ...t, hp: t.maxHp - damage, hpBefore, note, line, ko: damage >= t.maxHp }],
      message: `${a.name} casts ${skill.name}!`,
      after: a.faction === 'player' ? [`${a.name} gains 10 experience.`] : [],
    };
  }

  const base = Math.max(1, actor.stats.att - target.stats.def) + (skill?.power ?? 0);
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
    isCharge: Boolean(skill),
    reactionBanner: null,
    strikes,
    totalDamage,
    defenderKo: hpAfter <= 0,
    after: a.faction === 'player' && totalDamage > 0 ? [`${a.name} gains ${hpAfter <= 0 ? 24 : 9} experience.`] : [],
  };
}
