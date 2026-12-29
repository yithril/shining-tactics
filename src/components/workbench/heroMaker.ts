import { CREATURE_POSES, furthest, reaches } from '../../engine/creature';
import { followHand, guessHit, MOVE_SIZE, type MoveSlot } from '../../engine/signature';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { backRequest, battleRequest, changeRequest, extraRequests, faceRequest, frontRequest, mapRequest, moveRequest, type PictureRequest, type SizedPicture } from '../../engine/heroArt';
import { attacksFor, BATTLE_COLS, BATTLE_FRAMES, BATTLE_SIZE, lookOf, mainColours, MAP_SIZE, weaponOf, type AttackMotion, type Look } from '../../engine/looks';
import { fitHands } from '../../engine/grip';
import { respectLock, respectPromotionLock } from '../../engine/pictureLock';
import { evenness, sidesAgree } from '../../engine/pictureChecks';
import { countFigures, tidySheet } from '../../engine/tidySheet';
import { drawPoseGuide, guideCols, guideHands, guideMarks, poseWords } from '../../game/poseGuides';
import { drawMapSheet } from '../../game/standIns';
import type { CharacterDef, HandMark, Palette, Promotion, TownThing } from '../../schemas/gameSchemas';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { pixelsOf } from '../Figure';
import { balance, findJoints, keepPicture, makePictures, palettePng, readPixels, readySend, setKey, storePicture, toPng } from './artTools';

type Extra = Exclude<AttackMotion, 'swing'>;
type Parts = Pick<CharacterDef, 'portraitAssetId' | 'frontAssetId' | 'backAssetId' | 'assetId' | 'battleArt' | 'artWords' | 'picturesLocked'>;

const blank = (w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  return c;
};
/** Portraits are see-through behind the person. They are sent on the flat green they were painted on. */
const sendFace = (file: string, most?: number, step?: number) => readySend(file, most, step, '#0b6321');
const base64Of = (c: HTMLCanvasElement) => c.toDataURL('image/png').split(',')[1];

/** Cuts a sheet into single pictures. */
const cutUp = (sheet: HTMLCanvasElement, cols: number, count: number, size: number) =>
  Array.from({ length: count }, (_, i) => base64Of(blank(size, size, (g) => {
    g.imageSmoothingEnabled = false;
    const cell = sheet.width / cols;
    g.drawImage(sheet, (i % cols) * cell, Math.floor(i / cols) * cell, cell, cell, 0, 0, size, size);
  })));

/** Lays the pictures of a square sheet out the way the game reads them, turned the other way for heroes. */
const layOut = (sheet: CanvasImageSource & { width: number }, from: number, count: number, cols: number, flip: boolean) =>
  blank(cols * BATTLE_SIZE, Math.ceil(count / cols) * BATTLE_SIZE, (g) => {
    g.imageSmoothingEnabled = false;
    const cell = sheet.width / from;
    for (let i = 0; i < count; i++) {
      g.save();
      g.translate((i % cols) * BATTLE_SIZE, Math.floor(i / cols) * BATTLE_SIZE);
      if (flip) { g.translate(BATTLE_SIZE, 0); g.scale(-1, 1); }
      g.drawImage(sheet, (i % from) * cell, Math.floor(i / from) * cell, cell, cell, 0, 0, BATTLE_SIZE, BATTLE_SIZE);
      g.restore();
    }
  });
/** Puts each figure back in its own square. */
const tidied = async (base64: string, cell: number) => {
  const { w, h, pixels } = await readPixels(`data:image/png;base64,${base64}`);
  return toPng(tidySheet(pixels, w, h, cell, cell - 3), w, h);
};
const opened = async (base64: string) => {
  const img = new Image();
  img.src = `data:image/png;base64,${base64}`;
  await img.decode();
  return img;
};

async function joinUp(frames: readonly string[], cols: number, size: number): Promise<string> {
  const pictures = await Promise.all(frames.map(opened));
  return base64Of(blank(cols * size, Math.ceil(frames.length / cols) * size, (g) => {
    g.imageSmoothingEnabled = false;
    pictures.forEach((p, i) => g.drawImage(p, (i % cols) * size, Math.floor(i / cols) * size, size, size));
  }));
}

