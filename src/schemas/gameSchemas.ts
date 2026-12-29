import { EMOTES } from '../engine/emotes';
import { z } from 'zod';

export const StatBlockSchema = z.object({
  hp: z.number().int().positive(),
  mp: z.number().int().nonnegative(),
  att: z.number().int().nonnegative(),
  def: z.number().int().nonnegative(),
  agi: z.number().int().nonnegative(),
  mov: z.number().int().positive(),
});

export const StatGrowthRangeSchema = z.object({
  hp: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]),
  mp: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]),
  att: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]),
  def: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]),
  agi: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]),
});

export const MovementClassSchema = z.enum(['foot', 'mounted', 'flyer', 'aquatic', 'swimmer']);
export const TargetingShapeSchema = z.enum(['single', 'tile', 'line', 'cone', 'diamond', 'arc', 'adjacent', 'all']);
export const ElementSchema = z.enum(['none', 'ice', 'fire', 'earth', 'holy', 'lightning', 'shadow']);
export const HazardTypeSchema = z.enum(['none', 'swept', 'instant_death']);
export const AIProfileIdSchema = z.enum([
  'aggressive',
  'guard_zone',
  'support_caster',
  'boss_stationary',
]);

export const DisciplineSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  movementClass: MovementClassSchema.optional(),
  growthRanges: StatGrowthRangeSchema,
  unlocks: z.array(
    z.object({
      level: z.number().int().positive(),
      skillId: z.string().min(1),
    }),
  ),
});

export const ComboTitleSchema = z.object({
  disciplines: z.array(z.string().min(1)).min(1).max(3),
  title: z.string().min(1),
});

export const VfxStepSchema = z.object({
  cmd: z.enum(['windup', 'dash', 'vfx', 'sfx', 'hit_flash', 'damage', 'shake']),
  durationMs: z.number().int().min(40).max(3000),
  label: z.string().optional(),
});

const PhaseMs = z.number().int().min(0).max(5000);

/** Length of each beat of a battle cutscene, in milliseconds. */
export const CutsceneTimingSchema = z.object({
  introMs: PhaseMs,
  windupMs: PhaseMs,
  strikeMs: PhaseMs,
  impactMs: PhaseMs,
  recoverMs: PhaseMs,
  holdMs: PhaseMs,
});

/** Defaults per action type. A skill may override with its own `cutsceneTiming`. */
export const CutsceneConfigSchema = z.object({
  attack: CutsceneTimingSchema,
  spell: CutsceneTimingSchema,
  item: CutsceneTimingSchema,
});

/** Where a spell takes shape, and which way it reaches its target. */
export const SpellSpotSchema = z.enum(['hand', 'head', 'ground', 'sky']);
export type SpellSpot = z.infer<typeof SpellSpotSchema>;

export const ConditionIdSchema = z.enum([
  'poisoned', 'plagued', 'burning', 'asleep', 'frozen', 'stunned', 'confused', 'charmed', 'afraid', 'taunted', 'pinned', 'weakened', 'corroded',
  'boosted', 'shielded', 'iced', 'hasted', 'charged', 'warded', 'favored', 'protected', 'smoked', 'vanished', 'venomous', 'shelled',
]);
export type ConditionId = z.infer<typeof ConditionIdSchema>;

/** How a weapon skill differs from a normal attack. */
export const BlowSchema = z.object({
  /** Damage, out of 100 for a normal attack. */
  pct: z.number().int().positive(),
  /** Damage instead, when a friend stands on the other side of them. */
  flankPct: z.number().int().positive().optional(),
  /** Part of their Defense that does not count, out of 100. */
  pierce: z.number().int().min(0).max(100).optional(),
  times: z.number().int().min(1).max(4).optional(),
  /** Squares they are pushed back. */
  push: z.number().int().positive().optional(),
  /** Part of the damage that heals the attacker, out of 100. */
  drains: z.number().int().positive().optional(),
  /** Gets to them first: over everyone, or appearing behind them. */
  arrives: z.enum(['dive', 'behind']).optional(),
  /** Struck by hand, even from two squares away. */
  close: z.boolean().optional(),
});
export type Blow = z.infer<typeof BlowSchema>;

