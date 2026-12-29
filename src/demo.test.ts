import { describe, expect, it } from 'vitest';
import { loadValidatedGameData } from './data';
import { demoData } from './demo';
import { createInitialEconomyState, packOf } from './engine/economy';
import { GameSession } from './engine/gameSession';

const talk = (s: GameSession) => {
  const lines: string[] = [];
  while (s.overlay) {
    if (s.overlay.kind === 'say') lines.push(s.overlay.text);
    s.advance();
  }
  return lines;
};

describe('the demo', () => {
  it.each(['victory', 'defeat'] as const)('goes from the storyteller to the battle, says thanks after a %s, and returns to the title', (outcome) => {
    const s = new GameSession(demoData(loadValidatedGameData()));
    for (let again = 0; again < 2; again++) {
      s.startStory();
      expect(s.view).toBe('stage');
      expect(talk(s).length).toBeGreaterThan(0);
      expect(s.view).toBe('battle');
      s.battle!.outcome = outcome;
      s.battleOver();
      expect(talk(s).at(-1)).toBe('Thanks for playing!');
      expect(s.view).toBe('title');
    }
  });

  it('has no way to leave the battle early', () => {
    const s = new GameSession(demoData(loadValidatedGameData()));
    s.startStory();
    talk(s);
    expect(s.battle!.map.exitSquare).toBeUndefined();
    expect([...s.battle!.skillRegistry.values()].some((k) => k.effects.includes('egress'))).toBe(false);
  });
});

describe('starting things', () => {
  it('are carried by the hero they were given to', () => {
    const data = loadValidatedGameData();
    const kael = { ...data.characters.find((c) => c.isLeader)!, id: 'packed', gear: { itemIds: [data.items.find((i) => i.kind === 'consumable')!.id] } };
    expect(packOf(createInitialEconomyState(data.items, [kael]), 'packed').map((i) => i.itemId)).toEqual(kael.gear.itemIds);
  });
});
