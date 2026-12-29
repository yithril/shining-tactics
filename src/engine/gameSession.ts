import type { Emote } from './emotes';
import { withPlainNames } from './disciplines';
import { EVERYONE } from '../schemas/gameSchemas';
import type { AskStep, BattleMap, ItemDef, SceneStep, StoryLink, TownMapDef } from '../schemas/gameSchemas';
import type { GameData } from '../data';
import { sendsAway } from './storyCheck';
import { audioManager } from './audio';
import { BattleEngine } from './battleEngine';
import { addItem, hasTheOnlyOne, packOf, createInitialEconomyState, giveStartingGear, type EconomyState } from './economy';
import { battleProblems, buildForce, toCandidates } from './force';
import { filterCampaignForRelease } from './publish';
import { addGains } from './growth';
import { createInitialRoster, getMemberProgress, joinByScene, markFallen, raiseCost, raiseMember, type RosterState } from './roster';
import type { GameSave } from './saves';
import type { StoryStop } from './storyCheck';
import {
  addFlag,
  changeThing,
  createStoryState,
  findLink,
  findThingMap,
  isOpen,
  markFired,
  wrapDialogue,
  type StoryEvent,
  type StoryState,
} from './storyEngine';
import {
  applyStoryToTown,
  createTownState,
  dressed,
  findAsideSquare,
  type LivePortal,
  type LiveThing,
  type Square,
  type TownState,
} from './townEngine';

export type GameView = 'title' | 'town' | 'hq' | 'world' | 'shop' | 'battle' | 'stage';

export type Overlay =
  | { kind: 'say'; who: string; name: string; text: string }
  | { kind: 'ask'; who: string; name: string; text: string; answers: string[] }
  | { kind: 'emote'; who: string; emote: Emote }
  /** Something to watch on the map before the scene goes on. */
  | { kind: 'watch'; ms: number }
  | { kind: 'title'; text: string }
  | { kind: 'save' };

/** How long it takes to see souls leave or come back. */
export const SOUL_MS = 3000;

/** Steps that give something: only the first time a scene plays. */
const ONCE = new Set<SceneStep['do']>(['item', 'gold', 'join', 'foe']);

/** A step waiting its turn. The key remembers which answers were given before, so presents come only once. */
interface Queued { step: SceneStep; key: string }

export interface GameSessionOptions {
  /** Playing from the Workbench: draft acts are included. */
  testing?: boolean;
  onChange?: () => void;
}

/**
 * The whole game except the drawing: where the player is, what has happened, and which scene is playing.
 * The Workbench and the published game both run this.
 */
export class GameSession {
  readonly data: GameData;
  readonly testing: boolean;
  readonly stops: StoryStop[];

  view: GameView = 'title';
  mapId = '';
  /** Goes up every time the player arrives somewhere, so the screen is rebuilt. */
  visit = 0;
  overlay: Overlay | null = null;
  note: string | null = null;
  musicId: string | null = null;
  town: TownState | null = null;
  /** The HQ hall, while the player is in it. */
  hall: TownState | null = null;
  battle: BattleEngine | null = null;
  battlesFought = 0;
  worldStart: Square = { col: 3, row: 5 };

  story: StoryState = createStoryState();
  roster: RosterState;
  economy: EconomyState;

  private cameFrom: ({ mapId: string } & Square) | null = null;
  private readonly onChange: () => void;
  private queue: Queued[] = [];
  /** The question on screen, waiting for an answer. */
  private asked: { step: AskStep; key: string } | null = null;
  /** The priest being spoken to, and what each answer on screen does. */
  private praying: { priest: { id: string; name: string }; choices: Array<() => void> } | null = null;
  /** Steps that have run while trying one talk in the Workbench. */
  tried: SceneStep[] | null = null;
  private done: (() => void) | null = null;
  /** The scene sent the player somewhere, so nothing else should. */
  private moved = false;
  private arrived = false;
  private paidFor: BattleEngine | null = null;
  /** A battle turn held back until the current scene ends. */
  private waiting: (() => void) | null = null;