export const SkillSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  mpCost: z.number().int().nonnegative(),
  /** What those without magic pay instead: a part of their full health, out of 100. */
  hpPct: z.number().int().min(1).max(100).optional(),
  range: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]),
  shape: TargetingShapeSchema,
  /** How far a diamond spreads from its middle, or how deep a cone goes. */
  size: z.number().int().min(1).max(9).optional(),
  /** Designed, but the game cannot do it yet. Nobody can use it in battle. */
  soon: z.boolean().optional(),
  element: ElementSchema,
  power: z.number().int().nonnegative(),
  effects: z.array(
    z.enum([
      'damage',
      'heal',
      'dash_move',
      'transform_tile',
      'apply_haste',
      'apply_slow',
      'egress',
      'steal',
      'strike',
      'condition',
      'drain',
      'restore',
      'cure_poison',
      'dispel',
      'revive',
      'sacrifice',
      'kill_chance',
      'cloud',
      'execute',
      'pull',
      'teleport',
    ]),
  ),
  /** What it leaves on them, and for how many of their turns. Without a number it stays until cured. */
  gives: z.array(z.object({ id: ConditionIdSchema, turns: z.number().int().positive().optional() })).optional(),
  blow: BlowSchema.optional(),
  /** Part of full health and magic given back, out of 100. Below zero it costs that much. */
  restores: z.object({ hp: z.number().optional(), mp: z.number().optional() }).optional(),
  /** Picked when it is used. */
  choices: z.array(ElementSchema).optional(),
  /** Only works on them. */
  only: z.enum(['undead']).optional(),
  /** Only by someone who has not moved this turn. */
  still: z.boolean().optional(),
  oncePerBattle: z.boolean().optional(),
  description: z.string(),
  /** Rounds that ground changed by this spell stays changed. Left out, the tile decides. */
  groundTurns: z.number().int().min(1).max(99).optional(),
  timeline: z.array(VfxStepSchema).optional(),
  /** Left out, it is in their hand. */
  appears: SpellSpotSchema.optional(),
  cutsceneTiming: CutsceneTimingSchema.optional(),
});

/** Movement drawn by the game itself, so moving water and grass need no extra art. */
export const TileMotionSchema = z.enum(['none', 'water', 'sway', 'flicker', 'sparkle']);

export const TileDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  code: z.string().length(1),
  defBonusPct: z.number().int().min(-50).max(100),
  moveCosts: z.object({
    foot: z.number().positive().nullable(),
    mounted: z.number().positive().nullable(),
    flyer: z.number().positive().nullable(),
    aquatic: z.number().positive().nullable(),
  }),
  transforms: z
    .record(
      z.string(),
      z.object({
        into: z.string().min(1),
        durationTurns: z.number().int().positive().nullable(),
      }),
    )
    .default({}),
  revertHazard: HazardTypeSchema.default('none'),
  palette: z.object({
    base: z.string(),
    accent: z.string(),
    highlight: z.string(),
  }),
  assetId: z.string().optional(),
  /** What is behind people who fight here. Left out, a simple scene is made from the tile. */
  fightAssetId: z.string().optional(),
  motion: TileMotionSchema.optional(),
  /** Soft edges: 3 (grass) grows over 2 (a path), which grows over 1 (water). Left out, its edges stay straight. */
  edge: z.number().int().min(1).max(3).optional(),
  /** Stands on top of the ground, like a tree, instead of being the ground. */
  stands: z.boolean().optional(),
  /** Stands close together in many sizes, like the trees of a forest. */
  forest: z.boolean().optional(),
  /** Picks its own corners and edges from its neighbours. "block" has 3 by 3 pieces, "row" has 3 beside each other. */
  joins: z.enum(['block', 'row']).optional(),
  /** Part of the outside of a house: roofs, doors, windows. Lifts when the player walks in. */
  roof: z.boolean().optional(),
  /** Low enough to talk across, like a shop counter. */
  talkOver: z.boolean().optional(),
  /** The tile set it is kept in, by name. */
  set: z.string().optional(),
});

export const PaletteSchema = z.object({
  primary: z.string(),
  secondary: z.string(),
  cape: z.string(),
  accent: z.string(),
});

/** Where a weapon goes in one battle picture. x and y run from 0 to 1; angle 0 points up and turns clockwise. */
export const HandMarkSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  angle: z.number().min(-360).max(360),
  /** The weapon is drawn behind the body. */
  behind: z.boolean().optional(),
  /** Where a shield sits on the other arm. */
  shield: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional(),
});

const PoseSheetSchema = z.object({ assetId: z.string().min(1), marks: z.array(HandMarkSchema) });

/** One sheet of 14 battle pictures, and 4 more for any other way of attacking. */
export const BattleArtSchema = PoseSheetSchema.extend({
  attacks: z.object({ thrust: PoseSheetSchema.optional(), throw: PoseSheetSchema.optional(), shoot: PoseSheetSchema.optional(), bare: PoseSheetSchema.optional() }).optional(),
});

/** How someone gets to the one they hit. The game moves them, so it needs no pictures. */
export const TravelSchema = z.enum(['leap', 'swoop', 'glide', 'charge', 'stay']);
export type Travel = z.infer<typeof TravelSchema>;
/** The mark a hit leaves for a moment. */
export const HitLookSchema = z.enum(['slash', 'claw', 'bite', 'slap', 'sting']);
export type HitLook = z.infer<typeof HitLookSchema>;

