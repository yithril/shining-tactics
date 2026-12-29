import { EVERYONE } from '../schemas/gameSchemas';
import type { GameData } from '../data';
import { gearOf } from './carry';
import { describeLink } from './storyCheck';
import { everyStep } from './storyEngine';

type UseKind = 'characters' | 'skills' | 'items' | 'disciplines' | 'aiProfiles' | 'battleMaps' | 'townMaps' | 'things' | 'tiles';

/** Every place that needs something, in plain words. Empty means it is safe to delete. */
export function usesOf(d: Omit<GameData, 'gameStyle'>, kind: UseKind, id: string): string[] {
  const inLinks = (test: (s: GameData['storyLinks'][number]['steps'][number]) => boolean) =>
    d.storyLinks.filter((l) => everyStep(l.steps).some(test)).map((l) => `Scene: ${describeLink(d, l)}`);
  const about = () => d.storyLinks.filter((l) => l.target === id).map((l) => `Scene: ${describeLink(d, l)}`);
  let uses: string[] = [];
  if (kind === 'characters') {
    uses = [
      ...d.battleMaps.filter((m) => m.placements.some((p) => p.characterId === id) || m.win.characterId === id).map((m) => m.name),
      ...d.townMaps.filter((t) => t.things.some((x) => x.characterId === id)).map((t) => t.name),
      ...d.characters.filter((c) => c.rivalId === id).map((c) => `${c.name}'s rival`),
      ...inLinks((s) => ((s.do === 'say' || s.do === 'ask' || s.do === 'emote') && s.who === id) || ((s.do === 'join' || s.do === 'foe') && s.characterId === id)),
      ...about(),
    ];
  } else if (kind === 'things') {
    uses = [...inLinks((s) => ((s.do === 'say' || s.do === 'ask' || s.do === 'emote') && s.who === id) || (s.do === 'move' && s.thingId === id) || (s.do === 'sleep' && s.who === id)), ...about()];
  } else if (kind === 'items') {
    uses = [
      ...d.townMaps.flatMap((t) => t.things.filter((x) => x.itemId === id).map((x) => `${t.name}: ${x.name}`)),
      ...d.townMaps.flatMap((t) => t.things.filter((x) => x.sells?.includes(id)).map((x) => `${t.name}: ${x.name} sells it`)),
      ...d.characters.filter((c) => c.gear?.weaponId === id || c.gear?.shieldId === id || c.gear?.itemIds?.includes(id)).map((c) => `${c.name} ${c.faction === 'enemy' ? 'holds' : 'starts with'} it`),
      ...d.characters.filter((c) => c.carries?.some((x) => x.itemId === id)).map((c) => `${c.name} carries it`),
      ...d.battleMaps.flatMap((m) => m.placements
        .filter((p) => p.gear?.weaponId === id || p.gear?.shieldId === id || p.carries?.some((x) => x.itemId === id))
        .map((p) => `${d.characters.find((c) => c.id === p.characterId)?.name ?? 'An enemy'} has it in ${m.name}`)),
      ...inLinks((s) => s.do === 'item' && s.itemId === id),
      ...d.storyLinks.filter((l) => l.itemId === id).map((l) => `Used in: ${describeLink(d, l)}`),
    ];
  } else if (kind === 'skills') {
    uses = [
      ...d.disciplines.flatMap((x) => x.unlocks.filter((u) => u.skillId === id).map((u) => `${x.name}, level ${u.level}`)),
      ...d.characters.flatMap((c) => (c.kit?.skills ?? []).filter((k) => k.skillId === id).map((k) => `${c.name}, level ${k.level}${k.promoted ? ', once promoted' : ''}`)),
      ...d.characters.filter((c) => c.answer?.skillId === id).map((c) => `${c.name} answers a hit with it`),
      ...d.characters.filter((c) => c.signature?.when === id).map((c) => `${c.name}'s signature move`),
    ];
  } else if (kind === 'disciplines') {
    uses = [
      ...d.characters.filter((c) => c.disciplines.includes(id)).map((c) => c.name),
      ...d.characters.filter((c) => c.promotions?.some((p) => p.disciplineId === id)).map((c) => `${c.name}, when promoted`),
      ...d.items.filter((i) => i.usableBy?.includes(id)).map((i) => i.name),
    ];
  } else if (kind === 'aiProfiles') {
    uses = [
      ...d.characters.filter((c) => c.aiProfile === id).map((c) => c.name),
      ...d.battleMaps.filter((m) => m.placements.some((p) => p.aiProfile === id) || Object.values(m.strategies ?? {}).some((w) => w.includes(id))).map((m) => `An enemy in ${m.name}`),
    ];
  } else if (kind === 'tiles') {
    const code = d.tiles.find((t) => t.id === id)?.code ?? '';
    uses = [
      ...d.battleMaps.filter((m) => [...m.rowsData, ...(m.topRows ?? [])].some((r) => r.includes(code))).map((m) => m.name),
      ...d.townMaps.filter((m) => [...m.groundRows, ...(m.topRows ?? []), ...(m.roofRows ?? [])].some((r) => r.includes(code))).map((m) => m.name),
      ...d.stamps.filter((x) => [...x.ground, ...x.tops, ...(x.roofs ?? [])].some((r) => r.includes(code))).map((x) => `The stamp ${x.name}`),
      ...d.tiles.filter((t) => t.id !== id && Object.values(t.transforms).some((x) => x.into === id)).map((t) => `${t.name} turns into it`),
    ];
  } else {
    uses = [
      ...[...d.townMaps, d.worldMap].filter((m) => m.id !== id).flatMap((m) => m.portals.filter((p) => p.targetMapId === id).map((p) => `${m.name}: door "${p.label}"`)),
      ...d.campaign.acts.flatMap((a) => a.nodes.filter((n) => n.refId === id && (n.kind === 'town' || n.kind === 'battle')).map((n) => `Story: ${n.label}`)),
      ...inLinks((s) => (s.do === 'map' || s.do === 'fight') && s.mapId === id),
    ];
  }
  return [...new Set(uses)];
}

