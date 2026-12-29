import type { ComboTitle, Discipline, Kit, Promotion } from '../schemas/gameSchemas';
import { getUnlockedSkillIds, resolveClassTitle } from './disciplines';
import { skillIdsOf } from './kit';
import { NO_GAINS, type HeroProgress } from './growth';

export const MAX_NON_LEADER_ALLIES = 11;
export const MAX_FORCE_SIZE = 1 + MAX_NON_LEADER_ALLIES; // 12 total

export interface RecruitCandidate {
  id: string;
  name: string;
  isLeader: boolean;
  /** 'scene' heroes stay out of HQ until a scene brings them in. */
  joins?: 'start' | 'ask' | 'scene';
  level: number;
  disciplines: string[];
  kit?: Kit;
  promotions?: Promotion[];
  minBond: number;
  startBond: number;
  rivalId?: string;
  quote: string;
  palette: {
    primary: string;
    secondary: string;
    cape: string;
    accent: string;
  };
  /** The colour of their wisp after they fall. */
  wisp: string;
}

export interface RosterState {
  activeIds: string[];
  bonds: Record<string, number>;
  promotions: Record<string, string[]>;
  /** Levels and experience earned so far. */
  progress: Record<string, HeroProgress>;
  candidates: readonly RecruitCandidate[];
  /** Heroes a scene has introduced. */
  met: string[];
  /** Heroes who fell and have not been brought back. They keep their place in the Force until someone else takes it. */
  fallen: string[];
}

export function createInitialRoster(candidates: readonly RecruitCandidate[]): RosterState {
  const bonds: Record<string, number> = {};
  for (const c of candidates) {
    bonds[c.id] = c.startBond;
  }
  return {
    activeIds: candidates.filter((c) => c.isLeader || c.joins === 'start').map((c) => c.id).slice(0, MAX_FORCE_SIZE),
    bonds,
    promotions: {},
    progress: {},
    candidates,
    met: [],
    fallen: [],
  };
}

export const isFallen = (state: RosterState, id: string) => state.fallen.includes(id);

/** What a priest asks for bringing this hero back. */
export const raiseCost = (state: RosterState, id: string, perLevel: number) => perLevel * getMemberProgress(state, id).level;

/** Remembers who fell. The leader never stays down: losing them loses the battle. */
export function markFallen(state: RosterState, ids: readonly string[]): RosterState {
  const down = ids.filter((id) => !isFallen(state, id) && getCandidateById(state, id)?.isLeader === false);
  return down.length ? { ...state, fallen: [...state.fallen, ...down] } : state;
}

export const raiseMember = (state: RosterState, id: string): RosterState => ({ ...state, fallen: state.fallen.filter((x) => x !== id) });

/** Everyone who can currently be seen at HQ. */
export function visibleCandidates(state: RosterState): RecruitCandidate[] {
  return state.candidates.filter(
    (c) => c.joins !== 'scene' || state.met.includes(c.id) || state.activeIds.includes(c.id),
  );
}

/** A scene says this hero joins. With a full Force (or a rival in it) they wait at HQ. */
export function joinByScene(state: RosterState, id: string): RosterState {
  const hero = getCandidateById(state, id);
  if (!hero || state.activeIds.includes(id)) return state;
  const next = {
    ...state,
    met: state.met.includes(id) ? state.met : [...state.met, id],
    bonds: { ...state.bonds, [id]: Math.max(state.bonds[id] ?? 0, hero.minBond) },
  };
  return recruitMember(next, id).state;
}

export function getCandidateById(state: RosterState, id: string): RecruitCandidate | undefined {
  return state.candidates.find((c) => c.id === id);
}

export function getCandidateTitle(c: RecruitCandidate, comboTitles: readonly ComboTitle[]): string {
  return c.kit?.className ?? resolveClassTitle(c.disciplines, comboTitles);
}

export function getNonLeaderCount(state: RosterState): number {
  return state.activeIds.filter((id) => {
    const c = getCandidateById(state, id);
    return c && !c.isLeader;
  }).length;
}

export function canRecruitMember(
  state: RosterState,
  candidateId: string,
): { ok: true } | { ok: false; reason: string } {
  const candidate = getCandidateById(state, candidateId);
  if (!candidate) return { ok: false, reason: 'Candidate not found.' };
  if (state.activeIds.includes(candidateId)) {
    return { ok: false, reason: `${candidate.name} is already in your Force.` };
  }
  if (isFallen(state, candidateId)) return { ok: false, reason: `${candidate.name} has fallen. A priest has to bring them back first.` };

  // Enforce hard cap: 1 Leader + max 11 recruited allies (12 total)
  if (getNonLeaderCount(state) >= MAX_NON_LEADER_ALLIES || state.activeIds.length >= MAX_FORCE_SIZE) {
    return {
      ok: false,
      reason: `Force full: max ${MAX_NON_LEADER_ALLIES} allies besides your leader (${MAX_FORCE_SIZE}/${MAX_FORCE_SIZE}). Have someone leave first.`,
    };
  }

  // Check mutually exclusive rival conflict in either direction
  const activeRival = state.candidates.find(
    (other) =>
      state.activeIds.includes(other.id) &&
      (other.id === candidate.rivalId || other.rivalId === candidate.id),
  );
  if (activeRival) {
    return {
      ok: false,
      reason: `${candidate.name} refuses to join while ${activeRival.name} is in the Force!`,
    };
  }

  // Check Persona-style bond threshold with the leader
  const currentBond = state.bonds[candidate.id] ?? 0;
  if (currentBond < candidate.minBond) {
    return {
      ok: false,
      reason: `Need Bond ${candidate.minBond} with Leader (currently ${currentBond}). Chat to raise Bond.`,
    };
  }

  return { ok: true };
}