/** Something drawn only for them: a row of pictures. */
export const OwnMoveSchema = z.object({
  words: z.string(),
  assetId: z.string().min(1),
  /** How many pictures are in the row. */
  pictures: z.number().int().positive(),
  /** Where the weapon is in each. Nothing where the hand cannot be seen. */
  marks: z.array(HandMarkSchema.nullable()),
  /** Pictures left out. */
  skip: z.array(z.number().int().nonnegative()).optional(),
  /** The picture in which the blow lands. */
  hit: z.number().int().nonnegative(),
});
export type OwnMove = z.infer<typeof OwnMoveSchema>;
/** Their special one, used only now and then. */
export const SignatureSchema = OwnMoveSchema.extend({
  /** `crit`, `always`, or the id of a spell. */
  when: z.string().min(1),
  /** How they get there for this move, when it is not their usual way. */
  travel: TravelSchema.optional(),
});
export type Signature = z.infer<typeof SignatureSchema>;

/**
 * `cheap` is how someone with Cheap Shot bursts into a friend's fight, and `steal` how a thief reaches in.
 * `attack2` to `attack5` are other ways to attack: one is picked at random each time, only for looks.
 */
const OwnMovesSchema = z.object({ rest: OwnMoveSchema, attack: OwnMoveSchema, attack2: OwnMoveSchema, attack3: OwnMoveSchema, attack4: OwnMoveSchema, attack5: OwnMoveSchema, cheap: OwnMoveSchema, steal: OwnMoveSchema, cast: OwnMoveSchema, hurt: OwnMoveSchema, fallen: OwnMoveSchema }).partial().optional();

/** One of the three things a hero can become. */
export const PromotionSchema = z.object({
  disciplineId: z.string().min(1),
  name: z.string().default(''),
  /** New colours only; new colours plus one thing added to every picture; or a new set of pictures. */
  look: z.enum(['colors', 'extra', 'new']).default('colors'),
  palette: PaletteSchema,
  /** What is added, or what the new look is. */
  artWords: z.string().optional(),
  /** Finished pictures that nothing may replace until they are unlocked. */
  picturesLocked: z.boolean().optional(),
  frontAssetId: z.string().optional(),
  backAssetId: z.string().optional(),
  assetId: z.string().optional(),
  portraitAssetId: z.string().optional(),
  battleArt: BattleArtSchema.optional(),
  /** Moments drawn only for this new look, such as wings beating at rest. */
  moves: OwnMovesSchema,
});

/** Something a monster has on them, which a hero may be able to steal. */
export const CarriedSchema = z.object({
  itemId: z.string().min(1),
  steal: z.enum(['easy', 'normal', 'hard', 'never']).default('normal'),
  /** They drop it when beaten. One-of-a-kind items always are. */
  drops: z.boolean().optional(),
});
export type Carried = z.infer<typeof CarriedSchema>;
const GearSchema = z.object({ weaponId: z.string().optional(), shieldId: z.string().optional(), itemIds: z.array(z.string()).optional() });

/** The chance of +0, +1, +2 and +3 at each level. */
const OddsSchema = z.tuple([z.number(), z.number(), z.number(), z.number()]);
const WhenSchema = { level: z.number().int().positive(), promoted: z.boolean().optional() };
/** What makes a hero who they are. Comes from the design spreadsheet, see scripts/load_sheet.py. */
export const KitSchema = z.object({
  className: z.string().min(1),
  weapons: z.array(z.lazy(() => WeaponKindSchema)),
  skills: z.array(z.object({ skillId: z.string().min(1), ...WhenSchema })),
  passives: z.array(z.object({ name: z.string().min(1), ...WhenSchema })),
  growth: z.object({ hp: OddsSchema, mp: OddsSchema, att: OddsSchema, def: OddsSchema, agi: OddsSchema }),
  /** Goes up when a level would give nothing. */
  favorite: z.enum(['hp', 'mp', 'att', 'def', 'agi']),
  /** Attack added by bare fists: early, middle and late in the game. */
  fists: z.tuple([z.number(), z.number(), z.number()]).optional(),
  /** Joins the Force already promoted. */
  startsPromoted: z.boolean().optional(),
});
export type Kit = z.infer<typeof KitSchema>;