  constructor(data: GameData, opts: GameSessionOptions = {}) {
    this.data = { ...data, comboTitles: withPlainNames(data.comboTitles, data.disciplines), townMaps: data.townMaps.map((m) => ({ ...m, things: m.things.map((t) => dressed(t, data.characters)) })) };
    this.testing = opts.testing ?? false;
    this.onChange = opts.onChange ?? (() => undefined);
    const campaign = this.testing ? data.campaign : filterCampaignForRelease(data.campaign, data.campaign.releaseScope);
    this.stops = campaign.acts.flatMap((a) => a.nodes).filter((n) => n.kind !== 'title');
    this.roster = createInitialRoster(toCandidates(data.characters));
    this.economy = this.startingEconomy();
  }

  private startingEconomy(): EconomyState {
    const heroes = this.data.characters.filter((c) => this.roster.activeIds.includes(c.id));
    return createInitialEconomyState(this.data.items, heroes);
  }

  // ---------- Starting, saving and loading ----------

  startStory() {
    this.reset();
    this.goToStop(0);
  }

  /** Workbench: begin on one map, with the starting Force. */
  startAt(mapId: string) {
    this.reset();
    const at = this.stops.findIndex((s) => s.refId === mapId);
    this.story = { ...this.story, stopId: this.stops[at]?.id ?? null };
    this.goTo(mapId);
    this.settle();
  }

  private reset() {
    this.stopScene();
    this.story = createStoryState();
    this.roster = createInitialRoster(this.roster.candidates);
    this.economy = this.startingEconomy();
    this.note = null;
  }

  toSave(): GameSave {
    const { candidates: _unused, ...roster } = this.roster;
    void _unused;
    return { version: 2, savedAt: new Date().toLocaleString(), story: this.story, roster, economy: this.economy };
  }

  load(save: GameSave) {
    this.stopScene();
    this.story = { ...createStoryState(), ...save.story };
    this.roster = { ...createInitialRoster(this.roster.candidates), ...save.roster, candidates: this.roster.candidates };
    this.economy = save.economy;
    const at = this.stops.findIndex((s) => s.id === this.story.stopId);
    const stop = this.stops[at];
    // A save made at the end of an act carries on with the next one.
    if (stop && (stop.kind === 'cutscene' || stop.kind === 'ending') && this.stops[at + 1]) this.goToStop(at + 1);
    else if (this.townOf(this.story.lastTownId)) this.goTo(this.story.lastTownId!);
    else this.goToStop(0);
    this.settle();
  }

  toTitle() {
    this.stopScene();
    this.view = 'title';
    this.mapId = '';
    this.battle = null;
    this.town = null;
    this.musicId = null;
    this.visit += 1;
    this.changed();
  }

  // ---------- Going places ----------

  private townOf(id: string | null | undefined): TownMapDef | undefined {
    return this.data.townMaps.find((t) => t.id === id);
  }

  private battleOf(id: string): BattleMap | undefined {
    return this.data.battleMaps.find((b) => b.id === id);
  }

  /** Goes to a map. Returns false, with a note for the player, if it is not open yet. */
  goTo(target: string, at?: Square): boolean {
    const mapId = target === '@last' ? (this.story.lastTownId ?? this.firstTownId()) : target;
    const refused = this.whyClosed(mapId);
    if (refused) {
      this.note = refused;
      this.changed();
      return false;
    }
    this.note = null;
    this.musicId = null;
    const town = this.townOf(mapId);
    const battle = this.battleOf(mapId);
    this.bringHome();
    if (this.town) this.cameFrom = { mapId: this.town.mapId, col: this.town.playerCol, row: this.town.playerRow };
    // Leaving HQ puts the player back at the door they came in by.
    if (!at && this.view === 'hq' && this.cameFrom?.mapId === mapId) at = this.cameFrom;
    this.town = null;
    this.battle = null;
    if (battle) {
      this.battle = new BattleEngine(
        battle,
        this.data.tiles,
        this.data.characters,
        this.data.disciplines,
        this.data.comboTitles,
        this.data.skills,
        false,
        buildForce(this.data.characters, this.roster, this.economy, this.data.items),
        this.data.aiProfiles,
        this.data.items,
        this.data.settings.freeHerbs,
      );
      this.battle.rollInitiative();
      this.battle.bag = this.economy.inventory.map((i) => i.itemId).filter((id) => this.data.items.find((i) => i.id === id)?.kind === 'consumable');
      // Heroes with a kit of their own carry their own things.
      for (const u of this.battle.units) if (u.faction === 'player' && u.kit) u.pack = packOf(this.economy, u.characterId).map((i) => i.itemId);
      this.battle.owned = this.economy.inventory.map((i) => i.itemId);
      this.battlesFought += 1;
      this.view = 'battle';
    } else if (town?.kind === 'hq') {
      this.hall = createTownState(town, this.data.tiles, this.story, at, 'up');
      this.view = 'hq';
    } else if (town) {
      this.town = this.withoutTheForce(createTownState(town, this.data.tiles, this.story, at));
      this.story = { ...this.story, lastTownId: town.id };
      this.view = 'town';
    } else {
      const from = this.data.worldMap.portals.find((p) => p.targetMapId === this.story.lastTownId);
      this.worldStart = at ?? (from ? { col: from.col, row: from.row } : { col: 3, row: 5 });
      this.view = 'world';
    }
    this.mapId = mapId;
    this.visit += 1;
    this.arrived = true;
    // Walking into the next town moves the story along.
    const next = this.stops[this.stopIndex() + 1];
    if (next?.kind === 'town' && next.refId === mapId) this.story = { ...this.story, stopId: next.id };
    this.changed();
    return true;
  }