const ATTACK_NAMES: Record<Extra, string> = { thrust: 'thrusting', throw: 'throwing', shoot: 'shooting', bare: 'fighting bare-handed' };
const EXTRAS = Object.keys(ATTACK_NAMES) as Extra[];

/** Which pictures to make again. The body changes everything after it. */
export type Redo = 'all' | 'map' | 'battle' | 'hands';

interface Job { doing: string | null; trouble: string[] }
/** Kept outside the screen, so making someone carries on while you go back to your map. */
export const useJobs = create<{ jobs: Record<string, Job & { name: string }> }>(() => ({ jobs: {} }));
const tellJob = (owner: string, name: string, job: Job) => useJobs.setState((s) => ({ jobs: { ...s.jobs, [owner]: { ...job, name } } }));
const isBusy = (owner: string) => Boolean(useJobs.getState().jobs[owner]?.doing);
export const ownerOf = (c: CharacterDef, promotion?: Promotion) => (promotion ? `${c.id}_as_${promotion.disciplineId}` : c.id);

const now = () => useWorkbenchStore.getState();
const seed = () => Math.floor(Math.random() * 1e9);
const fileOf = (id: string | undefined) => {
  const f = now().approvedAssets.find((a) => a.id === id)?.file;
  if (!f) throw new Error('A picture it needs is missing. Make them again.');
  return f;
};
const asPicture = (guide: HTMLCanvasElement) => ({ base64: base64Of(guide), w: guide.width, h: guide.height });
/** Shows only where each one goes, so a creature is not pulled into the shape of a person. */
const ovals = (cols: number, cell: number, count: number) => blank(cols * cell, cols * cell, (g) => {
  g.fillStyle = '#8a8f99';
  for (let i = 0; i < count; i++) {
    g.beginPath();
    g.ellipse((i % cols + 0.5) * cell, (Math.floor(i / cols) + 0.54) * cell, cell * 0.32, cell * 0.4, 0, 0, Math.PI * 2);
    g.fill();
  }
});
const poseGuide = (motion: Extra | null, cast: CharacterDef['castPose']) => blank(guideCols(motion) * BATTLE_SIZE, guideCols(motion) * BATTLE_SIZE, (g) => drawPoseGuide(g, motion, cast));

type Patch = Partial<Parts> & { spritePalette?: Palette };
/** Changes someone's pictures. Reads them fresh, because pictures arrive long after the button was pressed. */
function putPictures(id: string, disciplineId: string | undefined, patch: Patch) {
  const c = now().characters.find((x) => x.id === id);
  if (!c) return;
  if (!disciplineId) return now().updateCharacter(id, respectLock(c, patch));
  const { spritePalette: _same, ...rest } = patch;
  now().updateCharacter(id, { promotions: c.promotions?.map((p) => (p.disciplineId === disciplineId ? { ...p, ...respectPromotionLock(p, rest) } : p)) });
}

/** Finds the hands in a finished sheet. Whatever cannot be found keeps its old mark, or the one from the guide. */
async function findHands(hero: boolean, assetId: string, motion: Extra | null, staff: boolean, cast: CharacterDef['castPose'], old?: readonly HandMark[]): Promise<{ marks: HandMark[]; count: number }> {
  const start = guideMarks(hero, motion, staff, cast).map((m, i) => ({ ...m, angle: old?.[i]?.angle ?? m.angle }));
  const p = await readPixels(fileOf(assetId));
  const picture = blank(p.w, p.h, (g) => g.putImageData(new ImageData(new Uint8ClampedArray(p.pixels), p.w, p.h), 0, 0));
  const joints = await findJoints(cutUp(picture, motion ? 4 : BATTLE_COLS, start.length, BATTLE_SIZE));
  const fitted = fitHands(start, guideHands(hero, motion, cast), joints, hero);
  return { marks: fitted.map((m, i) => (m === start[i] ? (old?.[i] ?? m) : m)), count: fitted.filter((m, i) => m !== start[i]).length };
}
const NO_HANDS = 'Their hands could not be found, so check how they hold things.';

