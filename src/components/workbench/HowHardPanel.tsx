import { useEffect, useRef, useState } from 'react';
import { heroesAt, playOnce, sumUp, verdict, type HowHard, type PlayedOnce } from '../../engine/difficulty';
import { battleProblems } from '../../engine/force';
import { useWorkbenchStore } from '../../store/workbenchStore';
import type { BattleMap } from '../../schemas/gameSchemas';
import { Face } from './CastPage';
import { Pick, Tip, toOptions } from './ui';

const TIMES = 20;
const LEVELS = [1, 3, 5, 10];

/** The game plays the battle by itself, many times, and says how it went. */
export function HowHardPanel({ battle }: { battle: BattleMap }) {
  const s = useWorkbenchStore();
  const heroes = s.characters.filter((c) => c.faction === 'player');
  const [ids, setIds] = useState(() => heroes.filter((c) => c.isLeader || c.joins === 'start').sort((a, b) => Number(b.isLeader) - Number(a.isLeader)).slice(0, battle.startSquares.length).map((c) => c.id));
  const [level, setLevel] = useState(1);
  const [at, setAt] = useState<number | null>(null);
  const [result, setResult] = useState<{ how: HowHard; of: unknown[] } | null>(null);
  const run = useRef(0);
  useEffect(() => () => { run.current += 1; }, []);
  const blocked = battleProblems(battle, s.characters, s.tiles).length > 0;
  const now = [battle, s.characters, s.disciplines, s.items, s.skills, s.tiles, s.aiProfiles, s.storyLinks, ids, level];
  const old = result && result.of.some((x, i) => x !== now[i]);
  const nameOf = (id: string) => s.characters.find((c) => c.id === id);

  const check = () => {
    const mine = ++run.current;
    const data = useWorkbenchStore.getState();
    const force = heroesAt(data, ids, level);
    const games: PlayedOnce[] = [];
    setAt(0);
    // One battle at a time, so the page never freezes.
    const next = () => {
      if (mine !== run.current) return;
      games.push(playOnce(data, battle, force));
      setAt(games.length);
      if (games.length < TIMES) { window.setTimeout(next); return; }
      setResult({ how: sumUp(games), of: now });
      setAt(null);
    };
    window.setTimeout(next);
  };
  const rest = heroes.filter((c) => !ids.includes(c.id));
  const line = (id: string, words: string) => { const c = nameOf(id); return c && <div className="held-by"><Face c={c} size={44} /><span>{c.name} {words}</span></div>; };
  const how = result?.how;
  return (
    <details open={result || at !== null ? true : undefined}>
      <summary>How hard is this battle?</summary>
      <div className="stack">
        <div className="with-tip"><h3>Who fights</h3><Tip>They bring the gear they start with. Press a hero to leave them out.</Tip></div>
        <div className="people">
          {ids.map((id) => { const c = nameOf(id); return c && <button key={id} disabled={at !== null} title={c.isLeader ? 'The leader always fights' : `Leave ${c.name} out`} onClick={() => !c.isLeader && setIds(ids.filter((x) => x !== id))}><Face c={c} size={48} /><span>{c.name}</span></button>; })}
        </div>
        {rest.length > 0 && ids.length < battle.startSquares.length && <Pick label="Bring someone else" value="" groups={[{ value: '', label: 'Choose a hero' }, ...toOptions(rest)]} onChange={(v) => v && setIds([...ids, v])} />}
        <div className="between"><strong>Heroes at level</strong><div className="switch" role="group" aria-label="Heroes at level">{LEVELS.map((n) => <button key={n} aria-pressed={n === level} disabled={at !== null} onClick={() => setLevel(n)}>{n}</button>)}</div></div>
        <button className="wb-btn wb-btn-primary" disabled={blocked || at !== null || !ids.length} onClick={check}>{at !== null ? `Playing ${Math.min(at + 1, TIMES)} of ${TIMES}…` : result ? 'Check again' : 'Check it'}</button>
        {how && at === null && (
          <div className="card stack" role="status">
            {old && <small>Something changed since this check.</small>}
            <div className="with-tip"><span className="verdict">{verdict(how)}</span><Tip>The game plays simply. A careful player does better than this.</Tip></div>
            <span>The game played it {how.played} times. The heroes won {how.won}.</span>
            <div className="meter"><i style={{ width: `${(how.won / how.played) * 100}%` }} /></div>
            {how.fallsMost && line(how.fallsMost.id, `falls most often, in ${how.fallsMost.times} of ${how.played}.`)}
            {how.harmsMost && line(how.harmsMost, 'does the most harm.')}
            {how.tooLong > 0 && <small>{how.tooLong} went on too long to finish. Can everyone reach each other?</small>}
          </div>
        )}
      </div>
    </details>
  );
}