  private firstTownId(): string {
    return this.data.townMaps.find((t) => t.kind === 'town')?.id ?? '';
  }

  private whyClosed(mapId: string): string | null {
    const battle = this.battleOf(mapId);
    if (!battle && !this.townOf(mapId) && mapId !== this.data.worldMap.id) {
      return this.testing ? 'That map has not been made yet.' : 'The way is closed for now.';
    }
    if (battle && battleProblems(battle, this.data.characters).length) {
      return this.testing ? `${battle.name}: ${battleProblems(battle, this.data.characters)[0]}` : 'The way is closed for now.';
    }
    const stop = this.stops.find((s) => s.refId === mapId);
    if (!stop && this.data.campaign.acts.some((a) => a.nodes.some((n) => n.refId === mapId))) {
      return 'That part of the story comes later.';
    }
    if (stop && !this.testing && !isOpen(stop.unlockFlag, this.story.flags)) return 'Not yet. The story is not there.';
    return null;
  }

  /** Workbench shortcuts and buttons such as "Back to town". */
  visitMap(mapId: string) {
    this.stopScene();
    if (this.goTo(mapId)) this.settle();
  }

  enterFromWorld(mapId: string) {
    const portal = this.data.worldMap.portals.find((p) => p.targetMapId === mapId);
    const at = portal && (portal.targetCol || portal.targetRow) ? { col: portal.targetCol, row: portal.targetRow } : undefined;
    if (this.goTo(mapId, at)) this.settle();
  }

  /** The shopkeeper being visited, if they have their own stock. */
  keeper: { name: string; sells: readonly string[] } | null = null;

  /** What the open shop sells. A shop without its own list sells everything but story items. */
  get stock(): ItemDef[] {
    const items = this.data.items.filter((i) => i.kind !== 'story');
    return this.keeper ? items.filter((i) => this.keeper!.sells.includes(i.id)) : items.filter((i) => !i.rare);
  }

  openShop(keeper: GameSession['keeper'] = null) {
    this.keeper = keeper;
    this.view = 'shop';
    this.changed();
  }

  closeShop() {
    if (this.town) {
      this.view = 'town';
      this.changed();
    } else this.visitMap('@last');
  }

  // ---------- Moving through the story ----------

  private stopIndex(): number {
    return this.stops.findIndex((s) => s.id === this.story.stopId);
  }

  /** Where winning a battle sent the player, kept while the story shows a scene. */
  private landing: { mapId: string; at?: Square } | null = null;

  /** Goes to a scene in the story. If the battle before it sent the player somewhere, they come back there afterwards. */
  private showScene(index: number) {
    const here = this.town ?? (this.view === 'hq' ? this.hall : null);
    const at = here ? { col: here.playerCol, row: here.playerRow } : this.view === 'world' ? this.worldStart : undefined;
    this.landing = sendsAway(this.data.storyLinks, this.stops[this.stopIndex()]) && this.mapId ? { mapId: this.mapId, at } : null;
    this.goToStop(index);
  }