/** Every way of attacking they could need: for what they hold now, and for every weapon they are able to use. */
export function ownAttacksOf(c: CharacterDef): readonly Extra[] {
  // A creature has nothing in its hands, so its one way of attacking is always right.
  if (c.creature) return [];
  const holds = weaponOf(now().items.find((i) => i.id === c.gear?.weaponId)).kind;
  return attacksFor([holds, ...(c.kit?.weapons ?? [])]);
}
export function whatIsMissing(c: CharacterDef, promotion?: Promotion): boolean {
  const own: Parts = promotion ?? c;
  if (promotion?.look === 'extra') return !own.assetId || !own.battleArt;
  return !own.frontAssetId || !own.backAssetId || !own.assetId || !own.battleArt || ownAttacksOf(c).some((a) => !own.battleArt?.attacks?.[a]);
}

/** Portraits a new one should look painted alongside: the one picked in Game style, then the heroes'. */
export async function facesToMatch(notId?: string): Promise<SizedPicture[]> {
  const { gameStyle, characters, approvedAssets } = now();
  const heroes = characters.filter((x) => x.faction === 'player' && x.id !== notId).map((x) => x.portraitAssetId);
  const files = [...new Set([gameStyle.faceAssetId, ...heroes])].map((id) => approvedAssets.find((a) => a.id === id)?.file).filter((f) => f !== undefined);
  return Promise.all(files.slice(0, 3).map((f) => sendFace(f)));
}

/** New portraits to choose from. */
export async function makeFaces(c: CharacterDef, promotion: Promotion | undefined, words: string, count: number, say: (w: string) => void, samePerson = false): Promise<string[]> {
  if (!words.trim()) throw new Error('Describe them in the box first.');
  const style = now().gameStyle;
  const out: string[] = [];
  const like = await facesToMatch(c.id);
  const who = samePerson && c.portraitAssetId ? await sendFace(fileOf(c.portraitAssetId)) : undefined;
  for (let n = 1; n <= count; n++) {
    say(`Drawing ${n} of ${count}…`);
    const wait = (sec: number) => say(`Drawing ${n} of ${count}… ${sec} seconds`);
    // A promotion starts from their first portrait, so it stays the same person.
    const r = promotion && c.portraitAssetId
      ? changeRequest((await sendFace(fileOf(c.portraitAssetId), 256, 4)).base64, `The same person, now: ${words}`)
      : faceRequest(style, words, { like, who, palette: palettePng(style.palette) }, seed(), c.creature);
    out.push(...await makePictures(r.path, promotion && c.portraitAssetId ? { ...r.body, no_background: false, seed: seed() } : r.body, wait));
  }
  return out;
}

/**
 * Makes every picture of someone from their portrait: body, walking and fighting.
 * Villagers of a town only walk, so they get no battle pictures.
 * Only makes what is missing, unless told what to redo and what was wrong with it.
 */
