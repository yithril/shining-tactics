import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { backRequest, battleRequest, changeRequest, extraRequests, faceRequest, frontRequest, mapRequest, type PictureRequest } from '../../engine/heroArt';
import { BATTLE_COLS, BATTLE_FRAMES, BATTLE_SIZE, lookOf, mainColours, MAP_SIZE, POSES, walkSheet, weaponOf, type AttackMotion, type Look, type Pose } from '../../engine/looks';
import type { AssetManifestEntry, BattleArt, CharacterDef, HandMark, Palette, Promotion } from '../../schemas/gameSchemas';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { fitHands } from '../../engine/grip';
import { evenness, sidesAgree } from '../../engine/pictureChecks';
import { countFigures, tidySheet } from '../../engine/tidySheet';
import { drawPoseGuide, guideCols, guideHands, guideMarks, poseWords } from '../../game/poseGuides';
import { drawMapSheet } from '../../game/standIns';
import { BattlePicture, FacePicture, MapPicture, pixelsOf } from '../Figure';
import { balance, findJoints, fresh, keepPicture, makePictures, palettePng, readPixels, readySend, setKey, storePicture, toPng } from './artTools';
import { PoseExample } from './PoseExample';
import { PictureMaker, type MakeAction } from './PictureMaker';
import { Heading, Pick, TextField, Tip, toOptions } from './ui';

type Extra = Exclude<AttackMotion, 'swing'>;
type Parts = Pick<CharacterDef, 'portraitAssetId' | 'frontAssetId' | 'backAssetId' | 'assetId' | 'battleArt' | 'artWords' | 'picturesLocked'>;

const blank = (w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  return c;
};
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

const EXTRA_NAMES: Record<Extra, string> = { thrust: 'Thrusting (spears)', shoot: 'Shooting (bows)', bare: 'Bare hands' };
const EXTRAS = Object.keys(EXTRA_NAMES) as Extra[];

/**
 * Every picture of one character, each made from the ones before it.
 * With a promotion, makes the promoted version instead.
 */
