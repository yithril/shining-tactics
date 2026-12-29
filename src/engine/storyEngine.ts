import type { BattleMap, Condition, SceneStep, StoryLink, TownMapDef } from '../schemas/gameSchemas';

export interface ThingProgress {
  col?: number;
  row?: number;
  hidden?: boolean;
  opened?: boolean;
  asleep?: boolean;
}

/** Everything the story remembers. Saved with the game. */
export interface StoryState {
  /** Story moments that have happened. */
  flags: string[];
  /** Links that have already run at least once. */
  fired: string[];
  /** What has changed on each map: mapId -> thingId -> change. */
  things: Record<string, Record<string, ThingProgress>>;
  lastTownId: string | null;
  /** The story stop the player has reached. */
  stopId: string | null;
}

export interface StoryEvent {
  when: StoryLink['when'];
  mapId: string;
  target?: string;
  col?: number;
  row?: number;
  turn?: number;
  /** Items the player is carrying, for "use an item here". */
  carrying?: readonly string[];
}

export function createStoryState(): StoryState {
  return { flags: [], fired: [], things: {}, lastTownId: null, stopId: null };
}

export function isOpen(flag: string | undefined, flags: readonly string[]): boolean {
  return !flag || flags.includes(flag);
}

/** Every condition is true. */
export const allTrue = (needs: readonly Condition[] | undefined, flags: readonly string[]) => (needs ?? []).every((c) => flags.includes(c.flag) !== Boolean(c.not));

/** Waits for this one thing to have happened, and nothing else. */
export const waitsOnlyFor = (link: StoryLink, flag: string) => link.onlyIf?.length === 1 && link.onlyIf[0].flag === flag && !link.onlyIf[0].not;

/** All steps of a scene, with those inside answers too. */
export const everyStep = (steps: readonly SceneStep[]): SceneStep[] =>
  steps.flatMap((s) => (s.do === 'ask' ? [s, ...s.answers.flatMap((a) => everyStep(a.steps))] : [s]));

/** Changes every step of a scene, with those inside answers too. */
export const mapSteps = (steps: readonly SceneStep[], change: (s: SceneStep) => SceneStep): SceneStep[] =>
  steps.map((s) => {
    const next = change(s);
    return next.do === 'ask' ? { ...next, answers: next.answers.map((a) => ({ ...a, steps: mapSteps(a.steps, change) })) } : next;
  });

export function addFlag(state: StoryState, flag: string): StoryState {
  return !flag || state.flags.includes(flag) ? state : { ...state, flags: [...state.flags, flag] };
}

/** Links that wait for the player to do something keep working; ones that just happen run once. */
const REPEATS = new Set<StoryLink['when']>(['talk', 'look', 'chest', 'use', 'win', 'lose', 'lost', 'finished', 'stop']);

/** A scene that goes into a battle: any battle, or this one. */
export const startsFight = (link: StoryLink, mapId?: string) => everyStep(link.steps).some((s) => s.do === 'fight' && (!mapId || s.mapId === mapId));

function canRun(link: StoryLink, state: StoryState, battles: readonly BattleMap[]): boolean {
  if (!allTrue(link.onlyIf, state.flags)) return false;
  // A link that starts a battle keeps working until that battle is won.
  const steps = everyStep(link.steps);
  for (const step of steps) {
    if (step.do !== 'fight') continue;
    const winFlag = battles.find((b) => b.id === step.mapId)?.winFlag;
    if (winFlag) return !state.flags.includes(winFlag);
  }
  if (REPEATS.has(link.when) || steps.some((s) => s.do === 'fight' || s.do === 'map')) return true;
  return !state.fired.includes(link.id);
}

function matches(link: StoryLink, ev: StoryEvent): boolean {
  if (link.when !== ev.when || link.mapId !== ev.mapId) return false;
  if (link.when === 'turn') return (link.turn ?? 1) === ev.turn;
  if (link.when === 'use') {
    if (!link.itemId || !ev.carrying?.includes(link.itemId)) return false;
    return link.target ? link.target === ev.target : link.col === ev.col && link.row === ev.row;
  }
  if (link.when === 'step') return link.col === ev.col && link.row === ev.row;
  if (link.target) return link.target === ev.target;
  return ['enter', 'win', 'lose', 'lost', 'finished'].includes(link.when);
}

/** Another scene for the same thing, lower down, is true whenever this one is, so this one never plays. */
export function hiddenBy(links: readonly StoryLink[], link: StoryLink): StoryLink | undefined {
  const same = (l: StoryLink) => l.when === link.when && l.mapId === link.mapId && l.target === link.target && l.col === link.col && l.row === link.row && l.turn === link.turn && l.itemId === link.itemId;
  return links.slice(links.indexOf(link) + 1).find((l) => same(l) && !startsFight(l) && REPEATS.has(l.when)
    && (l.onlyIf ?? []).every((c) => link.onlyIf?.some((x) => x.flag === c.flag && Boolean(x.not) === Boolean(c.not))));
}

/** The lowest matching link whose conditions are all true. */
export function findLink(
  links: readonly StoryLink[],
  state: StoryState,
  ev: StoryEvent,
  battles: readonly BattleMap[] = [],
): StoryLink | null {
  for (let i = links.length - 1; i >= 0; i--) {
    if (matches(links[i], ev) && canRun(links[i], state, battles)) return links[i];
  }
  return null;
}

export function markFired(state: StoryState, linkId: string): StoryState {
  return state.fired.includes(linkId) ? state : { ...state, fired: [...state.fired, linkId] };
}

export function changeThing(state: StoryState, mapId: string, thingId: string, change: ThingProgress): StoryState {
  const map = state.things[mapId] ?? {};
  return { ...state, things: { ...state.things, [mapId]: { ...map, [thingId]: { ...map[thingId], ...change } } } };
}

/** The town a thing belongs to, so scenes can also change things on other maps. */
export function findThingMap(towns: readonly TownMapDef[], thingId: string, preferMapId?: string): string | null {
  const has = (t: TownMapDef) => t.things.some((x) => x.id === thingId);
  return (towns.find((t) => t.id === preferMapId && has(t)) ?? towns.find(has))?.id ?? null;
}

/** Breaks words into boxes of at most 3 lines of 34 letters. */
export function wrapDialogue(text: string, maxChars = 34, maxLines = 3): string[] {
  const lines: string[] = [];
  let line = '';
  for (const raw of text.split(/\s+/).filter(Boolean)) {
    let word = raw;
    while (word.length > maxChars) {
      if (line) { lines.push(line); line = ''; }
      lines.push(word.slice(0, maxChars));
      word = word.slice(maxChars);
    }
    if (!line) line = word;
    else if (line.length + 1 + word.length <= maxChars) line += ` ${word}`;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  const boxes: string[] = [];
  for (let i = 0; i < lines.length; i += maxLines) boxes.push(lines.slice(i, i + maxLines).join('\n'));
  return boxes.length ? boxes : [''];
}