export async function makeHero(c: CharacterDef, promotion?: Promotion, redo?: { what: Redo; wrong: string; /** Send only how they look from behind, and maybe a sheet of theirs that is already right. */ behind?: { likeId?: string; /** Drawn from this picture instead of the one straight from behind, for someone whose back hides everything. */ fromId?: string } }, putVillager?: (patch: Patch) => void): Promise<void> {
  const owner = ownerOf(c, promotion);
  if (isBusy(owner)) return;
  const name = promotion?.name || c.name;
  const style = now().gameStyle;
  const hero = c.faction === 'player';
  const own: Parts = promotion ?? c;
  const fix = redo?.wrong ?? '';
  const words = own.artWords ?? '';
  const ownAttacks = ownAttacksOf(c);
  const staff = !c.creature && weaponOf(now().items.find((i) => i.id === c.gear?.weaponId)).kind === 'staff';
  const put = putVillager ?? ((patch: Patch) => putPictures(c.id, promotion?.disciplineId, patch));
  const notes: string[] = [];
  const doing = new Set<string>();
  const show = (what: string, on: boolean) => { if (on) doing.add(what); else doing.delete(what); tellJob(owner, name, { doing: [...doing].join(' and ') || 'Finishing', trouble: [] }); };
  tellJob(owner, name, { doing: 'Getting ready', trouble: [] });
  // Asked to change them, so the lock steps aside until it is done.
  const wasLocked = Boolean(own.picturesLocked);
  if (wasLocked) put({ picturesLocked: undefined });

  const { creature } = c;
  const says = (motion: Extra | null): readonly string[] => (creature ? CREATURE_POSES : poseWords(motion, staff, c.castPose));
  const guideLook: Look = { palette: lookOf(c, promotion).palette, mood: c.portraitMood, mounted: false };
  const mapGuide = () => creature ? ovals(3, MAP_SIZE, 9) : blank(MAP_SIZE * 3, MAP_SIZE * 3, (g) => drawMapSheet(g, guideLook));
  const finishPoses = async (b: string, motion: Extra | null) => base64Of(layOut(await opened(await tidied(b, BATTLE_SIZE)), guideCols(motion), says(motion).length, motion ? 4 : BATTLE_COLS, hero));

  /** Saves every choice, keeps the best, and hands it back ready to be the example for the next step. */
  const settle = async (slot: string, pictures: string[], best: number) => {
    const ids = pictures.map((_, n) => `${setKey(owner, slot)}${Date.now().toString(36)}${n}`);
    for (const [n, base64] of pictures.entries()) await storePicture({ category: 'characters', id: ids[n], base64, prompt: words, style, snap: true });
    const { approved } = await keepPicture('characters', ids[best]);
    if (approved) now().setApprovedAssets(approved);
    return ids[best];
  };
  const kept = (id: string) => readySend(fileOf(id));
  const body = async (slot: 'front' | 'back', request: PictureRequest) => {
    show('the body', true);
    const made = await makePictures(request.path, request.body, () => undefined);
    // Two of them side by side look very even, but only one may be kept.
    const scores = await Promise.all(made.map(async (b) => { const p = await readPixels(`data:image/png;base64,${b}`); return evenness(p.pixels, p.w, p.h) - (countFigures(p.pixels, p.w, p.h, p.w) === 1 ? 0 : 1); }));
    const id = await settle(slot, made, scores.indexOf(Math.max(...scores)));
    show('the body', false);
    return id;
  };
  /** Makes a sheet, checks it, and makes it once more if something is plainly wrong. */
  const sheet = async (what: string, slot: string, request: () => PictureRequest, cell: number, count: number, finish: (b: string) => Promise<string>, alsoRight: (px: Uint8ClampedArray) => boolean = () => true) => {
    show(what, true);
    try {
      let made = '';
      for (let tries = 1; tries <= 2; tries++) {
        const r = request();
        [made] = await makePictures(r.path, r.body, () => undefined);
        const p = await readPixels(`data:image/png;base64,${made}`);
        if (countFigures(p.pixels, p.w, p.h, cell) === count && alsoRight(tidySheet(p.pixels, p.w, p.h, cell, cell - 3))) break;
        if (tries === 2) notes.push(`Have a look at ${what}, something may be off.`);
      }
      return await settle(slot, [await finish(made)], 0);
    } finally {
      show(what, false);
    }
  };

  /** One thing added to the pictures they already have, such as wings. */
  const makeExtra = async () => {
    if (!words.trim()) throw new Error('Say what is added first.');
    const recoloured = async (id: string | undefined) => {
      const sheetOf = id && (await pixelsOf(now().approvedAssets, id, { ...lookOf(c, promotion), fresh: [] }));
      if (!sheetOf) throw new Error(`Make ${c.name}'s own pictures first.`);
      return sheetOf;
    };
    const set = async (what: string, slot: string, requests: PictureRequest[], cols: number, size: number) => {
      show(what, true);
      try {
        const done: string[] = [];
        for (const r of requests) {
          const want = (r.body.edit_images as unknown[]).length;
          const part = await makePictures(r.path, r.body, () => undefined);
          if (part.length < want) throw new Error(`PixelLab sent ${part.length} pictures instead of ${want}. Try again.`);
          done.push(...part.slice(0, want));
        }
        return await settle(slot, [await joinUp(done, cols, size)], 0);
      } finally {
        show(what, false);
      }
    };
    const added = fix ? `${words}. ${fix}` : words;
    const again = redo?.what;
    if (again !== 'battle' && (again || !own.assetId)) put({ assetId: await set('walking', 'map', extraRequests(cutUp(await recoloured(c.assetId), 3, 9, MAP_SIZE), MAP_SIZE, added), 3, MAP_SIZE) });
    if (again !== 'map' && (again || !own.battleArt)) {
      const assetId = await set('fighting', 'battle', extraRequests(cutUp(await recoloured(c.battleArt?.assetId), BATTLE_COLS, BATTLE_FRAMES, BATTLE_SIZE), BATTLE_SIZE, added), BATTLE_COLS, BATTLE_SIZE);
      // The body has not changed, so the hands have not moved.
      put({ battleArt: { ...own.battleArt, assetId, marks: own.battleArt?.marks ?? c.battleArt!.marks } });
    }
  };

  /** Puts weapons and shields where the hands really are, in the pictures they have. */
  const refit = async () => {
    const base = own.battleArt;
    if (!base) return;
    show('how they hold things', true);
    const main = await findHands(hero, base.assetId, null, staff, c.castPose, base.marks);
    const attacks = { ...base.attacks };
    let { count } = main;
    for (const m of EXTRAS) {
      const a = attacks[m];
      if (!a) continue;
      const f = await findHands(hero, a.assetId, m, staff, c.castPose, a.marks);
      count += f.count;
      attacks[m] = { ...a, marks: f.marks };
    }
    put({ battleArt: { ...base, marks: main.marks, ...(base.attacks ? { attacks } : {}) } });
    if (!count) notes.push(NO_HANDS);
  };

  const makeEverything = async () => {
    const what = redo?.what;
    const had: Parts = what === 'all' ? {} : { ...own, ...(what === 'map' ? { assetId: undefined } : {}), ...(what === 'battle' ? { battleArt: undefined } : {}) };
    let { frontAssetId, backAssetId } = had;
    if (!frontAssetId) {
      frontAssetId = await body('front', frontRequest(style, await sendFace(fileOf(own.portraitAssetId ?? '')), seed(), fix, creature));
      const colours = promotion ? undefined : mainColours((await readPixels(fileOf(frontAssetId))).pixels, c.spritePalette);
      put({ frontAssetId, ...(colours ? { spritePalette: colours } : {}) });
    }
    const front = await kept(frontAssetId);
    if (!backAssetId) put({ backAssetId: (backAssetId = await body('back', backRequest(style, front, seed(), fix, creature))) });
    const back = await kept(redo?.behind?.fromId ?? backAssetId);
    const behind = redo?.behind && { like: redo.behind.likeId ? await kept(redo.behind.likeId) : undefined };
    const poses = (motion: Extra | null) => sheet(motion ? ATTACK_NAMES[motion] : 'fighting and casting', motion ?? 'battle',
      () => battleRequest(style, hero, { front, back, behind, guide: asPicture(creature ? ovals(guideCols(motion), BATTLE_SIZE, says(motion).length) : poseGuide(motion, c.castPose)) }, says(motion), motion ? '' : c.castWords, seed(), fix, creature ? { attackWords: c.attackWords } : undefined),
      BATTLE_SIZE, says(motion).length, async (b) => finishPoses(b, motion));
    let art = had.battleArt;
    const attacks: NonNullable<NonNullable<Parts['battleArt']>['attacks']> = {};
    const saveArt = () => {
      if (!art) return;
      if (Object.keys(attacks).length) art = { ...art, attacks: { ...art.attacks, ...attacks } };
      put({ battleArt: art });
    };
    /** Saved with the guide's marks first, so a finished picture is never lost while the hands are found. */
    const withHands = async (motion: Extra | null, take: (a: { assetId: string; marks: HandMark[] }) => void) => {
      const assetId = await poses(motion);
      take({ assetId, marks: guideMarks(hero, motion, staff, c.castPose) });
      saveArt();
      if (creature) return;
      show('how they hold things', true);
      const f = await findHands(hero, assetId, motion, staff, c.castPose).catch(() => null);
      show('how they hold things', false);
      if (!f?.count) { if (!notes.includes(NO_HANDS)) notes.push(NO_HANDS); return; }
      take({ assetId, marks: f.marks });
      saveArt();
    };
    const jobs: Array<Promise<unknown>> = [];
    if (!had.assetId) jobs.push(sheet('walking', 'map', () => mapRequest(style, front, back, asPicture(mapGuide()), seed(), fix, creature, c.movementClass === 'flyer'), MAP_SIZE, 9, (b) => tidied(b, MAP_SIZE), (px) => sidesAgree(px, MAP_SIZE, creature ? 0.05 : 0)).then((assetId) => put({ assetId })));
    if (!art && !putVillager) jobs.push(withHands(null, (a) => { art = { ...art, ...a }; }));
    for (const m of ownAttacks) if (!putVillager && !had.battleArt?.attacks?.[m]) jobs.push(withHands(m, (a) => { attacks[m] = a; }));
    const results = await Promise.allSettled(jobs);
    for (const r of results) if (r.status === 'rejected') notes.push(r.reason instanceof Error ? r.reason.message : 'Some pictures could not be made.');
  };

  try {
    if (redo?.what === 'hands') await refit();
    else if (promotion?.look === 'extra') await makeExtra();
    else await makeEverything();
  } catch (err) {
    notes.push(err instanceof Error ? err.message : 'Something went wrong.');
  } finally {
    // Someone finished locks by themselves, so nothing replaces their pictures by accident.
    if (wasLocked || !notes.length) put({ picturesLocked: true });
    tellJob(owner, name, { doing: null, trouble: notes });
  }
}