type ArtOwner = Pick<GameData['characters'][number], 'assetId' | 'portraitAssetId' | 'frontAssetId' | 'backAssetId' | 'battleArt'>;
const ownPictures = (o: ArtOwner) => [
  o.assetId, o.portraitAssetId, o.frontAssetId, o.backAssetId, o.battleArt?.assetId,
  ...Object.values(o.battleArt?.attacks ?? {}).map((x) => x?.assetId),
];

/** Every picture the game points at, and who needs it. */
export function picturesNeeded(d: GameData): Array<{ who: string; id: string }> {
  const all: Array<[string, string | undefined]> = [
    ...d.tiles.map((t): [string, string | undefined] => [`Tile: ${t.name}`, t.assetId]),
    ...d.tiles.map((t): [string, string | undefined] => [`Fights on ${t.name}`, t.fightAssetId]),
    ...d.battleMaps.flatMap((m) => (m.landmarks ?? []).map((l): [string, string | undefined] => [`${m.name}: ${l.name}`, l.assetId])),
    ...d.items.flatMap((i): Array<[string, string | undefined]> => [[i.name, i.assetId], [`${i.name}, in the hand`, i.heldPicture?.assetId]]),
    ...d.characters.flatMap((c) => [
      ...[...ownPictures(c), c.signature?.assetId, ...Object.values(c.moves ?? {}).map((m) => m?.assetId)].map((id): [string, string | undefined] => [c.name, id]),
      ...(c.promotions ?? []).flatMap((p) => [...ownPictures(p), ...Object.values(p.moves ?? {}).map((m) => m?.assetId)].map((id): [string, string | undefined] => [`${c.name}, promoted`, id])),
    ]),
    ...d.townMaps.flatMap((t) => (t.lounge ?? []).map((s): [string, string | undefined] => [`${t.name}: a hero's own corner`, s.busy?.assetId])),
    ...d.townMaps.flatMap((t) => t.things.flatMap((x): Array<[string, string | undefined]> => [x.assetId, x.sleepAssetId, x.portraitAssetId, x.frontAssetId, x.backAssetId].map((id) => [`${t.name}: ${x.name}`, id]))),
    [d.campaign.storyteller.name, d.campaign.storyteller.assetId],
    [d.campaign.storyteller.name, d.campaign.storyteller.portraitAssetId],
    ['Master picture', d.gameStyle.masterAssetId],
    ['Portrait to match', d.gameStyle.faceAssetId],
  ];
  return all.flatMap(([who, id]) => (id ? [{ who, id }] : []));
}
export const pictureUses = (d: GameData, id: string) => [...new Set(picturesNeeded(d).filter((p) => p.id === id).map((p) => p.who))];

