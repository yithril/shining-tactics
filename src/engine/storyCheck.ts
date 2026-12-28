import { everyStep } from './storyEngine';
import type { BattleMap, Campaign, CharacterDef, FlagDef, StoryLink, TownMapDef, WorldMap } from '../schemas/gameSchemas';

export interface StoryData {
  campaign: Campaign;
  storyLinks: readonly StoryLink[];
  storyFlags: readonly FlagDef[];
  battleMaps: readonly BattleMap[];
  townMaps: readonly TownMapDef[];
  worldMap: WorldMap;
  characters: readonly CharacterDef[];
}

export type StoryAct = Campaign['acts'][number];
export type StoryStop = StoryAct['nodes'][number];

/** Winning this battle sends the player somewhere, so the next map does not simply begin. */
export const sendsAway = (links: readonly StoryLink[], stop?: StoryStop): boolean =>
  stop?.kind === 'battle' && links.some((l) => l.when === 'win' && l.mapId === stop.refId && everyStep(l.steps).some((s) => s.do === 'map' || s.do === 'fight'));

export interface StopReport {
  act: StoryAct;
  stop: StoryStop;
  reached: boolean;
  /** Why the player gets stuck here. */
  problem?: string;
  /** The story moment that would fix it. */
  flag?: string;
}

const mapNameOf = (d: StoryData, id: string) =>
  [...d.battleMaps, ...d.townMaps, d.worldMap].find((m) => m.id === id)?.name ?? id;

const WHEN_WORDS: Record<StoryLink['when'], string> = {
  talk: 'Talking to',
  look: 'Looking at',
  step: 'Stepping on a square in',
  enter: 'Entering',
  chest: 'Opening',
  crate: 'Pushing a crate onto',
  use: 'Using an item in',
  turn: 'A turn in',
  fall: 'Defeating',
  win: 'Winning',
  lose: 'Losing',
  stop: 'Scene:',
  lost: 'When the player loses',
  finished: 'The end',
};

/** A link in plain words, such as "Talking to Father Aldous (Oakhaven Town)". */
export function describeLink(d: StoryData, link: StoryLink): string {
  const place = mapNameOf(d, link.mapId);
  const words = WHEN_WORDS[link.when];
  if (link.when === 'lost' || link.when === 'finished') return words;
  if (link.when === 'stop') {
    return `${words} ${d.campaign.acts.flatMap((a) => a.nodes).find((n) => n.id === link.target)?.label ?? '?'}`;
  }
  if (link.when === 'turn') return `When turn ${link.turn ?? 1} begins (${place})`;
  if (link.target) {
    const name =
      d.townMaps.flatMap((t) => t.things).find((t) => t.id === link.target)?.name ??
      d.characters.find((c) => c.id === link.target)?.name ??
      '?';
    return `${words} ${name} (${place})`;
  }
  return `${words} ${place}`;
}

/** Everything that switches a story moment on. */
export function switchedOnBy(d: StoryData, flag: string): string[] {
  return [
    ...d.battleMaps.filter((b) => b.winFlag === flag).map((b) => `Winning ${b.name}`),
    ...d.storyLinks
      .filter((l) => everyStep(l.steps).some((s) => s.do === 'moment' && s.flag === flag))
      .map((l) => describeLink(d, l)),
  ];
}

export interface FlagUse {
  text: string;
  mapId?: string;
}

/** Everything a story moment opens. */
export function opensWith(d: StoryData, flag: string): FlagUse[] {
  const doors = [...d.townMaps, d.worldMap].flatMap((m) =>
    m.portals.filter((p) => p.unlockFlag === flag).map((p) => ({ text: `${m.name}: way to ${p.label}`, mapId: m.id })),
  );
  const stops = d.campaign.acts.flatMap((a) =>
    a.nodes.filter((n) => n.unlockFlag === flag).map((n) => ({ text: `Story: ${n.label}` })),
  );
  const links = d.storyLinks
    .flatMap((l) => (l.onlyIf ?? []).filter((c) => c.flag === flag).map((c) => ({ text: `${describeLink(d, l)}${c.not ? ', until then' : ''}`, mapId: l.mapId || undefined })));
  return [...doors, ...stops, ...links];
}

/**
 * Plays the story on paper: starts at the first stop, does everything that can be done,
 * and reports the first place the player could not get past.
 */
