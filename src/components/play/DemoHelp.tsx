import { useEffect, useState, type ReactNode } from 'react';
import type { GameEventBus, GameEvents } from '../../engine/events';

/** What to do at each moment of a turn. Nothing is said while others are busy. */
const NOW: Record<GameEvents['battle:phase'], string> = {
  move: 'Your turn! Walk anywhere on the pale squares, then press Enter to open the menu.',
  menu: 'Pick what to do with the arrow keys, then press Enter. Stay ends the turn.',
  level: 'Pick how strong the spell should be, then press Enter.',
  attack: 'Pick who to attack with the arrow keys, then press Enter.',
  skill: 'Pick a target with the arrow keys, then press Enter.',
  loot: 'Pick what to go for, then press Enter.',
  busy: '',
};

const Key = ({ keys, children }: { keys: string[]; children: ReactNode }) => (
  <span className="demo-key">{keys.map((k) => <kbd key={k}>{k}</kbd>)}{children}</span>
);

/** The basics of play, under the picture. */
export function DemoHelp({ bus, inBattle, talking, muted, onSound }: { bus: GameEventBus; inBattle: boolean; talking: boolean; muted: boolean; onSound: () => void }) {
  const [phase, setPhase] = useState<GameEvents['battle:phase']>('busy');
  useEffect(() => {
    bus.on('battle:phase', setPhase);
    return () => bus.off('battle:phase', setPhase);
  }, [bus]);
  const tip = talking ? 'Press Enter or click to read on.' : inBattle ? NOW[phase] : '';
  return (
    <div className="demo-help wb-retro-box" onMouseDown={(e) => e.preventDefault() /* Keeps the keyboard with the game, so Enter or Space does not press a button here again. */}>
      {(inBattle || talking) && <p>{tip}</p>}
      <div>
        <Key keys={['←', '↑', '↓', '→']}>Move and pick</Key>
        <Key keys={['Enter', 'Space']}>Choose</Key>
        <Key keys={['Esc']}>Go back</Key>
        <span className="demo-key">Or use the mouse</span>
        {inBattle && <button onClick={() => bus.emit('ui:command', { type: 'undo_move' })}>Back</button>}
        <button aria-pressed={!muted} onClick={onSound}>Sound: {muted ? 'off' : 'on'}</button>
      </div>
    </div>
  );
}