/** Pointers in scenes, doors and maps to things that no longer exist. */
export function brokenPointers(d: Omit<GameData, 'gameStyle'>): string[] {
  const out: string[] = [];
  const things = new Set(d.townMaps.flatMap((t) => t.things.map((x) => x.id)));
  const chars = new Set(d.characters.map((c) => c.id));
  const items = new Set(d.items.map((i) => i.id));
  const flags = new Set(d.storyFlags.map((f) => f.id));
  const maps = new Set([...d.battleMaps, ...d.townMaps, d.worldMap].map((m) => m.id));
  const stops = new Set(d.campaign.acts.flatMap((a) => a.nodes.map((n) => n.id)));
  const needFlag = (id: string | undefined, where: string) => {
    if (id && !flags.has(id)) out.push(`${where}: its story moment was deleted.`);
  };
  for (const l of d.storyLinks) {
    const where = describeLink(d, l);
    if (l.mapId && !maps.has(l.mapId)) out.push(`${where}: its map was deleted.`);
    if (l.target && !(l.when === 'stop' ? stops.has(l.target) : things.has(l.target) || chars.has(l.target))) out.push(`${where}: who or what it is about was deleted.`);
    l.onlyIf?.forEach((c) => needFlag(c.flag, where));
    for (const s of everyStep(l.steps)) {
      if ((s.do === 'say' || s.do === 'ask' || s.do === 'emote') && s.who && s.who !== 'storyteller' && !chars.has(s.who) && !things.has(s.who)) out.push(`${where}: a speaker was deleted.`);
      if ((s.do === 'join' || s.do === 'foe') && !chars.has(s.characterId)) out.push(`${where}: a character was deleted.`);
      if (s.do === 'item' && !items.has(s.itemId)) out.push(`${where}: an item was deleted.`);
      if (s.do === 'moment') needFlag(s.flag, where);
      if (s.do === 'move' && !things.has(s.thingId)) out.push(`${where}: something it moves was deleted.`);
      if (s.do === 'sleep' && (s.who === EVERYONE ? !maps.has(s.mapId) : !things.has(s.who))) out.push(`${where}: who falls asleep or wakes was deleted.`);
    }
  }
  for (const m of [...d.townMaps, d.worldMap]) {
    for (const p of m.portals) {
      needFlag(p.unlockFlag, `${m.name}, door "${p.label}"`);
    }
    for (const t of 'things' in m ? m.things : []) {
      needFlag(t.showsWhen, `${m.name}, ${t.name}`);
      needFlag(t.goesWhen, `${m.name}, ${t.name}`);
    }
    for (const s of ('lounge' in m && m.lounge) || []) needFlag(s.when, `${m.name}, a hero's own corner`);
  }
  for (const c of d.characters) {
    if ([gearOf(c).weaponId, gearOf(c).shieldId, ...(c.carries ?? []).map((x) => x.itemId)].some((i) => i && !items.has(i))) out.push(`${c.name}: something they have was deleted.`);
  }
  const lessons = new Set(d.disciplines.map((x) => x.id));
  for (const c of d.characters) {
    if (!c.kit && c.promotions?.some((p) => !lessons.has(p.disciplineId))) out.push(`${c.name}: a class they could be promoted to was deleted.`);
  }
  for (const m of d.battleMaps) {
    for (const p of m.placements) {
      if (!chars.has(p.characterId)) out.push(`${m.name}: an enemy was deleted.`);
      if ([p.gear?.weaponId, p.gear?.shieldId, ...(p.carries ?? []).map((x) => x.itemId)].some((i) => i && !items.has(i))) out.push(`${m.name}: something an enemy has was deleted.`);
    }
    needFlag(m.winFlag, m.name);
  }
  return [...new Set(out)];
}

const NEEDS_TARGET = ['talk', 'look', 'chest', 'crate', 'fall'];

/** Things left half done: maps not made yet, and links with something still to choose. */
export function unmadeMaps(d: Omit<GameData, 'gameStyle'>): string[] {
  const maps = new Set(['@last', ...[...d.battleMaps, ...d.townMaps, d.worldMap].map((m) => m.id)]);
  return [
    ...[...d.townMaps, d.worldMap].flatMap((m) =>
      m.portals.filter((p) => !maps.has(p.targetMapId)).map((p) => `${m.name}, door "${p.label}": that map has not been made yet.`)),
    ...d.storyLinks
      .filter((l) => everyStep(l.steps).some((s) => (s.do === 'map' || s.do === 'fight') && !maps.has(s.mapId)))
      .map((l) => `${describeLink(d, l)}: it leads to a map that has not been made yet.`),
    ...d.storyLinks
      .filter((l) => l.when === 'step' && (l.col === undefined || l.row === undefined))
      .map((l) => `${describeLink(d, l)}: choose the square.`),
    ...d.storyLinks
      .filter((l) => NEEDS_TARGET.includes(l.when) && !l.target)
      .map((l) => `${describeLink(d, l)}: choose who or what.`),
    ...d.storyLinks
      .filter((l) => everyStep(l.steps).some((s) => s.do === 'moment' && !s.flag))
      .map((l) => `${describeLink(d, l)}: choose the story moment.`),
    ...d.storyLinks
      .filter((l) => l.onlyIf?.some((c) => !c.flag))
      .map((l) => `${describeLink(d, l)}: choose what it waits for.`),
    ...d.storyLinks
      .filter((l) => everyStep(l.steps).some((s) => s.do === 'ask' && s.answers.some((a) => !a.text.trim())))
      .map((l) => `${describeLink(d, l)}: an answer has no words yet.`),
  ];
}