export function checkStory(d: StoryData, onlyActs?: ReadonlySet<string>): StopReport[] {
  const flags = new Set<string>();
  const maps = new Set<string>();
  const battles = new Map(d.battleMaps.map((b) => [b.id, b]));
  const towns = new Map(d.townMaps.map((t) => [t.id, t]));
  const exists = (id: string) => battles.has(id) || towns.has(id) || id === d.worldMap.id;
  const stops = d.campaign.acts
    .filter((a) => !onlyActs || onlyActs.has(a.id))
    .flatMap((act) => act.nodes.filter((n) => n.kind !== 'title').map((stop) => ({ act, stop })));

  /** The stop before this one, or the battle before the scenes that lead here, sent the player somewhere. */
  const leaves = (index: number) => {
    let i = index - 1;
    while (stops[i]?.stop.kind === 'cutscene' || stops[i]?.stop.kind === 'ending') i -= 1;
    return sendsAway(d.storyLinks, stops[i]?.stop);
  };

  let reachedCount = 0;
  const run = (link: StoryLink) => {
    let changed = false;
    for (const step of everyStep(link.steps)) {
      if (step.do === 'moment' && step.flag && !flags.has(step.flag)) {
        flags.add(step.flag);
        changed = true;
      }
      if ((step.do === 'map' || step.do === 'fight') && exists(step.mapId) && !maps.has(step.mapId)) {
        maps.add(step.mapId);
        changed = true;
      }
    }
    return changed;
  };

  for (let changed = true; changed; ) {
    changed = false;
    const next = stops[reachedCount];
    if (next) {
      const before = stops[reachedCount - 1]?.stop;
      const prevDone = !before || before.kind !== 'battle' || maps.has(before.refId);
      const real = (next.stop.kind !== 'town' && next.stop.kind !== 'battle') || exists(next.stop.refId);
      const open = !next.stop.unlockFlag || flags.has(next.stop.unlockFlag);
      // After a town, the player has to find their own way to the next map.
      const isMap = next.stop.kind === 'town' || next.stop.kind === 'battle';
      const wayIn = !isMap || (before?.kind !== 'town' && !leaves(reachedCount)) || maps.has(next.stop.refId);
      const started = isMap || before?.kind !== 'town' || Boolean(next.stop.unlockFlag);
      if (prevDone && real && open && wayIn && started) {
        if (next.stop.kind === 'town' || next.stop.kind === 'battle') maps.add(next.stop.refId);
        reachedCount += 1;
        changed = true;
      }
    }
    const stopsReached = new Set(stops.slice(0, reachedCount).map((s) => s.stop.id));
    for (const link of d.storyLinks) {
      // "Not yet" was true at the start, so only the rest has to be reached.
      if (link.onlyIf?.some((c) => !c.not && !flags.has(c.flag))) continue;
      const here = link.mapId ? maps.has(link.mapId) : link.when === 'stop' && stopsReached.has(link.target ?? '');
      if (here && run(link)) changed = true;
    }
    for (const id of [...maps]) {
      const winFlag = battles.get(id)?.winFlag;
      if (winFlag && !flags.has(winFlag)) {
        flags.add(winFlag);
        changed = true;
      }
      for (const p of (id === d.worldMap.id ? d.worldMap : towns.get(id))?.portals ?? []) {
        if (p.unlockFlag && !flags.has(p.unlockFlag)) continue;
        if (exists(p.targetMapId) && !maps.has(p.targetMapId)) {
          maps.add(p.targetMapId);
          changed = true;
        }
      }
    }
  }

  return stops.map(({ act, stop }, i) => {
    if (i < reachedCount) return { act, stop, reached: true };
    if (i > reachedCount) return { act, stop, reached: false };
    const isMap = stop.kind === 'town' || stop.kind === 'battle';
    if (isMap && !exists(stop.refId)) return { act, stop, reached: false, problem: 'This map has not been made yet.' };
    if (stop.unlockFlag && !flags.has(stop.unlockFlag)) {
      const label = d.storyFlags.find((f) => f.id === stop.unlockFlag)?.label ?? stop.unlockFlag;
      const why = switchedOnBy(d, stop.unlockFlag).length
        ? 'the player cannot get to what switches it on'
        : 'nothing switches it on';
      return { act, stop, reached: false, flag: stop.unlockFlag, problem: `Waits for "${label}", but ${why}.` };
    }
    if (!isMap) return { act, stop, reached: false, problem: 'Choose the story moment that starts this.' };
    return { act, stop, reached: false, problem: 'There is no door or scene that leads here.' };
  });
}
