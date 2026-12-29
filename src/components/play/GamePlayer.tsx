import { useEffect, useMemo, useReducer, useRef, useState, type RefObject } from 'react';
import type Phaser from 'phaser';
import { audioManager, selectBattleTrack } from '../../engine/audio';
import { buyTownItem, sellInventoryItem, upgradeItemAtHq, type EconomyResult } from '../../engine/economy';
import { createGameEventBus, type GameEventBus } from '../../engine/events';
import type { Emote, Felt } from '../../engine/emotes';
import { GameSession } from '../../engine/gameSession';
import { lookOf, type Look } from '../../engine/looks';
import {
  canRecruitMember,
  dismissMember,
  getMemberPromotion,
  getMemberTitle,
  getMemberProgress,
  getPromotionOptions,
  increaseBond,
  isFallen,
  MAX_FORCE_SIZE,
  promoteMember,
  recruitMember,
} from '../../engine/roster';
import { loadGame, saveGame, type GameSave } from '../../engine/saves';
import { createWorldMapState, isPortalUnlocked } from '../../engine/worldMap';
import type { GameData } from '../../data';
import type { AssetManifestEntry, AudioTrack, BattleMusicMode } from '../../schemas/gameSchemas';
import { startGame } from '../../game/artStyleConfig';
import { BattleCutsceneScene } from '../../game/BattleCutsceneScene';
import { BattleScene } from '../../game/BattleScene';
import { HqHallScene } from '../../game/HqHallScene';
import { movingTilesOn, setMovingTiles } from '../../game/tileArt';
import { TownScene } from '../../game/TownScene';
import { WorldMapScene } from '../../game/WorldMapScene';
import { HqRosterView } from '../HqRosterView';
import { ShopForgeView } from '../ShopForgeView';
import { BattlePanel } from './BattlePanel';
import { DemoHelp } from './DemoHelp';
import { GameTitle } from './GameTitle';
import { GearView } from './GearView';
import { MeetTheCast } from './MeetTheCast';
import { SceneOverlay, StoryStage } from './SceneOverlay';
import { BattleMenu } from './BattleMenu';
import { TurnCard } from './TurnCard';

interface GamePlayerProps {
  data: GameData;
  approvedAssets: readonly AssetManifestEntry[];
  audioTracks: readonly AudioTrack[];
  musicMode?: BattleMusicMode;
  /** 'title', 'story' (from the beginning) or a map to start on. */
  startAt?: string;
  /** Playing from the Workbench: adds shortcuts and shows draft acts. */
  testing?: boolean;
  /** Only the game picture, with one line of help under it. */
  demo?: boolean;
}

type Feedback = { ok: boolean; text: string } | null;