export function recruitMember(
  state: RosterState,
  candidateId: string,
): { state: RosterState; ok: boolean; message: string } {
  const check = canRecruitMember(state, candidateId);
  if (!check.ok) {
    return { state, ok: false, message: check.reason };
  }
  const c = getCandidateById(state, candidateId)!;
  const nextIds = [...state.activeIds, candidateId];
  return {
    state: { ...state, activeIds: nextIds },
    ok: true,
    message: `${c.name} joined your Force (${nextIds.length}/${MAX_FORCE_SIZE})!`,
  };
}

export function dismissMember(
  state: RosterState,
  memberId: string,
): { state: RosterState; ok: boolean; message: string } {
  const member = getCandidateById(state, memberId);
  if (!member) return { state, ok: false, message: 'Member not found.' };
  if (member.isLeader) {
    return { state, ok: false, message: 'Your Force Leader cannot leave.' };
  }
  if (!state.activeIds.includes(memberId)) {
    return { state, ok: false, message: `${member.name} is not in your Force.` };
  }
  const nextIds = state.activeIds.filter((id) => id !== memberId);
  return {
    state: { ...state, activeIds: nextIds },
    ok: true,
    message: `${member.name} left the Force (${nextIds.length}/${MAX_FORCE_SIZE}).`,
  };
}

export function getMemberDisciplines(state: RosterState, memberId: string): string[] {
  const promoted = state.promotions[memberId];
  if (promoted && promoted.length > 0) return promoted;
  return getCandidateById(state, memberId)?.disciplines ?? [];
}

/** What the player chose for this hero, once they have been promoted. */
export function getMemberPromotion(state: RosterState, memberId: string): Promotion | undefined {
  const chosen = state.promotions[memberId]?.at(-1);
  return chosen ? getCandidateById(state, memberId)?.promotions?.find((p) => p.disciplineId === chosen) : undefined;
}

export function getMemberTitle(state: RosterState, memberId: string, comboTitles: readonly ComboTitle[]): string {
  return getMemberPromotion(state, memberId)?.name || getCandidateById(state, memberId)?.kit?.className || resolveClassTitle(getMemberDisciplines(state, memberId), comboTitles);
}

export function getMemberProgress(state: RosterState, memberId: string): HeroProgress {
  return state.progress[memberId] ?? { level: getCandidateById(state, memberId)?.level ?? 1, exp: 0, gains: NO_GAINS };
}

export interface PromotionOption {
  disciplineId: string;
  disciplineName: string;
  resultingTitle: string;
  newSkillIds: string[];
  promotion: Promotion;
}

/** The choices you set for this hero. Empty once one has been picked: a promotion is final. */
export function getPromotionOptions(
  state: RosterState,
  memberId: string,
  disciplines: readonly Discipline[],
  comboTitles: readonly ComboTitle[],
): PromotionOption[] {
  if (state.promotions[memberId]?.length) return [];
  const kit = getCandidateById(state, memberId)?.kit;
  if (kit) {
    const { level } = getMemberProgress(state, memberId);
    const has = (promoted: boolean) => skillIdsOf({ kit, level, promoted, disciplines: [] }, disciplines);
    return (getCandidateById(state, memberId)?.promotions ?? []).map((promotion) => ({
      disciplineId: promotion.disciplineId, disciplineName: '', resultingTitle: promotion.name, newSkillIds: has(true).filter((id) => !has(false).includes(id)), promotion,
    }));
  }
  const now = getMemberDisciplines(state, memberId);
  const { level } = getMemberProgress(state, memberId);
  const known = getUnlockedSkillIds(now, level, disciplines);
  return (getCandidateById(state, memberId)?.promotions ?? []).flatMap((promotion) => {
    const added = disciplines.find((d) => d.id === promotion.disciplineId);
    if (!added || now.includes(added.id)) return [];
    const next = [...now, added.id];
    return [{
      disciplineId: added.id,
      disciplineName: added.name,
      resultingTitle: promotion.name || resolveClassTitle(next, comboTitles),
      newSkillIds: getUnlockedSkillIds(next, level, disciplines).filter((id) => !known.includes(id)),
      promotion,
    }];
  });
}

export function promoteMember(
  state: RosterState,
  memberId: string,
  disciplineId: string,
  disciplines: readonly Discipline[],
  comboTitles: readonly ComboTitle[],
  promoteLevel: number,
): { state: RosterState; ok: boolean; message: string } {
  const member = getCandidateById(state, memberId);
  const refuse = (message: string) => ({ state, ok: false, message });
  if (!member) return refuse('Member not found.');
  if (!state.activeIds.includes(memberId)) return refuse(`${member.name} must be in the Force to be promoted.`);
  if (isFallen(state, memberId)) return refuse(`${member.name} has fallen. A priest has to bring them back first.`);
  if (state.promotions[memberId]?.length) return refuse(`${member.name} has already been promoted.`);
  if (getMemberProgress(state, memberId).level < promoteLevel) return refuse(`${member.name} can be promoted at level ${promoteLevel}.`);
  const choice = getPromotionOptions(state, memberId, disciplines, comboTitles).find((o) => o.disciplineId === disciplineId);
  if (!choice) return refuse(`${member.name} cannot become that.`);
  return {
    state: { ...state, promotions: { ...state.promotions, [memberId]: [...getMemberDisciplines(state, memberId), disciplineId] } },
    ok: true,
    message: `${member.name} is now a ${choice.resultingTitle}!`,
  };
}

export function increaseBond(state: RosterState, candidateId: string, amount = 1): RosterState {
  const prev = state.bonds[candidateId] ?? 0;
  return {
    ...state,
    bonds: {
      ...state.bonds,
      [candidateId]: Math.min(5, prev + amount),
    },
  };
}
