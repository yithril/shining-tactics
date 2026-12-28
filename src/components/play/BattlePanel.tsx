import type { BattleEngine } from '../../engine/battleEngine';
import type { GameEventBus } from '../../engine/events';
import type { Skill } from '../../schemas/gameSchemas';

/** Turn order, the selected fighter and buttons for the active hero. */
export function BattlePanel({ engine, bus, skills, selectedId, onSelect }: {
  engine: BattleEngine;
  bus: GameEventBus;
  skills: readonly Skill[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const active = engine.getActiveUnit();
  const shown = engine.getUnit(selectedId ?? '') ?? active;
  // The move they make by themselves once a round, such as Parry. Not everyone has one.
  const reaction = skills.find((k) => k.timing === 'reaction' && shown.skills.includes(k.id))?.name.replace(' (R)', '');
  const yourTurn = engine.outcome === 'ongoing' && active.faction === 'player';
  return (
    <aside className="wb-panel battle-panel">
      <div className="battle-order">
        {engine.getUpcomingOrder().map((u, i) => (
          <button key={`${u.id}_${i}`} className="wb-btn" data-foe={u.faction === 'enemy'} data-now={i === 0} onClick={() => onSelect(u.id)}>
            {u.name}
          </button>
        ))}
      </div>
      <div>
        <strong style={{ fontSize: 17 }}>{shown.name}</strong>
        <div style={{ fontSize: 12, color: 'var(--gold)' }}>
          Level {shown.level} {shown.classTitle}{shown.faction === 'player' && ` · ${shown.exp}/100 experience`}{shown.reactionReady && reaction ? ` · ${reaction} ready` : ''}
        </div>
        <div style={{ fontSize: 12, marginTop: 4 }}>
          HP <strong>{shown.hp}/{shown.stats.hp}</strong> · MP <strong>{shown.mp}/{shown.stats.mp}</strong>
        </div>
      </div>
      <div className="battle-stats">
        {([['att', 'Attack'], ['def', 'Defense'], ['agi', 'Speed'], ['mov', 'Move']] as const).map(([k, label]) => (
          <div key={k} className="wb-subcard"><small>{label}</small><strong>{shown.stats[k]}</strong></div>
        ))}
      </div>
      {yourTurn && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <button className="wb-btn wb-btn-primary" onClick={() => bus.emit('ui:command', { type: 'mode_attack' })}>Attack</button>
          <button className="wb-btn" onClick={() => bus.emit('ui:command', { type: 'stay' })}>Stay</button>
          {active.herbsLeft > 0 && <button className="wb-btn" onClick={() => bus.emit('ui:command', { type: 'use_herb' })}>Herb ({active.herbsLeft})</button>}
          {engine.bagChoices().map(({ item, count }) => <button key={item.id} className="wb-btn" onClick={() => bus.emit('ui:command', { type: 'use_item', itemId: item.id })}>{item.name} ({count})</button>)}
          <button className="wb-btn" disabled={!engine.hasMovedThisTurn} onClick={() => bus.emit('ui:command', { type: 'undo_move' })}>Undo move</button>
          {active.skills.map((id) => {
            const sk = skills.find((s) => s.id === id);
            if (!sk) return null;
            const auto = sk.timing === 'reaction';
            return (
              <button
                key={id}
                className="wb-btn"
                style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between' }}
                disabled={auto || active.mp < sk.mpCost}
                onClick={() => bus.emit('ui:command', { type: 'mode_skill', skillId: id })}
              >
                <span>{sk.name}</span>
                <span>{auto ? 'Automatic' : sk.mpCost ? `${sk.mpCost} MP` : ''}</span>
              </button>
            );
          })}
        </div>
      )}
      <div style={{ fontSize: 12, color: 'var(--muted)' }}>{engine.log.slice(0, 3).map((line, i) => <div key={i}>{line}</div>)}</div>
    </aside>
  );
}
