import { useEffect, useState, type MouseEvent } from 'react';
import type { GameEventBus, GameEvents } from '../../engine/events';
import '@fontsource/pixelify-sans/latin-500.css';
import { MenuIcon } from './MenuIcon';

/** Up, left, right, down. */
const PLACES = [[0, -1], [-1, 0], [1, 0], [0, 1]];
/** Keeps the keyboard with the battle, so Enter does not press the button a second time. */
const keepFocus = (e: MouseEvent) => e.preventDefault();

/** The menu around whoever is acting, and the choice of what to steal. */
export function BattleMenu({ bus }: { bus: GameEventBus }) {
  const [menu, setMenu] = useState<GameEvents['battle:menu']>(null);
  const [loot, setLoot] = useState<GameEvents['battle:loot']>(null);
  const [levels, setLevels] = useState<GameEvents['battle:levels']>(null);
  const [note, setNote] = useState<{ text: string } | null>(null);
  const [event, setEvent] = useState<GameEvents['battle:event']>(null);
  useEffect(() => {
    if (!note) return;
    const timer = window.setTimeout(() => setNote(null), Math.max(2200, note.text.length * 55));
    return () => window.clearTimeout(timer);
  }, [note]);
  useEffect(() => {
    const onNote = (text: string) => setNote({ text });
    bus.on('battle:note', onNote);
    bus.on('battle:event', setEvent);
    bus.on('battle:menu', setMenu);
    bus.on('battle:loot', setLoot);
    bus.on('battle:levels', setLevels);
    return () => { bus.off('battle:note', onNote); bus.off('battle:event', setEvent); bus.off('battle:menu', setMenu); bus.off('battle:loot', setLoot); bus.off('battle:levels', setLevels); };
  }, [bus]);

  const picked = menu?.squares[menu.selected];
  return (
    <>
      {menu && (
        <div className="cross-menu" style={{ left: `${(menu.x / 480) * 100}%`, top: `${(menu.y / 270) * 100}%` }} onMouseDown={keepFocus}>
          {menu.squares.map((s, i) => (
            <button key={i} tabIndex={-1} disabled={!s} aria-label={s?.label ?? 'Nothing'} data-now={i === menu.selected} data-dear={s?.tooDear}
              style={{ left: `${PLACES[i][0] * 8}cqw`, top: `${PLACES[i][1] * 8}cqw` }}
              onPointerEnter={(e) => e.pointerType === 'mouse' && bus.emit('ui:command', { type: 'menu_hover', index: i })}
              onClick={() => bus.emit('ui:command', { type: 'menu_pick', index: i })}>
              {s && <MenuIcon kind={s.kind} />}
            </button>
          ))}
          {/* Long names stay in the picture at its edges. */}
          {picked && <b data-dear={picked.tooDear} data-side={picked.label.length < 14 ? undefined : menu.x < 110 ? 'left' : menu.x > 370 ? 'right' : undefined}>{picked.label}</b>}
        </div>
      )}
      {levels && (
        <div className="spell-levels" role="dialog" aria-label={levels.name} data-side={levels.side} onMouseDown={keepFocus}>
          <span className="spell-picture"><MenuIcon kind={levels.kind} /></span>
          <strong>{levels.name}</strong>
          <span className="spell-now">{levels.by === 'level' ? `Level ${levels.steps[levels.at].label}` : levels.steps[levels.at].label}<b data-dear={levels.steps[levels.at].tooDear}>{levels.cost}</b></span>
          <span className="spell-steps">
            {levels.steps.map((s, i) => (
              <button key={i} tabIndex={-1} aria-label={s.label} aria-current={i === levels.at} data-lit={levels.by === 'level' ? i <= levels.at : i === levels.at} data-dear={s.tooDear}
                onPointerEnter={(e) => e.pointerType === 'mouse' && bus.emit('ui:command', { type: 'level_hover', index: i })}
                onClick={() => bus.emit('ui:command', { type: 'level_pick', index: i })} />
            ))}
          </span>
        </div>
      )}
      {event && <div className="battle-event" role="status">{event.text}{event.read && <i>▼</i>}</div>}
      {note && !event && <div className="battle-note" role="status">{note.text}</div>}
      {loot && (
        <div className="loot-box" role="dialog" aria-label={`Steal from ${loot.name}`} onMouseDown={keepFocus}>
          <h2>Steal from {loot.name}</h2>
          {loot.choices.map((c, i) => (
            <button key={i} tabIndex={-1} data-now={i === loot.at} onPointerEnter={() => bus.emit('ui:command', { type: 'loot_hover', index: i })} onClick={() => bus.emit('ui:command', { type: 'loot_pick', index: i })}>
              <MenuIcon kind={c.kind} /><span>{c.name}</span><b data-odds={c.odds >= 75 ? 'good' : c.odds < 45 ? 'poor' : undefined}>{c.odds}%</b>
            </button>
          ))}
          <button className="loot-back" tabIndex={-1} onClick={() => bus.emit('ui:command', { type: 'loot_close' })}>Back</button>
        </div>
      )}
    </>
  );
}