  private goToStop(index: number) {
    const stop = this.stops[index];
    if (!stop) {
      this.finish();
      return;
    }
    if (!isOpen(stop.unlockFlag, this.story.flags)) {
      this.goTo('@last');
      this.settle();
      return;
    }
    if (stop.kind === 'town' || stop.kind === 'battle') {
      const ok = this.goTo(stop.refId);
      if (ok) this.settle();
      else {
        const why = this.note;
        if (this.goTo('@last')) this.settle();
        else this.toTitle();
        this.note = why;
        this.changed();
      }
      return;
    }
    this.story = { ...this.story, stopId: stop.id };
    this.view = 'stage';
    this.mapId = '';
    this.town = null;
    this.battle = null;
    this.visit += 1;
    this.play(this.find({ when: 'stop', mapId: '', target: stop.id }), () => {
      if (this.moved) {
        this.landing = null;
        return;
      }
      const next = this.stops[index + 1];
      const land = this.landing;
      // A battle that sent the player somewhere still does, once the scenes after it are over.
      if (land && next && !((next.kind === 'cutscene' || next.kind === 'ending') && isOpen(next.unlockFlag, this.story.flags))) {
        this.landing = null;
        if (this.goTo(land.mapId, land.at)) this.settle();
      } else this.goToStop(index + 1);
    });
  }

  private finish() {
    this.landing = null;
    this.view = 'stage';
    this.mapId = '';
    this.town = null;
    this.battle = null;
    this.visit += 1;
    this.play(this.find({ when: 'finished', mapId: '' }), () => {
      if (!this.moved) this.toTitle();
    });
  }

  /** The next stop is a scene that was waiting for a story moment, and that moment has come. */
  private sceneIsReady(): number | null {
    const at = this.stopIndex();
    const next = this.stops[at + 1];
    if (at < 0 || !next || (next.kind !== 'cutscene' && next.kind !== 'ending')) return null;
    if (this.stops[at].kind === 'town' && !next.unlockFlag) return null;
    return isOpen(next.unlockFlag, this.story.flags) ? at + 1 : null;
  }

  /** After a scene: plays what happens on arriving, then moves the story on if it is ready. */
  private settle() {
    if (this.arrived) {
      this.arrived = false;
      const link = this.view === 'battle' ? null : this.find({ when: 'enter', mapId: this.mapId });
      if (link) {
        this.play(link, () => this.settle());
        return;
      }
    }
    if (this.view === 'town' || this.view === 'hq') {
      const ready = this.sceneIsReady();
      if (ready !== null) this.showScene(ready);
    }
  }

  // ---------- Playing scenes ----------

  private find(ev: StoryEvent): StoryLink | null {
    return findLink(this.data.storyLinks, this.story, ev, this.data.battleMaps);
  }

  get playing(): boolean {
    return this.overlay !== null;
  }

  private stopScene() {
    this.queue = [];
    this.asked = null;
    this.praying = null;
    this.tried = null;
    this.done = null;
    this.pages = [];
    this.overlay = null;
    this.arrived = false;
    this.waiting = null;
    this.landing = null;
  }

  /** Plays a link's steps in order, then calls `done`. */
  private play(link: StoryLink | null, done: () => void) {
    this.moved = false;
    if (!link) {
      done();
      return;
    }
    this.queue = this.fresh(link.steps, link.id);
    this.done = done;
    this.next();
  }

  /** The steps to run now: anything that gives something is left out after the first time. */
  private fresh(steps: readonly SceneStep[], key: string): Queued[] {
    const first = !this.story.fired.includes(key);
    this.story = markFired(this.story, key);
    return steps.map((step, i) => ({ step, key: `${key}/${i}` })).filter((q) => first || !ONCE.has(q.step.do));
  }

  /** Workbench: plays one talk, as if everything it waits for had happened. */
  tryLink(link: StoryLink) {
    this.reset();
    for (const c of link.onlyIf ?? []) if (!c.not) this.story = addFlag(this.story, c.flag);
    if (link.mapId) this.goTo(link.mapId);
    this.arrived = false;
    this.tried = [];
    this.play(link, () => undefined);
  }

  /** Shows a few words outside any link, such as a sign or a chest. */
  private speak(who: string, name: string, text: string, done: () => void) {
    this.moved = false;
    this.queue = [];
    this.done = done;
    this.sayBoxes(who, name, text);
    this.next();
  }

  private pages: Array<{ who: string; name: string; text: string }> = [];

  private sayBoxes(who: string, name: string, text: string) {
    this.pages = wrapDialogue(text).map((t) => ({ who, name, text: t }));
  }