export const CharacterDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  faction: z.enum(['player', 'enemy']),
  isLeader: z.boolean().default(false),
  isBoss: z.boolean().default(false),
  level: z.number().int().positive(),
  /** Hurt by what only works on the undead. */
  undead: z.boolean().optional(),
  /** Monsters only: their class. Heroes have a kit instead. */
  disciplines: z.array(z.string().min(1)).max(3),
  kit: KitSchema.optional(),
  movementClass: MovementClassSchema,
  weaponRange: z.tuple([z.number().int().positive(), z.number().int().positive()]),
  stats: StatBlockSchema,
  aiProfile: AIProfileIdSchema.or(z.string().min(1)).optional(),
  spritePalette: PaletteSchema,
  portraitMood: z.enum(['hero', 'healer', 'mage', 'boss', 'goblin']),
  assetId: z.string().optional(),
  portraitAssetId: z.string().optional(),
  /** Heroes only: in the Force from the start, asked at HQ, or added by a scene. */
  joins: z.enum(['start', 'ask', 'scene']).optional(),
  minBond: z.number().int().min(0).max(5).optional(),
  startBond: z.number().int().min(0).max(5).optional(),
  rivalId: z.string().optional(),
  quote: z.string().optional(),
  /** Heroes only: the colour of their wisp after they fall. Without one, their trim colour. */
  wispColor: z.string().optional(),
  /** What they hold: heroes when they join, monsters in every battle. */
  gear: GearSchema.optional(),
  /** Monsters only: what they usually have on them. */
  carries: z.array(CarriedSchema).optional(),
  /** Heroes only: what the player may choose from when they are promoted. */
  promotions: z.array(PromotionSchema).max(3).optional(),
  /** Enemies only: gold found when they fall. */
  gold: z.number().int().nonnegative().optional(),
  battleArt: BattleArtSchema.optional(),
  /** The full body everything else is drawn from, and the words used to make it. */
  frontAssetId: z.string().optional(),
  backAssetId: z.string().optional(),
  artWords: z.string().optional(),
  /** Finished pictures that nothing may replace until they are unlocked. */
  picturesLocked: z.boolean().optional(),
  castWords: z.string().optional(),
  /** The body language of every spell. Without one, they raise a hand and send the magic off. */
  castPose: z.enum(['pray']).optional(),
  /** Not shaped like a person: drawn with its own kind of body, and nothing is put in its hands. */
  creature: z.boolean().optional(),
  /** Someone who floats like a balloon: they bounce softly in the air instead of drifting. */
  bouncy: z.boolean().optional(),
  /** Creatures only: how a normal attack looks. */
  attackWords: z.string().optional(),
  signature: SignatureSchema.optional(),
  /** Moments drawn only for them. Any that is missing is the regular one. */
  moves: OwnMovesSchema,
  travel: TravelSchema.optional(),
  hitLook: HitLookSchema.optional(),
  /** Where the head is in the portrait, 0 to 1, so small pictures can be cut around it. */
  head: z.object({ x: z.number().min(0).max(1), top: z.number().min(0).max(1), bottom: z.number().min(0).max(1) }).refine((h) => h.bottom > h.top, 'The chin must be below the top of the head.').optional(),
  /** Hit by a weapon, they may answer at once with this spell, for free. `chance` is out of 100. `name` is what they call it, if not by the spell's own name. */
  answer: z.object({ skillId: z.string().min(1), chance: z.number().int().min(1).max(100), name: z.string().optional() }).optional(),
  /** Spells that appear somewhere else when this one casts them, by spell id. */
  spellSpots: z.record(z.string(), SpellSpotSchema).optional(),
});

export const BattlePlacementSchema = z.object({
  characterId: z.string().min(1),
  /** How they act in this battle, when it is not their usual way. */
  aiProfile: z.string().min(1).optional(),
  /** What this one holds and carries, when it is not their usual things. */
  gear: GearSchema.optional(),
  carries: z.array(CarriedSchema).optional(),
  col: z.number().int().nonnegative(),
  row: z.number().int().nonnegative(),
});

/** Something worth seeing on a battle map. Fights close to it have their own background. */
export const LandmarkSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  col: z.number().int().nonnegative(),
  row: z.number().int().nonnegative(),
  /** How many squares away still counts. */
  reach: z.number().int().nonnegative(),
  assetId: z.string().optional(),
});
export type Landmark = z.infer<typeof LandmarkSchema>;

export const BattleMapSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  chapter: z.string().min(1),
  cols: z.number().int().positive(),
  rows: z.number().int().positive(),
  tileSize: z.literal(32),
  rowsData: z.array(z.string().min(1)),
  /** What stands on the ground, one letter per square. A dot is nothing. */
  topRows: z.array(z.string()).optional(),
  /** The tile set the Workbench opens on. */
  tileSet: z.string().optional(),
  /** Enemies. The same enemy may be placed several times. */
  placements: z.array(BattlePlacementSchema),
  /** How each kind of enemy acts here, by character id. With several, each of them gets one at random when the battle begins. */
  strategies: z.record(z.string(), z.array(z.string().min(1))).optional(),
  /** Where the Force the player picked at HQ begins, leader first. */
  startSquares: z.array(z.object({ col: z.number().int().nonnegative(), row: z.number().int().nonnegative() })),
  /** The leader can leave the battle from here. */
  exitSquare: z.object({ col: z.number().int().nonnegative(), row: z.number().int().nonnegative() }).optional(),
  win: z
    .object({
      kind: z.enum(['all', 'target', 'survive']),
      characterId: z.string().optional(),
      turns: z.number().int().positive().optional(),
    })
    .default({ kind: 'all' }),
  landmarks: z.array(LandmarkSchema).optional(),
  /** Story moment switched on by winning. */
  winFlag: z.string().optional(),
  bgmTrackId: z.string().optional(),
});