/** The game itself. The Workbench and the published build both show this. */
export function GamePlayer({ data, approvedAssets, audioTracks, musicMode = 'boss_override', startAt = 'title', testing = false, demo = false }: GamePlayerProps) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const listener = useRef<() => void>(() => undefined);
  const [session] = useState(() => {
    const s = new GameSession(data, { testing, onChange: () => listener.current() });
    if (startAt === 'story') s.startStory();
    else if (startAt !== 'title') s.startAt(startAt);
    return s;
  });
  const [bus] = useState(createGameEventBus);
  const stage: Stage = useRef(null);
  const [panel, setPanel] = useState<'gear' | 'roster' | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [meeting, setMeeting] = useState(false);
  const [save, setSave] = useState<GameSave | null>(null);
  const [muted, setMuted] = useState(false);
  const [moving, setMoving] = useState(movingTilesOn);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    listener.current = redraw;
    redraw();
    const onSelect = ({ characterId }: { characterId: string | null }) => setSelectedId(characterId);
    const onEnded = () => window.setTimeout(() => session.battleOver(), 900);
    bus.on('unit:selected', onSelect);
    bus.on('state:changed', redraw);
    bus.on('battle:ended', onEnded);
    loadGame().then(setSave).catch(() => undefined);
    return () => {
      listener.current = () => undefined;
      bus.off('unit:selected', onSelect);
      bus.off('state:changed', redraw);
      bus.off('battle:ended', onEnded);
    };
  }, [bus, session]);

  useEffect(() => {
    setPanel(null);
    setFeedback(null);
    setSelectedId(null);
  }, [session.visit, session.view]);

  /** In the demo the storyteller always has their own picture behind them, even after a lost battle. */
  const telling = demo && session.overlay?.kind === 'say' && session.overlay.who === 'storyteller';

  // ---------- Music ----------
  const { view, mapId, musicId, battle, battlesFought } = session;
  const track = useMemo(() => {
    const byId = (id?: string | null) => (id ? audioTracks.find((t) => t.id === id) : undefined);
    const byRole = (role: AudioTrack['role']) => audioTracks.find((t) => t.role === role) ?? null;
    const chosen = byId(musicId);
    if (chosen) return chosen;
    // The opening music carries on from the title into the storyteller's scenes.
    if (view === 'stage' || telling) return byRole('title') ?? byRole('cutscene');
    if (view === 'battle' && battle) {
      return selectBattleTrack(audioTracks, {
        mapBgmTrackId: battle.map.bgmTrackId,
        hasBoss: battle.units.some((u) => u.isBoss),
        battleIndex: battlesFought,
        mode: musicMode,
      });
    }
    if (view === 'world') return byId(data.worldMap.bgmTrackId) ?? byRole('world_map');
    if (view === 'title') return byRole('title');
    const map = data.townMaps.find((t) => t.id === mapId);
    return byId(map?.bgmTrackId) ?? byRole(map?.kind === 'hq' ? 'hq' : 'town');
  }, [audioTracks, view, mapId, musicId, battle, battlesFought, musicMode, data, telling]);
  useEffect(() => audioManager.playTrack(track), [track]);
  useEffect(() => audioManager.useSounds(data.settings.sounds), [data.settings.sounds]);
  useEffect(() => () => audioManager.stopBgm(), []);

  // ---------- Saving ----------
  const doSave = async () => {
    try {
      const next = session.toSave();
      await saveGame(next);
      setSave(next);
      audioManager.playSfx('coin');
      return true;
    } catch {
      return false;
    }
  };

  const shop = (res: EconomyResult, sound: 'coin' | 'forge_clang') => {
    session.update({ economy: res.state });
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) audioManager.playSfx(sound);
  };

  const place = [...data.townMaps, ...data.battleMaps, data.worldMap].find((m) => m.id === mapId)?.name;
  const inWorld = view !== 'title' && view !== 'stage';
  const stagePicture = approvedAssets.find((a) => a.id === data.campaign.storyteller.assetId)?.file;
  const frameKey = `${view}_${session.visit}`;
  const toggleSound = () => { audioManager.setMuted(!muted); setMuted(!muted); };

  return (
    <div className="play">
      {!demo && <div className="play-bar">
        <strong>{view === 'title' || view === 'stage' ? data.campaign.title : view === 'shop' ? 'Shop' : place}</strong>
        {inWorld && <span className="wb-badge" style={{ color: 'var(--gold)' }}>{session.economy.gold} gold</span>}
        {session.note && <span role="status" style={{ color: 'var(--gold)', fontSize: 13 }}>{session.note}</span>}
        <span style={{ flex: 1 }} />
        {inWorld && view !== 'battle' && !session.playing && (
          <button className={`wb-btn ${panel === 'gear' ? 'wb-btn-gold' : ''}`} onClick={() => setPanel(panel === 'gear' ? null : 'gear')}>Gear</button>
        )}
        <button className="wb-btn" aria-pressed={moving} onClick={() => { setMovingTiles(!moving); setMoving(!moving); }}>Moving tiles: {moving ? 'on' : 'off'}</button>
        <button className="wb-btn" aria-pressed={!muted} onClick={toggleSound}>Sound: {muted ? 'off' : 'on'}</button>
        {view !== 'title' && <button className="wb-btn" onClick={() => session.toTitle()}>Title</button>}
      </div>}

      {testing && view !== 'title' && (
        <div className="play-bar">
          <label className="wb-label" style={{ flexDirection: 'row', alignItems: 'center' }}>
            Jump to
            <select className="wb-select" value={mapId} onChange={(e) => session.visitMap(e.target.value)}>
              {!place && <option value={mapId}>Choose a map</option>}
              {[...data.townMaps, data.worldMap, ...data.battleMaps].map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
          <button className="wb-btn" onClick={() => session.openShop()}>Shop</button>
          {(view === 'town' || view === 'hq') && !session.playing && <TryMoments session={session} mapId={mapId} />}
          {view === 'battle' && battle?.outcome === 'ongoing' && !session.playing && (
            <>
              <button className="wb-btn" onClick={() => { battle.outcome = 'victory'; session.battleOver(); }}>Win this battle</button>
              <button className="wb-btn" onClick={() => { battle.outcome = 'defeat'; session.battleOver(); }}>Lose it</button>
            </>
          )}
        </div>
      )}

      {panel === 'gear' && (
        <GearView roster={session.roster} economy={session.economy} items={data.items} onChange={(economy) => session.update({ economy })} />
      )}

      {view === 'title' && (
        <div className="play-frame">
          <StoryStage picture={stagePicture} />
          {meeting ? <MeetTheCast characters={data.characters} assets={approvedAssets} onBack={() => setMeeting(false)} /> : <div className="title-menu">
            <GameTitle text={data.campaign.title} />
            <button className="wb-retro-box" onClick={() => { audioManager.playSfx('ui_confirm'); session.startStory(); }}>{demo ? 'Demo battle' : 'New story'}</button>
            {save && !demo && <button className="wb-retro-box" onClick={() => { audioManager.playSfx('ui_confirm'); session.load(save); }}>Continue</button>}
            <button className="wb-retro-box" onClick={() => { audioManager.playSfx('ui_confirm'); setMeeting(true); }}>Meet the heroes</button>
          </div>}
        </div>
      )}

      <div className={view === 'battle' && !demo ? 'play-battle' : undefined} hidden={view === 'title'}>
        {view === 'shop' ? (
          <div className="play-stack">
            <div><button className="wb-btn" onClick={() => session.closeShop()}>‹ Leave the shop</button></div>
            <ShopForgeView
              economy={session.economy}
              items={data.items.filter((i) => i.kind !== 'story')}
              stock={session.stock}
              shopName={session.keeper ? `${session.keeper.name}'s shop` : 'For sale'}
              feedback={feedback}
              onBuy={(item) => shop(buyTownItem(session.economy, item), 'coin')}
              onSell={(id) => shop(sellInventoryItem(session.economy, id, data.items), 'coin')}
              onUpgrade={(id) => shop(upgradeItemAtHq(session.economy, id, data.items), 'forge_clang')}
            />
            {session.playing && <div className="play-frame"><SceneOverlay session={session} assets={approvedAssets} onSave={doSave} /></div>}
          </div>
        ) : view !== 'title' && !(view === 'hq' && panel === 'roster') ? (
          <div className="play-frame">
            {view === 'stage' && <StoryStage picture={stagePicture} />}
            {view === 'town' && <TownFrame stage={stage} key={frameKey} session={session} assets={approvedAssets} />}
            {view === 'battle' && <BattleFrame stage={stage} key={frameKey} session={session} assets={approvedAssets} tracks={audioTracks} bus={bus} />}
            {view === 'world' && <WorldFrame key={frameKey} session={session} assets={approvedAssets} />}
            {view === 'hq' && <HqFrame stage={stage} key={frameKey} session={session} assets={approvedAssets} onSelect={setSelectedId} />}
            {telling && <StoryStage picture={stagePicture} />}
            <SceneOverlay session={session} assets={approvedAssets} onSave={doSave} onFeel={['town', 'battle', 'hq'].includes(view) && !telling ? (who, emote) => stage.current?.feel(who, emote) ?? 'wait' : undefined} />
          </div>
        ) : null}
        {view === 'battle' && battle && !demo && (
          <BattlePanel engine={battle} bus={bus} selectedId={selectedId} onSelect={setSelectedId} />
        )}
      </div>

      {demo && <DemoHelp bus={bus} inBattle={view === 'battle'} talking={Boolean(session.playing)} muted={muted} onSound={toggleSound} />}

      {view === 'hq' && (
        <HqPanel session={session} assets={approvedAssets} selectedId={selectedId} open={panel === 'roster'} onOpen={(open) => setPanel(open ? 'roster' : null)} feedback={feedback} setFeedback={setFeedback} />
      )}
      {view === 'world' && (
        <div className="play-bar">
          {data.worldMap.portals.filter((p) => p.fastTravelEnabled).map((p) => {
            const open = isPortalUnlocked(p, session.story.flags);
            return (
              <button key={p.id} className="wb-btn" disabled={!open} onClick={() => { audioManager.playSfx('portal'); session.enterFromWorld(p.targetMapId); }}>
                {open ? p.label : '???'}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Testing: switches the story moments this map waits for. */
function TryMoments({ session, mapId }: { session: GameSession; mapId: string }) {
  const things = session.data.townMaps.find((m) => m.id === mapId)?.things ?? [];
  const used = new Set(things.flatMap((t) => [t.showsWhen, t.goesWhen]));
  return session.data.storyFlags.filter((f) => used.has(f.id)).map((f) => {
    const on = session.story.flags.includes(f.id);
    return <button key={f.id} className={`wb-btn ${on ? 'wb-btn-gold' : ''}`} aria-pressed={on} onClick={(e) => { e.currentTarget.blur(); session.tryMoment(f.id, !on); }}>{f.label}</button>;
  });
}

/** Starts Phaser when shown and stops it when hidden. */
function usePhaser(make: () => Phaser.Scene[]) {
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const game = startGame(box.current, make());
    return () => game.destroy(true);
    // The parent gives each visit its own key, so this runs once per visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return box;
}

/** How a hero looks now, promotion included. */
function lookFor(session: GameSession, heroId: string): Look {
  const def = session.data.characters.find((c) => c.id === heroId) ?? session.data.characters[0];
  return lookOf(def, getMemberPromotion(session.roster, heroId));
}
const leaderId = (session: GameSession) => session.data.characters.find((c) => c.isLeader && c.faction === 'player')?.id ?? '';

/** Whoever is drawing the map right now, so a scene can make people on it show what they feel. */
type Stage = RefObject<{ feel: (who: string, emote: Emote) => Felt } | null>;

function TownFrame({ session, assets, stage }: { session: GameSession; assets: readonly AssetManifestEntry[]; stage: Stage }) {
  const scene = useRef<TownScene | null>(null);
  const fromScene = useRef(session.town);
  const box = usePhaser(() => {
    scene.current = new TownScene({
      initialState: session.town!,
      tiles: session.data.tiles,
      approvedAssets: assets,
      hero: lookFor(session, leaderId(session)),
      heroId: leaderId(session),
      walkSpeed: session.data.settings.walkSpeed,
      onStateChange: (next) => {
        fromScene.current = next;
        session.town = next;
      },
      onArrive: (sq, portal) => session.walkedTo(sq, portal),
      onLockedPortal: () => session.bumpedLockedPortal(),
      onSwitchPressed: (id) => session.pressedSwitch(id),
      onInteract: (thing, sq) => session.interact(thing, sq),
    });
    scene.current.setFrozen(session.playing);
    stage.current = scene.current;
    return [scene.current];
  });
  const { town, playing } = session;
  useEffect(() => {
    if (town && town !== fromScene.current) {
      fromScene.current = town;
      scene.current?.applyState(town);
    }
  }, [town]);
  useEffect(() => scene.current?.setFrozen(playing), [playing]);
  return <div ref={box} className="play-canvas" />;
}

function BattleFrame({ session, assets, tracks, bus, stage }: {
  stage: Stage;
  session: GameSession;
  assets: readonly AssetManifestEntry[];
  tracks: readonly AudioTrack[];
  bus: GameEventBus;
}) {
  const box = usePhaser(() => {
    const field = new BattleScene({
      engine: session.battle!,
      bus,
      approvedAssets: assets,
      settings: session.data.settings,
      cutsceneTrack: tracks.find((t) => t.role === 'cutscene') ?? null,
      cutsceneConfig: session.data.cutsceneConfig,
      onBeat: (beat, resume) => session.battleBeat(beat, resume),
    });
    stage.current = field;
    return [field, new BattleCutsceneScene()];
  });
  return (
    <>
      <div ref={box} className="play-canvas" />
      <TurnCard engine={session.battle!} bus={bus} assets={assets} />
      <BattleMenu bus={bus} />
    </>
  );
}

function WorldFrame({ session, assets }: { session: GameSession; assets: readonly AssetManifestEntry[] }) {
  const box = usePhaser(() => [
    new WorldMapScene({
      initialState: createWorldMapState(session.data.worldMap, session.story.flags, session.worldStart.col, session.worldStart.row),
      hero: lookFor(session, leaderId(session)),
      approvedAssets: assets,
      walkSpeed: session.data.settings.walkSpeed,
      onStateChange: () => undefined,
      onEnterMap: (id) => session.enterFromWorld(id),
      onStatusMessage: (text) => session.say(text),
    }),
  ]);
  return <div ref={box} className="play-canvas" />;
}

function HqFrame({ session, assets, onSelect, stage }: { stage: Stage; session: GameSession; assets: readonly AssetManifestEntry[]; onSelect: (id: string) => void }) {
  const scene = useRef<HqHallScene | null>(null);
  const box = usePhaser(() => {
    scene.current = new HqHallScene({
      initialRoster: session.roster,
      comboTitles: session.data.comboTitles,
      onSelectCharacter: onSelect,
      hall: session.hall!,
      tiles: session.data.tiles,
      approvedAssets: assets,
      lookFor: (id) => lookFor(session, id),
      walkSpeed: session.data.settings.walkSpeed,
      onExit: (portal) => session.walkedTo(portal, portal),
      onTalk: (thing) => session.interact(thing, thing),
    });
    scene.current.setFrozen(session.playing);
    stage.current = scene.current;
    return [scene.current];
  });
  const { roster, playing, hall } = session;
  useEffect(() => scene.current?.setFrozen(playing), [playing]);
  useEffect(() => { if (hall) scene.current?.applyHall(hall); }, [hall]);
  const shown = useRef(roster);
  useEffect(() => {
    if (roster === shown.current) return;
    const joined = roster.activeIds.find((id) => !shown.current.activeIds.includes(id));
    shown.current = roster;
    scene.current?.updateRoster(roster, joined);
  }, [roster]);
  return <div ref={box} className="play-canvas" />;
}

function HqPanel({ session, assets, selectedId, open, onOpen, feedback, setFeedback }: {
  session: GameSession;
  assets: readonly AssetManifestEntry[];
  selectedId: string | null;
  open: boolean;
  onOpen: (open: boolean) => void;
  feedback: Feedback;
  setFeedback: (f: Feedback) => void;
}) {
  const { roster, data } = session;
  const [celebrating, setCelebrating] = useState<string | null>(null);
  const apply = (res: { state: typeof roster; ok: boolean; message: string }) => {
    session.update({ roster: res.state });
    setFeedback({ ok: res.ok, text: res.message });
    return res.ok;
  };
  const recruit = (id: string) => {
    if (!apply(recruitMember(roster, id))) return;
    session.welcome(id);
    session.update({});
    setCelebrating(session.nameOf(id));
    window.setTimeout(() => setCelebrating(null), 2800);
    if (open) audioManager.playSfx('recruit_fanfare');
  };
  const dismiss = (id: string) => apply(dismissMember(roster, id));
  const chat = (id: string) => {
    session.update({ roster: increaseBond(roster, id, 1) });
    audioManager.playSfx('ui_confirm');
    setFeedback({ ok: true, text: `You talked with ${session.nameOf(id)}.` });
  };
  const promote = (id: string, disciplineId: string) => {
    if (apply(promoteMember(roster, id, disciplineId, data.disciplines, data.comboTitles, data.settings.promoteLevel))) audioManager.playSfx('promote_fanfare');
  };

  const hero = roster.candidates.find((c) => c.id === selectedId);
  const inForce = hero ? roster.activeIds.includes(hero.id) : false;
  const fallen = hero ? isFallen(roster, hero.id) : false;
  const canPromoteNow =
    hero && getMemberProgress(roster, hero.id).level >= data.settings.promoteLevel && getPromotionOptions(roster, hero.id, data.disciplines, data.comboTitles).length > 0;
  return (
    <div className="play-stack">
      <div className="play-bar">
        <button className="wb-btn" onClick={() => session.visitMap('@last')}>‹ Leave</button>
        <button className={`wb-btn ${open ? '' : 'wb-btn-gold'}`} onClick={() => onOpen(false)}>Walk around</button>
        <button className={`wb-btn ${open ? 'wb-btn-gold' : ''}`} onClick={() => onOpen(true)}>The Force ({roster.activeIds.length}/{MAX_FORCE_SIZE})</button>
      </div>
      {open ? (
        <HqRosterView
          roster={roster}
          disciplines={data.disciplines}
          comboTitles={data.comboTitles}
          skills={data.skills}
          promoteLevel={data.settings.promoteLevel}
          characters={data.characters}
          assets={assets}
          feedback={feedback}
          celebrationName={celebrating}
          onRecruit={recruit}
          onDismiss={dismiss}
          onBoostBond={chat}
          onPromote={promote}
          onBackToTown={() => session.visitMap('@last')}
        />
      ) : (
        hero && (
          <div className="wb-subcard play-bar">
            <strong>{hero.name}</strong>
            <span style={{ fontSize: 13 }}>
              Level {getMemberProgress(roster, hero.id).level} {getMemberTitle(roster, hero.id, data.comboTitles)}
              {fallen && ' · Fallen. A priest can bring them back.'}
              {!fallen && !inForce && hero.minBond > 0 && ` · Friendship ${roster.bonds[hero.id] ?? 0}/${hero.minBond}`}
            </span>
            <span style={{ flex: 1 }} />
            {!inForce ? !fallen && (
              <>
                <button className="wb-btn" onClick={() => chat(hero.id)}>Talk</button>
                <button className={`wb-btn ${canRecruitMember(roster, hero.id).ok ? 'wb-btn-success' : ''}`} onClick={() => recruit(hero.id)}>Ask to join</button>
              </>
            ) : (
              <>
                {canPromoteNow && !fallen && <button className="wb-btn wb-btn-gold" onClick={() => onOpen(true)}>Ready to be promoted</button>}
                {!hero.isLeader && <button className="wb-btn wb-btn-danger" onClick={() => dismiss(hero.id)}>Stay behind</button>}
              </>
            )}
          </div>
        )
      )}
      {!open && feedback && <span role="status" style={{ fontSize: 13, color: feedback.ok ? 'var(--success)' : '#ffb0b8' }}>{feedback.text}</span>}
    </div>
  );
}