  /** The player pressed on. */
  advance() {
    if (!this.overlay) return;
    if (this.overlay.kind === 'ask') return this.answer(0);
    this.overlay = null;
    this.next();
  }

  /** The player picked an answer: what belongs to it comes first, then the rest of the scene. */
  answer(n: number) {
    if (this.praying && this.overlay?.kind === 'ask') {
      const pick = this.praying.choices[n];
      if (!pick) return;
      this.praying = null;
      this.overlay = null;
      pick();
      this.next();
      return;
    }
    const picked = this.asked?.step.answers[n];
    if (!this.asked || !picked || this.overlay?.kind !== 'ask') return;
    this.queue.unshift(...this.fresh(picked.steps, `${this.asked.key}.${n}`));
    this.asked = null;
    this.overlay = null;
    this.next();
  }

  /** A priest asks who to bring back, a few at a time. */
  private pray(priest: { id: string; name: string }, from = 0) {
    const down = this.roster.fallen.filter((id) => this.nameOf(id));
    if (!down.length) return;
    const shown = down.slice(from, from + 3);
    const price = (id: string) => raiseCost(this.roster, id, this.data.settings.raiseCost);
    const more = down.length > 3;
    this.praying = {
      priest,
      choices: [
        ...shown.map((id) => () => this.bringBack(priest, id, price(id))),
        ...(more ? [() => this.pray(priest, from + 3 < down.length ? from + 3 : 0)] : []),
        () => undefined,
      ],
    };
    this.overlay = {
      kind: 'ask',
      who: priest.id,
      name: priest.name,
      text: `Who shall I bring back? You have ${this.economy.gold} gold.`,
      answers: [...shown.map((id) => `${this.nameOf(id)}: ${price(id)} gold`), ...(more ? ['Someone else'] : []), 'Not now'],
    };
    this.changed();
  }

  private bringBack(priest: { id: string; name: string }, id: string, price: number) {
    if (this.economy.gold < price) {
      this.sayBoxes(priest.id, priest.name, `That takes ${price} gold. Come back when you have earned it.`);
      return;
    }
    this.economy = { ...this.economy, gold: this.economy.gold - price };
    this.roster = raiseMember(this.roster, id);
    audioManager.playSfx('holy');
    this.sayBoxes(priest.id, priest.name, `${this.nameOf(id)}, come back to us!`);
    this.done = () => this.pray(priest);
  }

  private next() {
    // The question is already on screen.
    if (this.praying && this.overlay) return;
    for (;;) {
      const page = this.pages.shift();
      if (page) {
        this.overlay = this.asked && !this.pages.length ? { kind: 'ask', ...page, answers: this.asked.step.answers.map((a) => a.text) } : { kind: 'say', ...page };
        this.changed();
        return;
      }
      const queued = this.queue.shift();
      if (!queued) break;
      const { step } = queued;
      this.tried?.push(step);
      if (step.do === 'say') this.sayBoxes(step.who, this.nameOf(step.who), step.text);
      else if (step.do === 'ask') {
        this.asked = { step, key: queued.key };
        this.sayBoxes(step.who, this.nameOf(step.who), step.text);
      } else if (step.do === 'emote') {
        this.overlay = { kind: 'emote', who: step.who, emote: step.emote };
        this.changed();
        return;
      } else if (step.do === 'sleep') {
        if (!this.changeSleep(step)) continue;
        this.overlay = { kind: 'watch', ms: SOUL_MS };
        this.changed();
        return;
      } else if (step.do === 'title' || step.do === 'save') {
        this.overlay = step.do === 'title' ? { kind: 'title', text: step.text } : { kind: 'save' };
        this.changed();
        return;
      } else this.runStep(step);
    }
    this.overlay = null;
    const done = this.done;
    this.done = null;
    this.changed();
    done?.();
    if (this.overlay) return;
    const waiting = this.waiting;
    this.waiting = null;
    waiting?.();
  }