export const MapPortalSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  col: z.number().int().nonnegative(),
  row: z.number().int().nonnegative(),
  targetMapId: z.string().min(1),
  targetCol: z.number().int().nonnegative().default(0),
  targetRow: z.number().int().nonnegative().default(0),
  fastTravelEnabled: z.boolean().default(true),
  unlockFlag: z.string().optional(),
});

export const WorldMapSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  cols: z.number().int().positive(),
  rows: z.number().int().positive(),
  tileSize: z.literal(32),
  rowsData: z.array(z.string().min(1)),
  portals: z.array(MapPortalSchema),
  bgmTrackId: z.string().optional(),
});

export const FlagDefSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  setBy: z.string().default('NPC / Event'),
});

export const CampaignSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  releaseScope: z.enum(['act1_demo', 'full_ready']).default('act1_demo'),
  storyteller: z
    .object({ name: z.string().min(1), assetId: z.string().optional(), portraitAssetId: z.string().optional() })
    .default({ name: 'Storyteller' }),
  acts: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      releaseStatus: z.enum(['draft', 'ready']),
      nodes: z.array(
        z.object({
          id: z.string().min(1),
          kind: z.enum(['title', 'town', 'battle', 'cutscene', 'ending']),
          label: z.string().min(1),
          refId: z.string().min(1),
          unlockFlag: z.string().optional(),
        }),
      ),
    }),
  ),
});

/** How a weapon is held and used: swung, thrust, shot, or nothing in the hand. */
export const WeaponKindSchema = z.enum(['none', 'sword', 'axe', 'staff', 'spear', 'bow', 'dagger', 'gun']);

/** The weapon's own picture, drawn once and shown in anyone's hand. It points up when angle is 0. */
export const HeldPictureSchema = z.object({
  assetId: z.string().min(1),
  gripX: z.number().min(0).max(1).default(0.5),
  gripY: z.number().min(0).max(1).default(0.8),
  angle: z.number().min(-360).max(360).default(0),
});

export const ItemDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(['weapon', 'shield', 'ring', 'consumable', 'story']),
  buyPrice: z.number().int().nonnegative(),
  sellPrice: z.number().int().nonnegative(),
  statBonus: z.object({
    att: z.number().int().optional(),
    def: z.number().int().optional(),
    agi: z.number().int().optional(),
    mp: z.number().int().optional(),
    healHp: z.number().int().optional(),
  }),
  /** Worn: squares they can move, and the chance out of 100 to dodge. */
  mov: z.number().int().optional(),
  dodge: z.number().int().optional(),
  /** Worn, and cursed: part of full health lost every turn, out of 100. */
  hurts: z.number().int().positive().optional(),
  /** Held: a spell that is free, once in each battle. */
  casts: z.string().optional(),
  /** Only for those with magic. */
  casters: z.boolean().optional(),
  /** Used up: helps every friend this many squares around. */
  near: z.number().int().positive().optional(),
  cures: z.boolean().optional(),
  /** Takes the whole Force out of the battle. */
  escapes: z.boolean().optional(),
  /** Stays with whoever eats it. */
  seed: z.object({ hp: z.number().int().optional(), mp: z.number().int().optional(), att: z.number().int().optional(), def: z.number().int().optional(), agi: z.number().int().optional() }).optional(),
  /** Never in a shop that sells everything. */
  rare: z.boolean().optional(),
  /** Only one in the whole game. It can't be sold or thrown away. */
  oneOfAKind: z.boolean().optional(),
  upgradeTo: z
    .object({
      name: z.string().min(1),
      cost: z.number().int().nonnegative(),
      bonusDelta: z.object({
        att: z.number().int().optional(),
        def: z.number().int().optional(),
        mp: z.number().int().optional(),
      }),
      specialistId: z.string().min(1),
    })
    .optional(),
  assetId: z.string().optional(),
  weaponKind: WeaponKindSchema.optional(),
  /** How many squares this weapon reaches, when it is not the usual for its kind. */
  reach: z.number().int().min(1).max(9).optional(),
  heldPicture: HeldPictureSchema.optional(),
  /** Classes that may wear it; empty or missing means everyone. */
  usableBy: z.array(z.string()).optional(),
});

