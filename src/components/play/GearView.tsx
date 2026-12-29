import { canWear } from '../../engine/force';
import { wearerOf, wearItem, type EconomyState, type GearSlot } from '../../engine/economy';
import { getMemberDisciplines, type RosterState } from '../../engine/roster';
import type { ItemDef } from '../../schemas/gameSchemas';
import { gearBonus } from '../../engine/economy';

const SLOTS: Array<{ slot: GearSlot; label: string }> = [
  { slot: 'weapon', label: 'Weapon' },
  { slot: 'shield', label: 'Shield' },
  { slot: 'ring', label: 'Ring' },
];

/** Every hero manages their own weapon, shield and ring. */
export function GearView({ roster, economy, items, onChange }: {
  roster: RosterState;
  economy: EconomyState;
  items: readonly ItemDef[];
  onChange: (next: EconomyState) => void;
}) {
  const nameOf = (id: string) => roster.candidates.find((c) => c.id === id)?.name ?? id;
  return (
    <div className="gear-list">
      {roster.activeIds.map((heroId) => {
        const disciplines = getMemberDisciplines(roster, heroId);
        const bonus = gearBonus(economy, heroId);
        return (
          <div key={heroId} className="wb-subcard gear-row">
            <strong>{nameOf(heroId)}</strong>
            {SLOTS.filter(({ slot }) => slot === 'weapon' || economy.inventory.some((x) => items.find((i) => i.id === x.itemId)?.kind === slot)).map(({ slot, label }) => (
              <label key={slot} className="wb-label">
                {label}
                <select
                  className="wb-select"
                  value={economy.worn[heroId]?.[slot] ?? ''}
                  onChange={(e) => onChange(wearItem(economy, heroId, slot, e.target.value || null))}
                >
                  <option value="">Nothing</option>
                  {economy.inventory
                    .filter((inst) => {
                      const def = items.find((i) => i.id === inst.itemId);
                      return def?.kind === slot && canWear(def, disciplines, roster.candidates.find((c) => c.id === heroId)?.kit);
                    })
                    .map((inst) => {
                      const wearer = wearerOf(economy, inst.instanceId);
                      const stats = [inst.bonusAtt && `+${inst.bonusAtt} attack`, inst.bonusDef && `+${inst.bonusDef} defense`, inst.bonusAgi && `+${inst.bonusAgi} speed`, inst.bonusMp && `+${inst.bonusMp} magic`].filter(Boolean).join(', ');
                      return (
                        <option key={inst.instanceId} value={inst.instanceId}>
                          {inst.name}{stats && ` (${stats})`}{wearer && wearer !== heroId ? `, ${nameOf(wearer)} has it` : ''}
                        </option>
                      );
                    })}
                </select>
              </label>
            ))}
            <span className="wb-badge">Attack +{bonus.att} · Defense +{bonus.def}</span>
          </div>
        );
      })}
    </div>
  );
}