  private runStep(step: SceneStep) {
    if (step.do === 'music') this.musicId = step.trackId;
    else if (step.do === 'item') this.giveItem(this.data.items.find((i) => i.id === step.itemId));
    else if (step.do === 'gold') {
      this.economy = { ...this.economy, gold: this.economy.gold + step.amount };
      audioManager.playSfx('coin');
    } else if (step.do === 'join') {
      this.roster = joinByScene(this.roster, step.characterId);
      this.welcome(step.characterId);
      this.refreshTown();
      audioManager.playSfx('recruit_fanfare');
    } else if (step.do === 'moment') this.happen(step.flag);
    else if (step.do === 'move') this.moveThing(step);
    else if (step.do === 'foe') this.battle?.addFoe(step.characterId, step.col, step.row);
    else if (step.do === 'shop') {
      this.view = 'shop';
      this.moved = true;
    } else if (step.do === 'map') {
      const at = step.col !== undefined && step.row !== undefined ? { col: step.col, row: step.row } : undefined;
      if (this.goTo(step.mapId, at)) this.moved = true;
    } else if (step.do === 'fight') {
      if (this.goTo(step.mapId)) this.moved = true;
    }
  }

  nameOf(who: string): string {
    if (who === 'storyteller') return this.data.campaign.storyteller.name;
    return (
      this.data.characters.find((c) => c.id === who)?.name ??
      this.data.townMaps.flatMap((t) => t.things).find((t) => t.id === who)?.name ??
      ''
    );
  }

  /** Heroes bring their own gear the first time they join. */
  welcome(heroId: string) {
    const hero = this.data.characters.find((c) => c.id === heroId);
    if (hero && this.roster.activeIds.includes(heroId) && !(heroId in this.economy.worn)) {
      const next = giveStartingGear(this.economy, hero, this.data.items);
      this.economy = { ...next, worn: { ...next.worn, [heroId]: next.worn[heroId] ?? {} } };
    }
  }

  private giveItem(item: ItemDef | undefined) {
    if (!item || hasTheOnlyOne(this.economy, item)) return;
    this.economy = addItem(this.economy, item);
    audioManager.playSfx('coin');
  }

  private happen(flag: string) {
    this.story = addFlag(this.story, flag);
    this.refreshTown();
  }

  /** Testing: a story moment happens, or has not happened after all. */
  tryMoment(flag: string, on: boolean) {
    this.story = on ? addFlag(this.story, flag) : { ...this.story, flags: this.story.flags.filter((f) => f !== flag) };
    this.refreshTown();
    this.changed();
  }

  private refreshTown() {
    const map = this.town && this.townOf(this.town.mapId);
    if (this.town && map) this.town = this.withoutTheForce(applyStoryToTown(this.town, map, this.story));
    const hq = this.view === 'hq' && this.hall ? this.townOf(this.hall.mapId) : undefined;
    if (this.hall && hq) this.hall = applyStoryToTown(this.hall, hq, this.story);
  }

  /** Heroes who joined are travelling with the player, not standing in town. */
  private withoutTheForce(town: TownState): TownState {
    const gone = (t: LiveThing) => Boolean(t.leavesOnJoin && t.characterId && this.roster.activeIds.includes(t.characterId));
    return town.things.some(gone) ? { ...town, things: town.things.map((t) => (gone(t) ? { ...t, hidden: true } : t)) } : town;
  }

  /** Souls leave or come back. Returns true if the player can see it happen. */
  private changeSleep(step: Extract<SceneStep, { do: 'sleep' }>): boolean {
    const mapId = step.who === EVERYONE ? step.mapId : findThingMap(this.data.townMaps, step.who, this.town?.mapId);
    const map = this.townOf(mapId);
    if (!mapId || !map) return false;
    const asleep = !step.wake;
    const before = this.town;
    for (const t of map.things) {
      if (t.kind === 'person' && (step.who === EVERYONE || t.id === step.who)) this.story = changeThing(this.story, mapId, t.id, { asleep });
    }
    this.refreshTown();
    return before?.mapId === mapId && this.view === 'town' && Boolean(this.town?.things.some((t) => !t.hidden && t.asleep !== before.things.find((x) => x.id === t.id)?.asleep));
  }

  private moveThing(step: Extract<SceneStep, { do: 'move' }>) {
    const mapId = findThingMap(this.data.townMaps, step.thingId, this.town?.mapId);
    const map = this.townOf(mapId);
    if (!mapId || !map) return;
    if (step.how === 'hide' || step.how === 'show') {
      this.story = changeThing(this.story, mapId, step.thingId, { hidden: step.how === 'hide' });
    } else {
      const live = this.town?.mapId === mapId ? this.town : createTownState(map, this.data.tiles, this.story);
      const to =
        step.how === 'to' && step.col !== undefined && step.row !== undefined
          ? { col: step.col, row: step.row }
          : findAsideSquare(live, step.thingId);
      // Nowhere to go: better gone than still in the way.
      this.story = changeThing(this.story, mapId, step.thingId, to ?? { hidden: true });
    }
    this.refreshTown();
  }