/** Whether pictures can be made right now, and what is left to spend. */
export function usePixelLab(refresh: unknown = null) {
  const locked = useWorkbenchStore((s) => s.gameStyle.locked);
  const [money, setMoney] = useState<{ plan: string; left: string } | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void balance().then((m) => live && setMoney(m));
    return () => { live = false; };
  }, [refresh]);
  return { money, ready: locked && Boolean(money), why: !locked ? 'Lock your art style first, in the Library under Game settings.' : money === null ? 'PixelLab is not connected. Put your key in .env.local and start the Workbench again.' : null };
}

/** A villager as someone who can be drawn. */
export const villagerAsCast = (t: TownThing): CharacterDef => ({
  id: t.id, name: t.name, faction: 'player', isLeader: false, isBoss: false, level: 1, disciplines: [], movementClass: 'foot', weaponRange: [1, 1],
  stats: { hp: 1, mp: 0, att: 0, def: 0, agi: 0, mov: 1 }, portraitMood: 'hero',
  spritePalette: { primary: t.color ?? '#5a6378', secondary: '#4a352a', cape: t.color ?? '#5a6378', accent: t.accent ?? '#f0c44d' },
  artWords: t.artWords, portraitAssetId: t.portraitAssetId, assetId: t.assetId, frontAssetId: t.frontAssetId, backAssetId: t.backAssetId,
});
/** Draws a villager: their body and how they walk. */
export const makeVillager = (mapId: string, t: TownThing, redo?: { what: Redo; wrong: string }) =>
  makeHero(villagerAsCast(t), undefined, redo, ({ assetId, frontAssetId, backAssetId }) => {
    const patch = Object.fromEntries(Object.entries({ assetId, frontAssetId, backAssetId }).filter(([, v]) => v));
    const town = now().townMaps.find((m) => m.id === mapId);
    if (town && Object.keys(patch).length) now().updateTownMap(mapId, { things: town.things.map((x) => (x.id === t.id ? { ...x, ...patch } : x)) });
  });