export const AIProfileDefSchema = z.object({
  id: AIProfileIdSchema.or(z.string().min(1)),
  name: z.string().min(1),
  aggression: z.number().int().min(0).max(100),
  healThresholdPct: z.number().int().min(0).max(100),
  guardRadius: z.number().int().min(0).max(10),
  description: z.string(),
  /** Never leaves its square. */
  stays: z.boolean().optional(),
  /** Whom it picks when it can choose. Left out, it walks to the closest and hits the weakest. */
  goesFor: z.enum(['weakest', 'closest', 'healer', 'toughest', 'leader']).optional(),
  /** How often, out of 100, it goes for the leader instead when the leader is close by. */
  leaderPull: z.number().int().min(0).max(100).optional(),
  /** Stops guarding for good once hurt, or once this many friends have fallen, and comes for the heroes wherever they are. */
  joinsAfter: z.number().int().min(1).optional(),
});

export const TownThingSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['person', 'chest', 'crate', 'switch', 'sign', 'object']),
  name: z.string().min(1),
  col: z.number().int().nonnegative(),
  row: z.number().int().nonnegative(),
  look: z.enum(['stone', 'bookshelf', 'fireplace', 'barrel', 'gate']).optional(),
  color: z.string().optional(),
  accent: z.string().optional(),
  assetId: z.string().optional(),
  portraitAssetId: z.string().optional(),
  /** Signs: the words on it. */
  text: z.string().optional(),
  /** Chests: what is inside. */
  gold: z.number().int().nonnegative().optional(),
  itemId: z.string().optional(),
  startsHidden: z.boolean().optional(),
  /** Only here once this story moment has happened. */
  showsWhen: z.string().optional(),
  /** Gone once this story moment has happened. */
  goesWhen: z.string().optional(),
  /** Objects: lies on the floor, such as a carpet, so people walk over it. */
  flat: z.boolean().optional(),
  /** Shopkeepers: the items they sell. Their shop opens once they have spoken. */
  sells: z.array(z.string()).optional(),
  /** People: brings back fallen heroes, once they have spoken. */
  priest: z.boolean().optional(),
  /** People: a hero or monster from the cast, standing here instead of a villager of this town. */
  characterId: z.string().optional(),
  /** Gone from here once they are in the Force. */
  leavesOnJoin: z.boolean().optional(),
  /** People: how many squares from their place they wander. Without it they stand still. */
  wander: z.number().int().min(1).max(20).optional(),
  /** People: their soul is gone, and they lie asleep until it comes back. */
  asleep: z.boolean().optional(),
  /** Villagers: lying asleep. Without it their walking picture lies down. */
  sleepAssetId: z.string().optional(),
  /** Villagers: the words and body their pictures were drawn from. */
  artWords: z.string().optional(),
  frontAssetId: z.string().optional(),
  backAssetId: z.string().optional(),
});

const simpleSteps = [
  z.object({ do: z.literal('say'), who: z.string(), text: z.string() }),
  /** Someone on the map shows a feeling over their head. */
  z.object({ do: z.literal('emote'), who: z.string(), emote: z.enum(EMOTES) }),
  z.object({ do: z.literal('title'), text: z.string() }),
  z.object({ do: z.literal('music'), trackId: z.string() }),
  z.object({ do: z.literal('item'), itemId: z.string() }),
  z.object({ do: z.literal('gold'), amount: z.number().int().nonnegative() }),
  z.object({ do: z.literal('join'), characterId: z.string() }),
  z.object({ do: z.literal('moment'), flag: z.string() }),
  z.object({
    do: z.literal('move'),
    thingId: z.string(),
    how: z.enum(['aside', 'to', 'hide', 'show']),
    col: z.number().int().nonnegative().optional(),
    row: z.number().int().nonnegative().optional(),
  }),
  /** Takes someone's soul, so they fall into a deep sleep, or gives it back. */
  z.object({ do: z.literal('sleep'), who: z.string(), mapId: z.string(), wake: z.literal(true).optional() }),
  z.object({
    do: z.literal('foe'),
    characterId: z.string(),
    col: z.number().int().nonnegative(),
    row: z.number().int().nonnegative(),
  }),
  z.object({
    do: z.literal('map'),
    /** A map id, or "@last" for the last town visited. */
    mapId: z.string(),
    col: z.number().int().nonnegative().optional(),
    row: z.number().int().nonnegative().optional(),
  }),
  z.object({ do: z.literal('fight'), mapId: z.string() }),
  z.object({ do: z.literal('save') }),
  z.object({ do: z.literal('shop') }),
] as const;

/** Everyone who stands on a map, for the steps that can do something to a whole village. */
export const EVERYONE = '@everyone';

type SimpleStep = z.infer<(typeof simpleSteps)[number]>;
/** One thing the player can answer, and what happens then. */
export interface Answer { text: string; steps: SceneStep[] }
export type AskStep = { do: 'ask'; who: string; text: string; answers: Answer[] };
/** One thing that happens in a scene. */
export type SceneStep = SimpleStep | AskStep;
export const MOST_ANSWERS = 4;

