import type { GameData } from './data';
import type { StoryLink } from './schemas/gameSchemas';

/** The first battle and nothing else: title, storyteller, battle, "thanks for playing". */
const BATTLE = 'ch1_frozen_bridge';
/** A few more goblins, so all six heroes have something to do. */
const MORE = [{ characterId: 'goblin_raider', col: 9, row: 4 }, { characterId: 'goblin_raider', col: 11, row: 2 }, { characterId: 'goblin_raider', col: 12, row: 3 }];
export const DEMO_PICTURE = 'storyteller_library';

const tells = (id: string, link: Pick<StoryLink, 'when' | 'target'>, lines: string[]): StoryLink => ({
  id,
  mapId: '',
  ...link,
  steps: lines.map((text) => ({ do: 'say', who: 'storyteller', text })),
});

/** Cuts the game down to the demo. The real story in the Workbench is not touched. */
export function demoData(data: GameData): GameData {
  return {
    ...data,
    // No town to go back to, so there is no way to leave the battle halfway.
    townMaps: [],
    skills: data.skills.filter((s) => !s.effects.includes('egress')),
    battleMaps: data.battleMaps.filter((b) => b.id === BATTLE).map((b) => ({ ...b, exitSquare: undefined, placements: [...b.placements, ...MORE] })),
    campaign: {
      ...data.campaign,
      storyteller: { ...data.campaign.storyteller, assetId: DEMO_PICTURE },
      acts: [{
        id: 'demo',
        name: 'Demo',
        releaseStatus: 'ready',
        nodes: [
          { id: 'demo_opening', kind: 'cutscene', label: 'Opening', refId: 'demo_opening' },
          { id: 'demo_battle', kind: 'battle', label: 'Battle', refId: BATTLE },
          { id: 'demo_won', kind: 'ending', label: 'Won', refId: 'demo_won' },
        ],
      }],
    },
    storyLinks: [
      ...data.storyLinks.filter((l) => l.mapId === BATTLE),
      tells('demo_opening', { when: 'stop', target: 'demo_opening' }, [
        'Oh! A visitor. Shall I tell you a story?',
        'It begins at an old bridge, on a cold morning.',
        'General Varn and his goblins are waiting on the far side...',
      ]),
      tells('demo_won', { when: 'stop', target: 'demo_won' }, [
        'You did it! Amos and his friends crossed the bridge.',
        'That is as far as this story goes, for now.',
        'Thanks for playing!',
      ]),
      tells('demo_lost', { when: 'lost' }, [
        'Oh no... Varn held the bridge this time.',
        'But a good story can always be told again.',
        'Thanks for playing!',
      ]),
    ],
  };
}