// ---------- Signature moves ----------

const moveOwner = (id: string, slot: MoveSlot) => `${id}_${slot === 'signature' ? 'move' : slot}`;
export const useMoveJob = (id: string, slot: MoveSlot) => useJobs((s) => s.jobs[moveOwner(id, slot)]);
const MOVE_KEY = 'move';
/** Found once for each try, however often it is looked at. */
const readings = new Map<string, Promise<MoveReading>>();
export interface MoveReading { marks: Array<HandMark | null>; hit: number }

/** Where the weapon goes in each picture of a try, and when the blow lands. Empty places where no hand was seen. */
export function readMove(c: CharacterDef, asset: { id: string; file: string }): Promise<MoveReading> {
  const key = `${asset.id}${c.creature ? ' creature' : ''}`;
  const old = readings.get(key);
  if (old) return old;
  const looking = (async (): Promise<MoveReading> => {
    const p = await readPixels(asset.file);
    const row = blank(p.w, p.h, (g) => g.putImageData(new ImageData(new Uint8ClampedArray(p.pixels), p.w, p.h), 0, 0));
    const count = Math.round(p.w / p.h);
    const hero = c.faction === 'player';
    if (c.creature) return { marks: Array(count).fill(null), hit: furthest(reaches(p.pixels, p.w, p.h, count, hero)) };
    const ready = c.battleArt?.marks[0] ?? guideMarks(hero)[0];
    // The ready picture sits in the middle of a bigger square here.
    const wider = (v: number) => (v * BATTLE_SIZE + (MOVE_SIZE - BATTLE_SIZE) / 2) / MOVE_SIZE;
    const marks = followHand(await findJoints(cutUp(row, count, count, MOVE_SIZE)), { ...ready, x: wider(ready.x), y: wider(ready.y) }, hero);
    return { marks, hit: guessHit(marks, hero) };
  })();
  readings.set(key, looking);
  // A lost connection may work the next time.
  looking.then((m) => { if (!c.creature && !m.marks.some(Boolean)) readings.delete(key); }, () => readings.delete(key));
  return looking;
}

