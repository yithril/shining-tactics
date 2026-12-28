import { useState } from 'react';
import { battleProblems } from '../../engine/force';
import { validateProjectIds } from '../../engine/idRegistry';
import { filterCampaignForRelease } from '../../engine/publish';
import { checkStory } from '../../engine/storyCheck';
import { brokenPointers, unmadeMaps } from '../../engine/uses';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { saveNow } from './autosave';
import { go } from './routes';
import { Heading, Pick, Tip } from './ui';

export function PublishView() {
  const s = useWorkbenchStore();
  const [building, setBuilding] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; summary: string; output: string } | null>(null);
  const shipped = new Set(filterCampaignForRelease(s.campaign, s.campaign.releaseScope).acts.map((a) => a.id));
  const shippedMaps = new Set(s.campaign.acts.filter((a) => shipped.has(a.id)).flatMap((a) => a.nodes.map((n) => n.refId)));
  const reports = checkStory(s);
  const problems = [
    ...brokenPointers(s),
    ...validateProjectIds(s).errors,
    ...s.battleMaps.filter((m) => shippedMaps.has(m.id)).flatMap((m) => battleProblems(m, s.characters, s.tiles).map((p) => `${m.name}: ${p}`)),
  ];
  const notes = unmadeMaps(s);

  const build = async () => {
    setBuilding(true);
    setResult(null);
    try {
      if (!(await saveNow())) throw new Error('Saving did not work, so nothing was built.');
      const res = await fetch('/api/workbench/build-game', { method: 'POST' });
      const json = (await res.json()) as { ok?: boolean; summary?: string; output?: string; error?: string };
      setResult({ ok: Boolean(res.ok && json.ok), summary: json.summary ?? json.error ?? '', output: json.output ?? '' });
    } catch (err) {
      setResult({ ok: false, summary: err instanceof Error ? err.message : 'The build did not start.', output: '' });
    } finally {
      setBuilding(false);
    }
  };

  return (
    <main className="narrow">
      <div className="row"><button className="wb-btn plain" onClick={() => go('story')}>‹ Story</button><h1>Publish</h1></div>
      <section className="wb-panel stack">
        <Heading tip="Follows the story from the start and finds where a player would get stuck.">Story check</Heading>
        <div className="steps">
          {reports.map((r) => (
            <div key={r.stop.id} className={`wb-subcard between ${r.problem ? 'warn' : ''}`}>
              <span>{r.stop.label} <small>{r.act.name.split(':')[0]}</small>{r.problem && <><br />{r.problem}</>}</span>
              {r.problem
                ? <button className="wb-btn wb-btn-primary" onClick={() => go(r.flag ? `library/moments/${r.flag}` : 'story')}>Fix it</button>
                : <span className={`wb-badge ${r.reached ? 'wb-badge-ready' : ''}`}>{r.reached ? 'Reached' : 'After that'}</span>}
            </div>
          ))}
        </div>
        {problems.map((p) => <div key={p} className="wb-subcard warn">{p}</div>)}
        {notes.length > 0 && <details><summary>Still to make ({notes.length})</summary>{notes.map((n) => <div key={n}><small>{n}</small></div>)}</details>}
      </section>
      <section className="wb-panel stack">
        <Heading tip="Mark an act as finished in the Story, under Act name and status.">What goes in</Heading>
        <Pick
          label="Publish"
          value={s.campaign.releaseScope}
          groups={[{ value: 'act1_demo', label: 'A demo: the first finished act' }, { value: 'full_ready', label: 'Every finished act' }]}
          onChange={(v) => s.setCampaign((c) => ({ ...c, releaseScope: v as typeof c.releaseScope }))}
        />
        {s.campaign.acts.map((a) => <div key={a.id} className="between"><span>{a.name}</span><span className={`wb-badge ${shipped.has(a.id) ? 'wb-badge-ready' : 'wb-badge-draft'}`}>{shipped.has(a.id) ? 'Included' : 'Left out'}</span></div>)}
      </section>
      <div className="row">
        <button className="wb-btn wb-btn-primary" disabled={building} onClick={() => void build()}>{building ? 'Building…' : 'Build the game'}</button>
        <Tip>Saves your changes, checks everything, then makes the game in the "dist" folder. GitHub Pages builds it by itself when you push to main. For Cloudflare Pages use the command npm run build:game and the folder dist. For itch.io run npm run zip:itch and upload the zip it makes.</Tip>
      </div>
      {result && (
        <div className={`wb-subcard ${result.ok ? '' : 'warn'}`} role="status">
          <strong>{result.ok ? 'The game is built.' : 'The build stopped.'}</strong>
          <div><small>{result.summary}</small></div>
          {result.output && <details><summary>Details</summary><pre>{result.output}</pre></details>}
        </div>
      )}
    </main>
  );
}
