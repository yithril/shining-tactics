import { useMemo, useState, type ReactNode } from 'react';
import { StoryStage } from '../play/SceneOverlay';
import { UiStyleKitView } from '../UiStyleKitView';
import { useWorkbenchStore } from '../../store/workbenchStore';
import { KeptPictures, MakeScreen, StyleScreen } from './AssetStudio';
import { TimingPage } from './BattleStage';
import { MusicStudio } from './MusicStudio';
import { go } from './routes';
import { Sounds } from './Sounds';
import { Behaviour, Classes, Items, Pace, Spells, Tiles } from './RulesEditor';
import { Moments, StoryScene } from './StoryStops';
import { PicturePick, TextField } from './ui';

import roadmapMd from '../../../docs/tasks/00-roadmap.md?raw';
import phase1Md from '../../../docs/tasks/01-scaffold-and-schemas.md?raw';
import phase2Md from '../../../docs/tasks/02-vertical-slice-battle.md?raw';
import phase3Md from '../../../docs/tasks/03-towns-hq-and-saves.md?raw';
import phase4Md from '../../../docs/tasks/04-minimalist-workbench.md?raw';
import phase5Md from '../../../docs/tasks/05-publish-pipeline.md?raw';
import phase6Md from '../../../docs/tasks/06-no-code-workbench.md?raw';

const DOCS = [
  { id: '06', title: 'No-code Workbench', content: phase6Md }, { id: '00', title: 'Roadmap', content: roadmapMd }, { id: '01', title: 'Scaffold', content: phase1Md },
  { id: '02', title: 'First battle', content: phase2Md }, { id: '03', title: 'Towns and saves', content: phase3Md }, { id: '04', title: 'First Workbench', content: phase4Md }, { id: '05', title: 'Publishing', content: phase5Md },
];

const SHELVES = [
  ['items', 'Items'], ['spells', 'Spells'], ['classes', 'Classes'], ['tiles', 'Tiles'], ['music', 'Music'], ['sounds', 'Sounds'], ['pictures', 'Pictures'],
  ['behaviour', 'How monsters act'], ['moments', 'Story moments'], ['storyteller', 'Storyteller'], ['style', 'Art style'], ['pace', 'Pace'], ['timing', 'Battle timing'], ['kit', 'Game screens'], ['progress', 'Progress'],
] as const;
/** The rest is set once, or already right. */
const EVERYDAY = 7;

/** Everything the game is made of, each on its own shelf. */
export function Library({ shelf = 'items', id, configured }: { shelf?: string; id?: string; configured: boolean | null }) {
  const pages: Record<string, () => ReactNode> = {
    items: () => <Items key={id} id={id} />, spells: () => <Spells key={id} id={id} />, classes: () => <Classes key={id} id={id} />, tiles: () => <Tiles key={id} id={id} />,
    behaviour: () => <Behaviour key={id} id={id} />, music: () => <MusicStudio />, sounds: () => <Sounds />, moments: () => <Moments momentId={id} />, storyteller: () => <Storyteller />,
    style: () => <StyleScreen />, pace: () => <Pace />, timing: () => <TimingPage />, kit: () => <UiStyleKitView />, progress: () => <Progress />,
    pictures: () => <Pictures configured={configured} />,
  };
  const at = SHELVES.find(([k]) => k === shelf) ?? SHELVES[0];
  const shelfButton = ([k, label]: (typeof SHELVES)[number]) => <button key={k} aria-current={k === at[0] ? 'page' : undefined} onClick={() => go(`library/${k}`)}>{label}</button>;
  return (
    <main className="library">
      <nav aria-label="Library">
        {SHELVES.slice(0, EVERYDAY).map(shelfButton)}
        <details open={SHELVES.indexOf(at) >= EVERYDAY || undefined}><summary>Settings and more</summary>{SHELVES.slice(EVERYDAY).map(shelfButton)}</details>
      </nav>
      <section className="stack"><h1>{at[1]}</h1>{pages[at[0]]()}</section>
    </main>
  );
}

function Pictures({ configured }: { configured: boolean | null }) {
  const [make, setMake] = useState(false);
  return (
    <>
      <div className="switch" role="group" aria-label="Pictures"><button aria-pressed={!make} onClick={() => setMake(false)}>Kept</button><button aria-pressed={make} onClick={() => setMake(true)}>Make one</button></div>
      {make ? <MakeScreen configured={configured} /> : <KeptPictures />}
    </>
  );
}

function Storyteller() {
  const s = useWorkbenchStore();
  const { storyteller } = s.campaign;
  const set = (p: Partial<typeof storyteller>) => s.setCampaign((c) => ({ ...c, storyteller: { ...c.storyteller, ...p } }));
  return (
    <div className="stack page">
      <div className="play-frame" style={{ maxWidth: 480 }}><StoryStage picture={s.approvedAssets.find((a) => a.id === storyteller.assetId)?.file} /></div>
      <TextField label="Name" needed value={storyteller.name} onCommit={(name) => set({ name })} />
      <div className="row">
        <PicturePick label="Story picture" kinds={['scenes', 'characters', 'portraits']} value={storyteller.assetId} onChange={(assetId) => set({ assetId })} />
        <PicturePick label="Face when talking" kinds={['portraits']} value={storyteller.portraitAssetId} onChange={(portraitAssetId) => set({ portraitAssetId })} />
      </div>
      <h2>When the player loses a battle</h2>
      <StoryScene when="lost" name="any_battle_lost" />
      <h2>When the story is finished</h2>
      <StoryScene when="finished" name="story_finished" />
    </div>
  );
}

function Progress() {
  const [docId, setDocId] = useState('06');
  const docs = useMemo(() => DOCS.map((d) => ({ ...d, done: (d.content.match(/^- \[x\]/gm) ?? []).length, total: (d.content.match(/^- \[[ x]\]/gm) ?? []).length })), []);
  return (
    <>
      <div className="row">{docs.map((d) => <button key={d.id} className="wb-btn" aria-pressed={d.id === docId} onClick={() => setDocId(d.id)}>{d.title}{d.total > 0 && ` ${d.done}/${d.total}`}</button>)}</div>
      <pre className="doc">{docs.find((d) => d.id === docId)!.content}</pre>
    </>
  );
}