export const SceneStepSchema: z.ZodType<SceneStep> = z.discriminatedUnion('do', [
  ...simpleSteps,
  z.object({
    do: z.literal('ask'),
    who: z.string(),
    text: z.string(),
    answers: z.array(z.object({ text: z.string(), steps: z.lazy((): z.ZodType<SceneStep[]> => z.array(SceneStepSchema)) })).min(1).max(MOST_ANSWERS),
  }),
]);

/** Something that must have happened, or with `not`, must not have happened yet. */
const ConditionSchema = z.object({ flag: z.string(), not: z.literal(true).optional() });
export type Condition = z.infer<typeof ConditionSchema>;

/** When this happens, only if that has happened, do these steps. */
export const StoryLinkSchema = z.object({
  id: z.string().min(1),
  /** The map it belongs to; empty for whole-story scenes. */
  mapId: z.string(),
  when: z.enum([
    'talk', 'look', 'step', 'enter', 'chest', 'crate', 'use',
    'turn', 'fall', 'win', 'lose',
    'stop', 'lost', 'finished',
  ]),
  /** The person, thing, enemy or story stop it is about. */
  target: z.string().optional(),
  col: z.number().int().nonnegative().optional(),
  row: z.number().int().nonnegative().optional(),
  turn: z.number().int().positive().optional(),
  itemId: z.string().optional(),
  /** Every one of these has to be true. One plain flag is how older files say it. */
  onlyIf: z.union([z.string().transform((flag): Condition[] => (flag ? [{ flag }] : [])), z.array(ConditionSchema)]).optional(),
  steps: z.array(SceneStepSchema),
});

/** The one look every picture is made with. */
export const GameStyleSchema = z.object({
  /** Goes up each time a changed style is locked, so older art can be spotted. */
  version: z.number().int().positive(),
  locked: z.boolean(),
  look: z.string().min(1),
  outline: z.enum(['colored', 'black', 'none']),
  light: z.enum(['top left', 'top right', 'straight above']),
  angle: z.enum(['tilted', 'straight down']),
  palette: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).min(2).max(64),
  /** Approved picture sent with every request. */
  masterAssetId: z.string().optional(),
  /** The portrait every new one should look like. Left out, the heroes' own portraits. */
  faceAssetId: z.string().optional(),
  /** "crisp" makes tiles at 64; "standard" makes them at 32 and doubles them. */
  tileMaker: z.enum(['crisp', 'standard']),
});

/** What a hero does in their own corner of the headquarters: a strip of pictures, 64 by 64 each. */
export const BusySchema = z.object({
  assetId: z.string(),
  /** Their map picture these were drawn from. In other clothes they just stand there. */
  wearing: z.string(),
  /** Milliseconds per picture, how often they repeat it in one go, and about how long they rest before the next go. */
  beat: z.number().int().positive(),
  times: z.number().int().positive().optional(),
  rest: z.number().int().nonnegative(),
  /** The picture for resting, the first if missing. When it is the last one, it is only for resting. */
  idle: z.number().int().nonnegative().optional(),
  flip: z.boolean().optional(),
  dx: z.number().optional(),
  dy: z.number().optional(),
  /** What they hit, in which pictures, and whether it hangs or stands. */
  hits: z.object({ thingId: z.string(), at: z.array(z.number().int()), hangs: z.boolean().optional() }).optional(),
  /** Who they do it with, and how far they lean toward them for the pictures before `alone`. Without them it starts there. */
  friend: z.string().optional(),
  alone: z.number().int().nonnegative().optional(),
  lean: z.number().optional(),
  spark: z.object({ at: z.number().int(), x: z.number(), y: z.number() }).optional(),
});
export type Busy = z.infer<typeof BusySchema>;

export const TownMapDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(['town', 'hq']),
  cols: z.number().int().positive(),
  rows: z.number().int().positive(),
  groundRows: z.array(z.string().min(1)),
  /** What stands on the ground, one letter per square. A dot is nothing. */
  topRows: z.array(z.string()).optional(),
  /** Roofs, doors and windows above it all. They lift when the player walks in. */
  roofRows: z.array(z.string()).optional(),
  /** The tile set the Workbench opens on. */
  tileSet: z.string().optional(),
  /** People, chests, crates, switches, signs and furniture. */
  things: z.array(TownThingSchema),
  /** HQ: where the Force stands in line, in order. */
  lineup: z.array(z.object({ col: z.number().int().nonnegative(), row: z.number().int().nonnegative() })).optional(),
  /** HQ: where everyone else spends their time. A place can belong to one hero, and only be theirs once a story moment has happened. A `seat` is on top of furniture. */
  lounge: z.array(z.object({ col: z.number().int().nonnegative(), row: z.number().int().nonnegative(), heroId: z.string().optional(), when: z.string().optional(), face: z.enum(['left', 'right']).optional(), seat: z.boolean().optional(), busy: BusySchema.optional() })).optional(),
  /** Where the player stands when nothing else says so. */
  start: z.object({ col: z.number().int().nonnegative(), row: z.number().int().nonnegative() }),
  portals: z.array(MapPortalSchema),
  bgmTrackId: z.string().optional(),
});