  // ---------- What the player does in towns ----------

  /** Runs the link for something that happened on this map. Returns false when nothing is linked. */
  private react(ev: Omit<StoryEvent, 'mapId'>, then?: () => void): boolean {
    const link = this.find({ ...ev, mapId: this.mapId });
    if (!link) return false;
    this.play(link, () => {
      this.settle();
      then?.();
    });
    return true;
  }

  walkedTo(square: Square, portal?: LivePortal) {
    if (this.react({ when: 'step', ...square })) return;
    if (!portal) return;
    const at = portal.targetCol || portal.targetRow ? { col: portal.targetCol, row: portal.targetRow } : undefined;
    if (this.goTo(portal.targetMapId, at)) this.settle();
  }

  /** A short line above the game picture. */
  say(note: string) {
    this.note = note;
    this.changed();
  }

  bumpedLockedPortal() {
    this.say('The way is closed.');
  }

  pressedSwitch(switchId: string) {
    const sw = this.town?.things.find((t) => t.id === switchId);
    const crate = this.town?.things.find((t) => t.kind === 'crate' && t.col === sw?.col && t.row === sw?.row);
    if (this.town && crate) this.story = changeThing(this.story, this.town.mapId, crate.id, { col: crate.col, row: crate.row });
    this.react({ when: 'crate', target: switchId });
  }

  interact(thing: LiveThing | null, square: Square) {
    this.note = null;
    const asleep = thing?.kind === 'person' && thing.asleep;
    this.keeper = !asleep && thing?.kind === 'person' && thing.sells ? { name: thing.name, sells: thing.sells } : null;
    const shop = this.keeper;
    const priest = thing?.kind === 'person' && thing.priest ? { id: thing.id, name: thing.name } : null;
    // A shopkeeper opens their shop once they have spoken, and a priest brings back the fallen, unless the talk led somewhere else.
    const after = (shop || priest) && (() => {
      if ((this.view !== 'town' && this.view !== 'hq') || this.moved || this.playing) return;
      if (priest && this.roster.fallen.length) this.pray(priest);
      else if (shop && this.view === 'town') this.openShop(shop);
    });
    const carrying = this.economy.inventory.map((i) => i.itemId);
    if (this.react({ when: 'use', target: thing?.id, ...square, carrying })) return;
    if (!thing || (!this.town && thing.kind !== 'person')) return;
    // Without a soul nobody talks, sells or prays.
    if (asleep) return this.speak('', '', `${thing.name} is fast asleep and does not wake.`, () => undefined);
    if (thing.kind === 'chest') {
      if (thing.opened) return;
      this.openChest(thing);
      return;
    }
    if (this.react({ when: thing.kind === 'person' ? 'talk' : 'look', target: thing.id }, after ?? undefined)) return;
    if (after) {
      this.moved = false;
      after();
      if (priest && !shop && !this.playing) this.speak(priest.id, priest.name, 'Everyone in your Force is well.', () => undefined);
      return;
    }
    if (thing.text) this.speak(thing.id, thing.name, thing.text, () => undefined);
    else if (this.testing && thing.kind === 'person') {
      this.note = `${thing.name} has nothing to say yet.`;
      this.changed();
    }
  }

  private openChest(chest: LiveThing) {
    this.story = changeThing(this.story, this.mapId, chest.id, { opened: true });
    const item = this.data.items.find((i) => i.id === chest.itemId);
    const found: string[] = [];
    if (chest.gold) {
      this.economy = { ...this.economy, gold: this.economy.gold + chest.gold };
      found.push(`${chest.gold} gold`);
    }
    if (item && !hasTheOnlyOne(this.economy, item)) {
      this.economy = addItem(this.economy, item);
      found.push(item.name);
    }
    audioManager.playSfx('coin');
    this.refreshTown();
    this.speak('', '', found.length ? `Found ${found.join(' and ')}!` : 'It is empty.', () => {
      this.react({ when: 'chest', target: chest.id });
    });
  }

  // ---------- What happens in battle ----------