/** Draws a few tries of a move, starting from their own ready picture. They wait to be chosen, even if the page is left. */
export async function makeMove(c: CharacterDef, slot: MoveSlot, words: string, fix = '', tries = 2): Promise<void> {
  const owner = moveOwner(c.id, slot);
  if (isBusy(owner)) return;
  const tell = (doing: string | null, trouble: string[] = []) => tellJob(owner, c.name, { doing, trouble });
  tell('Getting ready');
  const trouble: string[] = [];
  try {
    const sheet = c.battleArt && (await pixelsOf(now().approvedAssets, c.battleArt.assetId));
    if (!sheet) throw new Error(`Make ${c.name}'s fighting pictures first.`);
    const [first] = cutUp(sheet, BATTLE_COLS, 1, BATTLE_SIZE);
    const standing = await opened(first);
    const edge = (MOVE_SIZE - BATTLE_SIZE) / 2;
    const ready = base64Of(blank(MOVE_SIZE, MOVE_SIZE, (g) => g.drawImage(standing, edge, edge)));
    const stamp = Date.now().toString(36);
    let done = 0;
    tell(`${tries} tries`);
    const results = await Promise.allSettled(Array.from({ length: tries }, async (_, n) => {
      const r = moveRequest(words, ready, c.faction === 'player', fix, seed(), c.creature, slot);
      const made = await makePictures(r.path, r.body, () => undefined);
      if (made.length < 4) throw new Error('PixelLab sent too few pictures. Try again.');
      const id = `${setKey(owner, MOVE_KEY)}${stamp}${n}`;
      const { staging } = await storePicture({ category: 'characters', id, base64: await joinUp(made, made.length, MOVE_SIZE), prompt: words, style: now().gameStyle, snap: true });
      const stored = staging?.find((a) => a.id === id);
      done += 1;
      tell(done < tries ? `${tries} tries, ${done} ready` : c.creature ? 'the last of it' : 'how they hold things');
      if (stored) await readMove(c, stored).catch(() => undefined);
    }));
    for (const r of results) if (r.status === 'rejected') trouble.push(r.reason instanceof Error ? r.reason.message : 'One try could not be made.');
  } catch (err) {
    trouble.push(err instanceof Error ? err.message : 'Something went wrong.');
  } finally {
    tell(null, [...new Set(trouble)]);
  }
}
export const moveKey = (id: string, slot: MoveSlot) => setKey(moveOwner(id, slot), MOVE_KEY);