export const AudioRoleSchema = z.enum([
  'battle_default',
  'battle_boss',
  'battle_variant',
  'town',
  'hq',
  'world_map',
  'cutscene',
  'title',
  /** Plays only on the maps it was picked for. */
  'chosen',
]);

export const BattleMusicModeSchema = z.enum([
  'single',
  'rotate',
  'random',
  'boss_override',
]);

export const AudioTrackSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  file: z.string().min(1),
  role: AudioRoleSchema,
  loopStartMs: z.number().int().nonnegative().default(0),
  loopEndMs: z.number().int().nonnegative().default(0),
  weight: z.number().int().min(1).max(10).default(1),
});

export const AssetManifestEntrySchema = z.object({
  id: z.string().min(1),
  category: z.enum(['characters', 'items', 'tiles', 'portraits', 'props', 'scenes']),
  file: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  prompt: z.string(),
  createdAt: z.string(),
  tags: z.array(z.string()).optional(),
  usageCount: z.number().int().nonnegative().optional(),
  /** Which version of the game style it was made with. */
  styleVersion: z.number().int().nonnegative().optional(),
});

/** How fast the game feels, and when heroes can be promoted. */
/** Part of a map, kept to place again: its ground and what stands on it. */
export const StampSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  ground: z.array(z.string().min(1)).min(1),
  tops: z.array(z.string().min(1)).min(1),
  roofs: z.array(z.string().min(1)).optional(),
});
export type Stamp = z.infer<typeof StampSchema>;

export const GameSettingsSchema = z.object({
  /** Squares each second. */
  walkSpeed: z.number().min(1).max(12),
  /** Letters each second. */
  textSpeed: z.number().min(4).max(200),
  promoteLevel: z.number().int().min(1).max(99),
  /** Herbs every hero has in each battle, on top of what is in the bag. */
  freeHerbs: z.number().int().min(0).max(9).default(2),
  /** Gold a priest asks to bring a hero back, for each of their levels. */
  raiseCost: z.number().int().min(0).max(999).default(10),
  /** Sounds that replace the starter ones: which sound, and its file. */
  sounds: z.record(z.string(), z.string()).optional(),
});

export type Palette = z.infer<typeof PaletteSchema>;
export type HandMark = z.infer<typeof HandMarkSchema>;
export type BattleArt = z.infer<typeof BattleArtSchema>;
export type Promotion = z.infer<typeof PromotionSchema>;
export type WeaponKind = z.infer<typeof WeaponKindSchema>;
export type HeldPicture = z.infer<typeof HeldPictureSchema>;
export type GameSettings = z.infer<typeof GameSettingsSchema>;
export type StatBlock = z.infer<typeof StatBlockSchema>;
export type StatGrowthRange = z.infer<typeof StatGrowthRangeSchema>;
export type MovementClass = z.infer<typeof MovementClassSchema>;
export type ElementType = z.infer<typeof ElementSchema>;
export type HazardType = z.infer<typeof HazardTypeSchema>;
export type AIProfileId = z.infer<typeof AIProfileIdSchema>;
export type Discipline = z.infer<typeof DisciplineSchema>;
export type ComboTitle = z.infer<typeof ComboTitleSchema>;
export type Skill = z.infer<typeof SkillSchema>;
export type CutsceneTiming = z.infer<typeof CutsceneTimingSchema>;
export type CutsceneConfig = z.infer<typeof CutsceneConfigSchema>;
export type TileDef = z.infer<typeof TileDefSchema>;
export type CharacterDef = z.infer<typeof CharacterDefSchema>;
export type BattleMap = z.infer<typeof BattleMapSchema>;
export type MapPortal = z.infer<typeof MapPortalSchema>;
export type WorldMap = z.infer<typeof WorldMapSchema>;
export type Campaign = z.infer<typeof CampaignSchema>;
export type ItemDef = z.infer<typeof ItemDefSchema>;
export type VfxStep = z.infer<typeof VfxStepSchema>;
export type AIProfileDef = z.infer<typeof AIProfileDefSchema>;
export type TownMapDef = z.infer<typeof TownMapDefSchema>;
export type AssetManifestEntry = z.infer<typeof AssetManifestEntrySchema>;
export type AudioRole = z.infer<typeof AudioRoleSchema>;
export type BattleMusicMode = z.infer<typeof BattleMusicModeSchema>;
export type AudioTrack = z.infer<typeof AudioTrackSchema>;
export type TileMotion = z.infer<typeof TileMotionSchema>;
export type TownThing = z.infer<typeof TownThingSchema>;
export type StoryLink = z.infer<typeof StoryLinkSchema>;
export type GameStyle = z.infer<typeof GameStyleSchema>;
export type FlagDef = z.infer<typeof FlagDefSchema>;
