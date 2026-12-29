import type { BattleEngine } from '../../engine/battleEngine';
import type { GameEventBus } from '../../engine/events';
import { canPay, costWords } from '../../engine/kit';
import { CONDITIONS, playsItself, statsNow } from '../../engine/conditions';

/** Turn order, the selected fighter and buttons for the active hero. */
export function BattlePanel({ engine, bus, selectedId, onSelect }: {
  engine: BattleEngine;
  bus: GameEventBus;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const active = engine.getActiveUnit();
  const shown = engine.getUnit(selectedId ?? '') ?? active;
  const yourTurn = engine.outcome === 'ongoing' && !playsItself(active);
  const now = statsNow(shown);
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
          Level {shown.level} {shown.classTitle}{shown.faction === 'player' && ` · ${shown.exp}/100 experience`}
        </div>
        <div style={{ fontSize: 12, marginTop: 4 }}>
          HP <strong>{shown.hp}/{shown.stats.hp}</strong> · MP <strong>{shown.mp}/{shown.stats.mp}</strong>
        </div>
      </div>
      {shown.conditions.length > 0 && (
        <div className="battle-conditions">
          {shown.conditions.map((c) => (
            <span key={c.id} style={{ color: CONDITIONS[c.id].colour }} title={c.left === null ? 'Until cured' : `${c.left} more turn${c.left === 1 ? '' : 's'}`}>
              {CONDITIONS[c.id].name}{c.left !== null && ` ${c.left}`}
            </span>
          ))}
        </div>
      )}
      <div className="battle-stats">
        {([['att', 'Attack'], ['def', 'Defense'], ['agi', 'Speed'], ['mov', 'Move']] as const).map(([k, label]) => (
          <div key={k} className="wb-subcard"><small>{label}</small><strong style={{ color: now[k] > shown.stats[k] ? 'var(--success)' : now[k] < shown.stats[k] ? '#ffb0b8' : undefined }}>{now[k]}</strong></div>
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
            const sk = engine.skillRegistry.get(id);
            if (!sk) return null;
            return (
              <button
                key={id}
                className="wb-btn"
                style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between' }}
                disabled={!canPay(sk, active)}
                title={sk.description}
                onClick={() => bus.emit('ui:command', { type: 'mode_skill', skillId: id })}
              >
                <span>{sk.name}</span>
                <span>{costWords(sk, active)}</span>
              </button>
            );
          })}
        </div>
      )}
      <div style={{ fontSize: 12, color: 'var(--muted)', maxHeight: 170, overflowY: 'auto' }}><strong>What happened</strong>{engine.log.slice(0, 10).map((line, i) => <div key={i}>{line}</div>)}</div>
    </aside>
  );
}