  /** A turn began or someone fell. Plays every matching scene, then `resume`. */
  battleBeat(beat: { turn?: number; fallen: string[] }, resume: () => void) {
    if (this.overlay) {
      // The scene that started this battle is still talking.
      this.waiting = () => this.battleBeat(beat, resume);
      return;
    }
    const engine = this.battle;
    const events: Array<Omit<StoryEvent, 'mapId'>> = [
      ...beat.fallen.map((target) => ({ when: 'fall' as const, target })),
      ...(beat.turn ? [{ when: 'turn' as const, turn: beat.turn }] : []),
    ];
    const step = () => {
      // A scene may have left the battle.
      if (this.battle !== engine) {
        this.settle();
        return;
      }
      const ev = events.shift();
      if (!ev) {
        resume();
        return;
      }
      this.play(this.find({ ...ev, mapId: this.mapId }), step);
    };
    step();
  }

  /** Levels, experience and gold earned in a battle are kept however it ends. */
  private bringHome() {
    const engine = this.battle;
    if (!engine || this.paidFor === engine) return;
    this.paidFor = engine;
    const progress = { ...this.roster.progress };
    for (const u of engine.units) {
      if (u.faction !== 'player') continue;
      const { gains } = getMemberProgress(this.roster, u.characterId);
      progress[u.characterId] = { level: u.level, exp: u.exp, gains: addGains(gains, u.gains) };
    }
    this.roster = markFallen({ ...this.roster, progress }, engine.units.filter((u) => u.faction === 'player' && !u.alive).map((u) => u.characterId));
    for (const id of engine.found) {
      const item = this.data.items.find((i) => i.id === id);
      if (item) this.economy = addItem(this.economy, item);
    }
    const inventory = [...this.economy.inventory];
    for (const [n, id] of engine.usedUp.entries()) {
      const own = packOf(this.economy, engine.usedBy[n] ?? '').map((i) => i.instanceId);
      const mine = inventory.findIndex((i) => i.itemId === id && own.includes(i.instanceId));
      const at = mine >= 0 ? mine : inventory.findIndex((i) => i.itemId === id);
      if (at >= 0) inventory.splice(at, 1);
    }
    this.economy = { ...this.economy, gold: this.economy.gold + engine.goldFound, inventory };
  }

  battleOver() {
    const engine = this.battle;
    if (!engine || engine.outcome === 'ongoing') return;
    this.bringHome();
    const mapId = this.mapId;
    this.moved = false;
    if (engine.outcome === 'egressed') {
      this.visitMap('@last');
      return;
    }
    if (engine.outcome === 'defeat') {
      const lost = Math.floor(this.economy.gold / 2);
      this.economy = { ...this.economy, gold: this.economy.gold - lost };
      this.queue = [];
      this.pages = [];
      if (lost) this.sayBoxes('', '', `You lost ${lost} gold.`);
      this.done = () => this.play(this.find({ when: 'lose', mapId }) ?? this.find({ when: 'lost', mapId: '' }), () => {
        if (this.moved) this.settle();
        else if (this.townOf(this.story.lastTownId)) this.visitMap('@last');
        else this.toTitle();
      });
      this.overlay = { kind: 'title', text: 'Game over' };
      this.changed();
      return;
    }
    const at = this.stops.findIndex((s, i) => i > this.stopIndex() && s.kind === 'battle' && s.refId === mapId);
    const link = this.find({ when: 'win', mapId });
    const winFlag = engine.map.winFlag;
    if (winFlag) this.happen(winFlag);
    if (at >= 0) this.story = { ...this.story, stopId: this.stops[at].id };
    const goOn = () => this.play(link, () => {
      const scene = at >= 0 ? this.sceneIsReady() : null;
      if (scene !== null) this.showScene(scene);
      else if (this.moved) this.settle();
      else if (at >= 0) this.goToStop(at + 1);
      else this.visitMap('@last');
    });
    if (engine.leftBehind.length) this.speak('', '', `Found ${engine.leftBehind.map((i) => i.name).join(' and ')}!`, goOn);
    else goOn();
  }

  private changed() {
    this.onChange();
  }

  /** Lets the HQ, shop and gear screens change the Force and the bag. */
  update(patch: { roster?: RosterState; economy?: EconomyState }) {
    if (patch.roster) this.roster = patch.roster;
    if (patch.economy) this.economy = patch.economy;
    this.changed();
  }
}