export function HeroPictures({ c, promotion, onChange }: {
  c: CharacterDef;
  promotion?: Promotion;
  onChange: (patch: Partial<Parts> & { spritePalette?: Palette }) => void;
}) {
  const s = useWorkbenchStore();
  const { approvedAssets: assets, gameStyle: style } = s;
  const hero = c.faction === 'player';
  const own: Parts = promotion ?? c;
  const look = lookOf(c, promotion);
  const before = lookOf(c);
  const owner = promotion ? `${c.id}_as_${promotion.disciplineId}` : c.id;
  const extra = promotion?.look === 'extra';
  const locked = Boolean(own.picturesLocked);
  /** What is in the box right now, so a button works without leaving the box first. */
  const [typing, setTyping] = useState<string | null>(null);
  const words = typing ?? own.artWords ?? '';
  const wordsBox = {
    value: own.artWords ?? '',
    onDraft: (v: string) => setTyping(v === (own.artWords ?? '') ? null : v),
    onCommit: (artWords: string) => { setTyping(null); onChange({ artWords }); },
  };
  const [change, setChange] = useState('');
  /** What one click is making right now. */
  const [auto, setAuto] = useState<string | null>(null);
  const [trouble, setTrouble] = useState<string[]>([]);
  /** Goes up when a run ends, so every step shows what is waiting. */
  const [round, setRound] = useState(0);
  const [example, setExample] = useState<AssetManifestEntry | null>(null);
  const [money, setMoney] = useState<{ plan: string; left: string } | null | undefined>(undefined);
  /** Finished parts of a set that was cut short, so they are not paid for twice. */
  const finished = useRef(new Map<string, string[]>());
  const file = (id: string | undefined) => assets.find((a) => a.id === id)?.file;
  const ready = style.locked && Boolean(money !== null);
  useEffect(() => {
    let live = true;
    void balance().then((m) => live && setMoney(m));
    return () => { live = false; };
  }, []);

  const send = async (id: string | undefined) => {
    const f = file(id);
    if (!f) throw new Error('That picture is missing. Make it again.');
    const p = await readPixels(f);
    return toPng(p.pixels, p.w, p.h);
  };
  const readyPicture = (id: string | undefined) => {
    const f = file(id);
    if (!f) throw new Error('That picture is missing. Make it again.');
    return readySend(f);
  };
  const seconds = (what: string, say: (w: string) => void) => (n: number) => say(`${what} ${n} seconds`);

  /** Sends a set in parts and joins the answers in order. */
  const makeSet = async (key: string, requests: PictureRequest[], cols: number, size: number, say: (w: string) => void) => {
    const done: string[] = [];
    for (const [i, r] of requests.entries()) {
      // The whole request, so a changed body or different words never reuse old parts.
      const name = `${key}|${i}|${JSON.stringify(r.body)}`;
      const want = (r.body.edit_images as unknown[]).length;
      let part = finished.current.get(name);
      if (!part) {
        say(`Part ${i + 1} of ${requests.length}`);
        part = await makePictures(r.path, r.body, seconds(`Part ${i + 1} of ${requests.length},`, say));
        if (part.length < want) throw new Error(`PixelLab sent ${part.length} pictures instead of ${want}. Try again.`);
        part = part.slice(0, want);
        finished.current.set(name, part);
      }
      done.push(...part);
    }
    finished.current.clear();
    return [await joinUp(done, cols, size)];
  };

  // Guides show only poses. Never a horse: what they ride, if anything, comes from their own full body.
  const guideLook: Look = { palette: look.palette, mood: c.portraitMood, mounted: false };
  const mapGuide = () => blank(MAP_SIZE * 3, MAP_SIZE * 3, (g) => drawMapSheet(g, guideLook));
  const poseGuide = (motion: Extra | null) => blank(guideCols(motion) * BATTLE_SIZE, guideCols(motion) * BATTLE_SIZE, (g) => drawPoseGuide(g, motion));
  const asPicture = (guide: HTMLCanvasElement) => ({ base64: base64Of(guide), w: guide.width, h: guide.height });
  /** For drawing over by hand: the same poses, laid out and turned as the game needs them. */
  const poseSheet = (motion: Extra | null) => layOut(poseGuide(motion), guideCols(motion), poseWords(motion).length, motion ? 4 : BATTLE_COLS, hero);
  const finishPoses = async (b: string, motion: Extra | null) => base64Of(layOut(await opened(await tidied(b, BATTLE_SIZE)), guideCols(motion), poseWords(motion).length, motion ? 4 : BATTLE_COLS, hero));
  const makePoses = async (motion: Extra | null, say: (w: string) => void) => {
    const r = battleRequest(style, hero, { front: await readyPicture(own.frontAssetId), back: await readyPicture(own.backAssetId), guide: asPicture(poseGuide(motion)) }, poseWords(motion), motion ? '' : c.castWords, seed());
    const made = await makePictures(r.path, r.body, seconds('Making,', say));
    return Promise.all(made.map((b) => finishPoses(b, motion)));
  };
  const saveGuide = (sheet: HTMLCanvasElement, name: string) => {
    const a = document.createElement('a');
    a.href = sheet.toDataURL('image/png');
    a.download = `${name}.png`;
    a.click();
  };
  /** The finished pictures of the hero before promotion, already in the new colours. */
  const recoloured = async (id: string | undefined) => {
    const sheet = id && (await pixelsOf(assets, id, { ...look, fresh: [] }));
    if (!sheet) throw new Error(`Make ${c.name}'s own pictures first.`);
    return sheet;
  };

  const seed = () => Math.floor(Math.random() * 1e9);
  const makeFace = (count: number): MakeAction => ({
    label: count === 1 ? 'Generate portrait' : `Generate ${count} samples`,
    main: count === 1,
    off: !ready,
    run: async (say) => {
      if (!words.trim()) throw new Error('Describe them in the box first.');
      const out: string[] = [];
      if (promotion && c.portraitAssetId) {
        const face = await send(c.portraitAssetId);
        for (let n = 1; n <= count; n++) out.push(...await makePictures('/v2/edit-image-pixen', { ...changeRequest(face, `The same person, now: ${words}`).body, no_background: false, seed: seed() }, seconds(`${n} of ${count},`, say)));
        return out;
      }
      const sized = async (f: string) => { const p = await readPixels(f); return { base64: toPng(p.pixels, p.w, p.h), w: p.w, h: p.h }; };
      const masterFile = file(style.masterAssetId);
      const master = masterFile ? await sized(masterFile) : undefined;
      if (example) {
        const r = faceRequest(style, words, { master, palette: palettePng(style.palette), example: await sized(fresh(example)) }, seed());
        return makePictures(r.path, r.body, seconds('Making,', say));
      }
      for (let n = 1; n <= count; n++) {
        say(`${n} of ${count}`);
        const r = faceRequest(style, words, { master, palette: palettePng(style.palette) }, seed());
        out.push(...await makePictures(r.path, r.body, seconds(`${n} of ${count},`, say)));
      }
      return out;
    },
  });
  const one = (label: string, request: () => Promise<PictureRequest>, main = false, off = false): MakeAction => ({
    label, main, off: !ready || off, run: async (say) => { const r = await request(); return makePictures(r.path, r.body, seconds('Making,', say)); },
  });
  const changer = (id: string | undefined) => one('Change this one', async () => changeRequest(await send(id), change), false, !id || !change.trim());

  const setMap = (assetId: string) => onChange({ assetId });
  /** Finds the hands in a finished sheet. Whatever cannot be found keeps its old mark, or the one from the guide. */
  const findHands = async (assetId: string, motion: Extra | null, old?: readonly HandMark[]): Promise<{ marks: HandMark[]; count: number }> => {
    const start = guideMarks(hero, motion).map((m, i) => ({ ...m, angle: old?.[i]?.angle ?? m.angle }));
    const p = await readPixels(useWorkbenchStore.getState().approvedAssets.find((a) => a.id === assetId)!.file);
    const picture = blank(p.w, p.h, (g) => g.putImageData(new ImageData(new Uint8ClampedArray(p.pixels), p.w, p.h), 0, 0));
    const joints = await findJoints(cutUp(picture, motion ? 4 : BATTLE_COLS, start.length, BATTLE_SIZE));
    const fitted = fitHands(start, guideHands(hero, motion), joints, hero);
    return { marks: fitted.map((m, i) => (m === start[i] ? (old?.[i] ?? m) : m)), count: fitted.filter((m, i) => m !== start[i]).length };
  };
  /** Shows that hands are being found, and keeps everything else still until it is done. */
  const whileFitting = async (run: () => Promise<string[]>) => {
    setTrouble([]);
    setAuto('Hand positions');
    const notes = await run().catch(() => ['The hands could not be found. The old marks are still there.']);
    setTrouble(notes);
    setAuto(null);
    void balance().then(setMoney);
  };
  const NO_HANDS = 'The hands could not be found, so check how they hold things.';
  const setBattle = (assetId: string) => {
    const art = (marks: HandMark[]) => onChange({ battleArt: { ...own.battleArt, assetId, marks } });
    // One extra on the same body: the hands have not moved.
    if (extra && c.battleArt) return art(own.battleArt?.marks ?? c.battleArt.marks);
    art(guideMarks(hero));
    void whileFitting(async () => { const f = await findHands(assetId, null); art(f.marks); return f.count ? [] : [NO_HANDS]; });
  };
  const setAttack = (m: Extra, assetId: string) => {
    const base = own.battleArt;
    if (!base) return;
    const art = (marks: HandMark[]) => onChange({ battleArt: { ...base, attacks: { ...base.attacks, [m]: { assetId, marks } } } });
    art(guideMarks(hero, m));
    void whileFitting(async () => { const f = await findHands(assetId, m); art(f.marks); return f.count ? [] : [NO_HANDS]; });
  };
  const refit = () => whileFitting(async () => {
    const base = own.battleArt;
    if (!base) return [];
    const main = await findHands(base.assetId, null, base.marks);
    const attacks = { ...base.attacks };
    let count = main.count;
    for (const m of EXTRAS) {
      const a = attacks[m];
      if (!a) continue;
      const f = await findHands(a.assetId, m, a.marks);
      count += f.count;
      attacks[m] = { ...a, marks: f.marks };
    }
    onChange({ battleArt: { ...base, marks: main.marks, ...(base.attacks ? { attacks } : {}) } });
    return count ? [] : ['The hands could not be found. The old marks are still there.'];
  });
  const readColours = async (id: string) => {
    // The kept picture may not be in this render's list yet.
    const f = useWorkbenchStore.getState().approvedAssets.find((a) => a.id === id)?.file;
    return f ? mainColours((await readPixels(f)).pixels, c.spritePalette) : undefined;
  };

  // ---------- One click ----------
  const heldKind = weaponOf(s.items.find((i) => i.id === c.gear?.weaponId)).kind;
  /** Only the way of attacking that suits what they hold. A sword, axe or staff uses the main poses. */
  const ownAttack: Extra | null = ({ none: 'bare', spear: 'thrust', bow: 'shoot' } as const)[heldKind as 'none' | 'spear' | 'bow'] ?? null;
  const missing = !own.frontAssetId || !own.backAssetId || !own.assetId || !own.battleArt || Boolean(ownAttack && !own.battleArt.attacks?.[ownAttack]);
  const started = Boolean(own.frontAssetId || own.backAssetId || own.assetId || own.battleArt);

  const makeAll = async (again: boolean) => {
    const had: Parts = again ? { portraitAssetId: own.portraitAssetId } : own;
    const got: Parameters<typeof onChange>[0] = {};
    const save = (patch: typeof got) => { Object.assign(got, patch); onChange({ ...got }); };
    const notes: string[] = [];
    const doing = new Set<string>();
    const show = (what: string, on: boolean) => { if (on) doing.add(what); else doing.delete(what); setAuto([...doing].join(', ') || 'Finishing'); };
    /** Saves every choice, keeps the best, and hands it back ready to be the example for the next step. */
    const settle = async (slot: string, pictures: string[], best: number) => {
      const ids = pictures.map((_, n) => `${setKey(owner, slot)}${Date.now().toString(36)}${n}`);
      for (const [n, base64] of pictures.entries()) await storePicture({ category: 'characters', id: ids[n], base64, prompt: words, style, snap: true });
      const { approved } = await keepPicture('characters', ids[best]);
      if (approved) s.setApprovedAssets(approved);
      return ids[best];
    };
    const kept = (id: string) => readySend(useWorkbenchStore.getState().approvedAssets.find((a) => a.id === id)!.file);
    const body = async (slot: 'front' | 'back', request: PictureRequest) => {
      show(slot === 'front' ? 'Full body, front' : 'Full body, back', true);
      const made = await makePictures(request.path, request.body, () => undefined);
      const scores = await Promise.all(made.map(async (b) => { const p = await readPixels(`data:image/png;base64,${b}`); return evenness(p.pixels, p.w, p.h); }));
      const id = await settle(slot, made, scores.indexOf(Math.max(...scores)));
      show(slot === 'front' ? 'Full body, front' : 'Full body, back', false);
      return id;
    };
    /** Makes a sheet, checks it, and makes it once more if something is plainly wrong. */
    const sheet = async (name: string, slot: string, request: () => PictureRequest, cell: number, count: number, finish: (b: string) => Promise<string>, alsoRight: (px: Uint8ClampedArray) => boolean = () => true) => {
      show(name, true);
      try {
        let made = '';
        for (let tries = 1; tries <= 2; tries++) {
          const r = request();
          [made] = await makePictures(r.path, r.body, () => undefined);
          const p = await readPixels(`data:image/png;base64,${made}`);
          if (countFigures(p.pixels, p.w, p.h, cell) === count && alsoRight(tidySheet(p.pixels, p.w, p.h, cell, cell - 3))) break;
          if (tries === 2) notes.push(`${name}: have a look, something may be off.`);
        }
        return await settle(slot, [await finish(made)], 0);
      } finally {
        show(name, false);
      }
    };
    setTrouble([]);
    try {
      let { frontAssetId, backAssetId } = had;
      if (!frontAssetId) {
        frontAssetId = await body('front', frontRequest(style, await readyPicture(own.portraitAssetId), seed()));
        const spritePalette = promotion ? undefined : await readColours(frontAssetId);
        save({ frontAssetId, ...(spritePalette ? { spritePalette } : {}) });
      }
      const front = await kept(frontAssetId);
      if (!backAssetId) save({ backAssetId: (backAssetId = await body('back', backRequest(style, front, seed()))) });
      const back = await kept(backAssetId);
      const poses = (motion: Extra | null) => sheet(motion ? EXTRA_NAMES[motion] : 'Battle poses', motion ?? 'battle',
        () => battleRequest(style, hero, { front, back, guide: asPicture(poseGuide(motion)) }, poseWords(motion), motion ? '' : c.castWords, seed()),
        BATTLE_SIZE, poseWords(motion).length, async (b) => finishPoses(b, motion));
      let art = had.battleArt;
      let attack: { assetId: string; marks: HandMark[] } | undefined;
      const saveArt = () => {
        if (!art) return;
        if (attack && ownAttack) art = { ...art, attacks: { ...art.attacks, [ownAttack]: attack } };
        save({ battleArt: art });
      };
      /** Saved with the guide's marks first, so a finished picture is never lost while the hands are found. */
      const withHands = async (motion: Extra | null, put: (a: { assetId: string; marks: HandMark[] }) => void) => {
        const assetId = await poses(motion);
        put({ assetId, marks: guideMarks(hero, motion) });
        saveArt();
        show('Hand positions', true);
        const f = await findHands(assetId, motion).catch(() => null);
        show('Hand positions', false);
        if (!f?.count) { if (!notes.includes(NO_HANDS)) notes.push(NO_HANDS); return; }
        put({ assetId, marks: f.marks });
        saveArt();
      };
      const jobs: Array<Promise<unknown>> = [];
      if (!had.assetId) jobs.push(sheet('Map pictures', 'map', () => mapRequest(style, front, back, asPicture(mapGuide()), seed()), MAP_SIZE, 9, (b) => tidied(b, MAP_SIZE), (px) => sidesAgree(px, MAP_SIZE)).then((assetId) => save({ assetId })));
      if (!art) jobs.push(withHands(null, (a) => { art = { ...art, ...a }; }));
      if (ownAttack && !had.battleArt?.attacks?.[ownAttack]) jobs.push(withHands(ownAttack, (a) => { attack = a; }));
      const results = await Promise.allSettled(jobs);
      for (const r of results) if (r.status === 'rejected') notes.push(r.reason instanceof Error ? r.reason.message : 'One set could not be made.');
      // A finished hero locks itself, so nobody has to remember to.
      if (!notes.length) save({ picturesLocked: true });
    } catch (err) {
      notes.push(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setTrouble(notes);
      setAuto(null);
      setRound((n) => n + 1);
      void balance().then(setMoney);
    }
  };

  const sheetFits = (cols: number, rows: number, size: number) => (w: number, h: number) =>
    w === cols * size && h === rows * size ? null : `That sheet is ${w} by ${h}. It should be ${cols * size} by ${rows * size}: ${cols} across, ${rows} down, ${size} each.`;
  const bodyNeeds = own.frontAssetId && own.backAssetId ? null : 'Needs the full body first.';
  const mapFits = (w: number, h: number) => (walkSheet(w, h) || (w === h && w <= 128) ? null : 'Use a sheet of 192 by 192: front, side, back; each left foot, standing, right foot.');

  return (
    <fieldset className="stack" disabled={Boolean(auto)}>
      <div className="row">
        {started || own.portraitAssetId ? (
          <>
            <button className={`wb-btn ${locked ? '' : 'wb-btn-gold'}`} aria-pressed={locked} onClick={() => onChange({ picturesLocked: locked ? undefined : true })}>{locked ? 'Unlock pictures' : 'Lock pictures'}</button>
            {locked && <span className="wb-badge">Locked</span>}
            <Tip>While locked, nothing can replace these pictures. You can still fix how they hold things. A hero made in one click locks when it is finished.</Tip>
          </>
        ) : null}
        {money && <span className="wb-badge">PixelLab: {money.plan}, {money.left} left</span>}
        {money === null && <span className="warn-text">PixelLab is not connected, but you can still use your own pictures.</span>}
        {!style.locked && <span className="warn-text">Lock your game style first.</span>}
        <Tip>Generating or changing a picture uses PixelLab credits. Uploading is free, except that finding the hands in battle poses costs about 2 credits. Until something is made, the game uses a simple drawing, so nothing has to be finished to play.</Tip>
      </div>

      {extra ? locked ? null : (
        <TextField label="What is added" placeholder="Golden wings" {...wordsBox} />
      ) : (
        <>
          <PictureMaker
            title="1 Portrait"
            tip={promotion ? 'Starts from their first portrait, so it stays the same person.' : 'Choose who they are here. Everything below is made from this picture, never from words alone.'}
            locked={locked} owner={owner} slot="face" category="portraits" prompt={words}
            actions={example && !(promotion && c.portraitAssetId) ? [makeFace(1)] : [makeFace(1), makeFace(4)]} ownLabel="Upload my own portrait"
            onKeep={(portraitAssetId) => onChange({ portraitAssetId })}
            kept={own.portraitAssetId ? <div className="shown"><FacePicture look={look} assets={assets} alt={c.name} /></div> : null}
          >
            <TextField label="Who are they?" placeholder="A brave young armadillo knight" {...wordsBox} />
            {!(promotion && c.portraitAssetId) && <PoseExample value={example} onChange={setExample} />}
          </PictureMaker>

          {own.portraitAssetId && !locked && (
            <section className="maker" aria-label="Everything else">
              <Heading tip={`Makes the full body, map pictures and battle poses from the portrait, picks the straightest ones, and tries again if a sheet comes out wrong. Uses about 65 of your PixelLab pictures' worth, more if something has to be made again. It takes a few minutes. You can still change any step below.`}>Everything else, in one click</Heading>
              <div className="row">
                {missing && <button className="wb-btn wb-btn-gold" disabled={!ready} onClick={() => void makeAll(false)}>{started ? 'Generate what is missing' : 'Generate whole hero'}</button>}
                {started && <button className="wb-btn" disabled={!ready} onClick={() => void makeAll(true)}>Redo whole hero</button>}
                {auto && <small role="status">Making: {auto}…</small>}
              </div>
              {trouble.length > 0 && <div className="wb-subcard warn" role="alert">{trouble.map((t, i) => <div key={i}>{t}</div>)}</div>}
            </section>
          )}

          <PictureMaker
            key={`front${round}`}
            title="2 Full body, front"
            tip="Settles what the portrait cannot show. They always face straight ahead with empty hands, because the game adds the weapon."
            locked={locked} owner={owner} slot="front" prompt={words}
            needs={own.portraitAssetId ? null : 'Needs a portrait first.'}
            actions={[one('Generate front', async () => frontRequest(style, await readyPicture(own.portraitAssetId), seed()), true), changer(own.frontAssetId)]}
            onKeep={async (frontAssetId) => {
              const spritePalette = promotion ? undefined : await readColours(frontAssetId);
              onChange({ frontAssetId, ...(spritePalette ? { spritePalette } : {}) });
            }}
            kept={file(own.frontAssetId) ? <div className="shown"><img className="wb-pixel" src={file(own.frontAssetId)} alt="Front" /></div> : null}
          >
            {own.frontAssetId && <TextField label="Change one thing" value={change} placeholder="Rounder shell" onCommit={setChange} onDraft={setChange} />}
          </PictureMaker>

          <PictureMaker
            key={`back${round}`}
            title="3 Full body, back"
            tip={hero ? 'The side you see in battle.' : 'Needed for walking away on the map.'}
            locked={locked} owner={owner} slot="back" prompt={words}
            needs={own.frontAssetId ? null : 'Needs the front first.'}
            actions={[one('Generate back', async () => backRequest(style, await readyPicture(own.frontAssetId), seed()), true), changer(own.backAssetId)]}
            onKeep={(backAssetId) => onChange({ backAssetId })}
            kept={file(own.backAssetId) ? <div className="shown"><img className="wb-pixel" src={file(own.backAssetId)} alt="Back" /></div> : null}
          />
        </>
      )}

      <PictureMaker
        key={`map${round}`}
        title={`${extra ? 1 : 4} On the map`}
        tip="Nine pictures made together: front, side and back, each with left foot, standing, right foot. Facing left is the side flipped."
        locked={locked} owner={owner} slot="map" prompt={words}
        needs={extra ? (!words.trim() ? 'Say what is added first.' : null) : bodyNeeds}
        fits={mapFits}
        actions={[{
          label: 'Generate map pictures', main: true, off: !ready, run: async (say) => {
            if (extra) return makeSet('map', extraRequests(cutUp(await recoloured(c.assetId), 3, 9, MAP_SIZE), MAP_SIZE, words), 3, MAP_SIZE, say);
            const r = mapRequest(style, await readyPicture(own.frontAssetId), await readyPicture(own.backAssetId), asPicture(mapGuide()), seed());
            const made = await makePictures(r.path, r.body, seconds('Making,', say));
            return Promise.all(made.map((b) => tidied(b, MAP_SIZE)));
          },
        }]}
        onKeep={setMap}
        kept={(
          <div className="shown">
            {(['front', 'side', 'back'] as const).map((d) => <figure key={d}><MapPicture look={look} assets={assets} facing={d} size={96} />{{ front: 'Front', side: 'Side', back: 'Back' }[d]}</figure>)}
            <button className="wb-btn" onClick={() => saveGuide(mapGuide(), `${c.id}_map_guide`)}>Save a guide</button>
            <Tip>A sheet with everything in the right place, for drawing your own over the top.</Tip>
          </div>
        )}
      />

      <PictureMaker
        key={`battle${round}`}
        title={`${extra ? 2 : 5} Battle poses`}
        tip={`Fourteen pictures made together. ${hero ? 'Heroes stand on the right, seen from behind.' : 'Enemies stand on the left, seen from the front.'}`}
        locked={locked} owner={owner} slot="battle" prompt={words}
        needs={extra ? (!words.trim() ? 'Say what is added first.' : null) : bodyNeeds}
        fits={sheetFits(BATTLE_COLS, 2, BATTLE_SIZE)}
        actions={[{
          label: 'Generate battle poses', main: true, off: !ready, run: async (say) => {
            if (extra) return makeSet('battle', extraRequests(cutUp(await recoloured(c.battleArt?.assetId), BATTLE_COLS, BATTLE_FRAMES, BATTLE_SIZE), BATTLE_SIZE, words), BATTLE_COLS, BATTLE_SIZE, say);
            return makePoses(null, say);
          },
        }]}
        onKeep={setBattle}
        kept={<Poses c={c} look={look} art={own.battleArt} hero={hero} onFit={money && !extra ? () => void refit() : undefined} fitting={Boolean(auto)} trouble={locked ? trouble : []} onArt={(battleArt) => onChange({ battleArt })} onGuide={(m) => saveGuide(poseSheet(m), `${c.id}_${m ?? 'battle'}_guide`)} />}
      >
        {!promotion && <TextField label="How do they cast?" value={c.castWords ?? ''} placeholder="Raises an open hand, then pushes it forward" onCommit={(castWords) => s.updateCharacter(c.id, { castWords })} />}
      </PictureMaker>

      {own.battleArt && !extra && (
        <>
          <Heading tip="Without these, they swing whatever they hold. Only make the ones this character needs.">Other ways to attack</Heading>
          {EXTRAS.map((m) => (
            <PictureMaker
              key={`${m}${round}`} title={EXTRA_NAMES[m]} tip="Four pictures: pull back, go, strike, finish."
              locked={locked} owner={owner} slot={m} prompt={words} needs={bodyNeeds} fits={sheetFits(4, 1, BATTLE_SIZE)}
              actions={[{ label: 'Generate poses', off: !ready, run: (say) => makePoses(m, say) }]}
              onKeep={(id) => setAttack(m, id)}
              kept={own.battleArt?.attacks?.[m] ? <small>Done. Choose a matching weapon above to see it.</small> : null}
            />
          ))}
        </>
      )}
      {promotion && look.portraitAssetId === before.portraitAssetId && !extra && <small>Until it is made, they keep their old portrait in the new colors.</small>}
    </fieldset>
  );
}

/** Shows the poses with a weapon, and lets you move the hand marks. */
function Poses({ c, look, art, hero, onArt, onFit, fitting, trouble, onGuide }: {
  c: CharacterDef;
  look: Look;
  art: BattleArt | undefined;
  hero: boolean;
  onArt: (a: BattleArt) => void;
  onFit?: () => void;
  fitting: boolean;
  trouble: readonly string[];
  onGuide: (m: Extra | null) => void;
}) {
  const { items, approvedAssets: assets } = useWorkbenchStore();
  const weapons = items.filter((i) => i.kind === 'weapon');
  const [weaponId, setWeaponId] = useState(c.gear?.weaponId ?? weapons[0]?.id ?? '');
  const [shieldId, setShieldId] = useState(c.gear?.shieldId ?? '');
  const [moving, setMoving] = useState<'weapon' | 'shield'>('weapon');
  const [pose, setPose] = useState<Pose>('ready');
  const [step, setStep] = useState<number | null>(null);
  const [draft, setDraft] = useState<HandMark | null>(null);
  const weapon = weaponOf(items.find((i) => i.id === weaponId), items.find((i) => i.id === shieldId));
  const part = weapon.shield ? moving : 'weapon';
  const motion = weapon.kind === 'none' ? 'bare' : weapon.kind === 'spear' ? 'thrust' : weapon.kind === 'bow' ? 'shoot' : null;
  const ownAttack = pose === 'attack' && motion ? art?.attacks?.[motion] : undefined;
  const sheet = ownAttack ?? art;
  const at = step === null ? null : ownAttack ? step : POSES[pose].from + step;
  const mark = at === null ? undefined : (draft ?? sheet?.marks[at]);
  const marks = useMemo(() => (draft && sheet && at !== null ? sheet.marks.map((m, i) => (i === at ? draft : m)) : undefined), [draft, sheet, at]);
  const save = (next: HandMark) => {
    setDraft(null);
    if (!art || !sheet || at === null) return;
    const list = sheet.marks.map((m, i) => (i === at ? next : m));
    onArt(ownAttack && motion ? { ...art, attacks: { ...art.attacks, [motion]: { ...ownAttack, marks: list } } } : { ...art, marks: list });
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (!mark || !(e.buttons & 1)) return;
    const box = e.currentTarget.getBoundingClientRect();
    // The picture sits in the middle of a slightly bigger frame.
    const spot = (v: number) => Math.max(0, Math.min(1, Math.round(((v * (BATTLE_SIZE + 64) - 32) / BATTLE_SIZE) * 128) / 128));
    const to = { x: spot((e.clientX - box.left) / box.width), y: spot((e.clientY - box.top) / box.height) };
    setDraft(part === 'shield' ? { ...mark, shield: to } : { ...mark, ...to });
  };
  return (
    <div className="pose-side">
      <div className="pose-stage" style={mark ? { cursor: 'move' } : undefined} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e); }} onPointerMove={drag} onPointerUp={() => draft && save(draft)}>
        <BattlePicture look={look} assets={assets} weapon={weapon} hero={hero} pose={pose} frame={step ?? undefined} size={288} marks={marks} showMark={mark ? part : undefined} />
      </div>
      <div className="stack">
        <Pick label="Holding" value={weaponId} groups={[{ options: [{ value: '', label: 'Nothing' }, ...toOptions(weapons)] }]} onChange={(v) => { setWeaponId(v); setStep(null); }} />
        <Pick label="Shield" value={shieldId} groups={[{ options: [{ value: '', label: 'Nothing' }, ...toOptions(items.filter((i) => i.kind === 'shield'))] }]} onChange={setShieldId} />
        <div className="row">{(Object.keys(POSES) as Pose[]).map((p) => <button key={p} className={`wb-btn ${p === pose ? 'wb-btn-gold' : ''}`} aria-pressed={p === pose} onClick={() => { setPose(p); setStep(null); setDraft(null); }}>{POSES[p].label}</button>)}</div>
        {art ? (
          <div className="row">
            <span>Fix a hand</span>
            {Array.from({ length: POSES[pose].count }, (_, i) => <button key={i} className={`wb-btn ${step === i ? 'wb-btn-gold' : ''}`} aria-pressed={step === i} onClick={() => { setDraft(null); setStep(step === i ? null : i); }}>{i + 1}</button>)}
            <Tip>Pick a picture, then drag the pink dot. The weapon or shield follows it, and the fingers close over the handle.</Tip>
          </div>
        ) : null}
        {mark && weapon.shield && (
          <div className="row">
            <span>Move the</span>
            {(['weapon', 'shield'] as const).map((m) => <button key={m} className={`wb-btn ${part === m ? 'wb-btn-gold' : ''}`} aria-pressed={part === m} onClick={() => setMoving(m)}>{m}</button>)}
          </div>
        )}
        {mark && part === 'weapon' && (
          <>
            <label className="wb-label">
              Which way it points
              <input type="range" min={-180} max={180} step={5} value={((mark.angle + 540) % 360) - 180} onChange={(e) => setDraft({ ...mark, angle: Number(e.target.value) })} onPointerUp={() => draft && save(draft)} onKeyUp={() => draft && save(draft)} onBlur={() => draft && save(draft)} />
            </label>
            <label className="check"><input type="checkbox" checked={Boolean(mark.behind)} onChange={(e) => save({ ...mark, behind: e.target.checked || undefined })} /> Behind their body</label>
          </>
        )}
        {art && onFit && <div className="row"><button className="wb-btn" onClick={onFit}>{fitting ? 'Finding the hands…' : 'Find the hands'}</button><Tip>Puts weapons and shields where the hands really are, in every pose. Happens by itself when poses are generated. About 2 credits. It replaces hands you moved yourself.</Tip></div>}
        {trouble.map((t) => <div key={t} className="wb-subcard warn" role="alert">{t}</div>)}
        <div className="row"><button className="wb-btn" onClick={() => onGuide(pose === 'attack' ? motion : null)}>Save a guide</button><Tip>A sheet with every pose in place, for drawing your own over the top.</Tip></div>
      </div>
    </div>
  );
}
