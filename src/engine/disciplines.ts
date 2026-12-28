import type { ComboTitle, Discipline } from '../schemas/gameSchemas';

/**
 * Resolves a character's dynamic class title from their active disciplines.
 * Matches exact unordered sets first (preferring larger combos), then falls back
 * to the title-cased primary discipline name.
 */
export function resolveClassTitle(
  activeDisciplines: readonly string[],
  comboTitles: readonly ComboTitle[],
): string {
  const activeSet = new Set(activeDisciplines);

  const exactMatch = [...comboTitles]
    .sort((a, b) => b.disciplines.length - a.disciplines.length)
    .find(
      (combo) =>
        combo.disciplines.length === activeSet.size &&
        combo.disciplines.every((id) => activeSet.has(id)),
    );

  if (exactMatch) return exactMatch.title;

  // Between single classes, the one they started with counts.
  const partialMatch = [...comboTitles]
    .sort((a, b) => b.disciplines.length - a.disciplines.length || activeDisciplines.indexOf(a.disciplines[0]) - activeDisciplines.indexOf(b.disciplines[0]))
    .find((combo) => combo.disciplines.every((id) => activeSet.has(id)));

  if (partialMatch) return partialMatch.title;

  const first = activeDisciplines[0] ?? 'Adventurer';
  return first.charAt(0).toUpperCase() + first.slice(1);
}

/** The titles plus each class's own name, so a class without a special title is called what you named it. */
export function withPlainNames(titles: readonly ComboTitle[], disciplines: readonly Discipline[]): ComboTitle[] {
  const plain = disciplines.filter((d) => !titles.some((t) => t.disciplines.length === 1 && t.disciplines[0] === d.id));
  return [...titles, ...plain.map((d) => ({ disciplines: [d.id], title: d.name }))];
}

/**
 * Collects unique unlocked skill IDs across all of a unit's disciplines
 * based on one shared character level.
 */
export function getUnlockedSkillIds(
  activeDisciplines: readonly string[],
  characterLevel: number,
  registry: readonly Discipline[],
): string[] {
  const byId = new Map(registry.map((d) => [d.id, d]));
  const unlocked = new Set<string>();

  for (const discId of activeDisciplines) {
    const disc = byId.get(discId);
    if (!disc) continue;
    for (const entry of disc.unlocks) {
      if (entry.level <= characterLevel) {
        unlocked.add(entry.skillId);
      }
    }
  }

  return Array.from(unlocked);
}
