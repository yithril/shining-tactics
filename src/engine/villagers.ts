import { mapSteps, startsFight } from './storyEngine';
import type { ItemDef, SceneStep, StoryLink, TownThing } from '../schemas/gameSchemas';

export interface ReadyVillager { name: string; color: string; accent: string; artWords: string; says: string; shop?: boolean; priest?: boolean }

/** People every village needs, ready to stand somewhere and be changed. */
export const READY: ReadyVillager[] = [
  { name: 'Shopkeeper', color: '#b0523a', accent: '#f0a04d', artWords: 'A cheerful shopkeeper with rolled-up sleeves and a leather apron', says: 'Welcome! Take a look at what I have.', shop: true },
  { name: 'Guard', color: '#3d4860', accent: '#8d9cb8', artWords: 'A town guard in a simple helmet and a chain shirt', says: 'Keep your weapons away inside the walls.' },
  { name: 'Farmer', color: '#80663a', accent: '#5fbf6a', artWords: 'A sunburned farmer in a straw hat and muddy boots', says: 'The soil has been hard this year.' },
  { name: 'Priest', color: '#e8e6f0', accent: '#f0c44d', artWords: 'A calm priest in white robes with gold trim', says: 'May the light watch over your road.', priest: true },
  { name: 'Child', color: '#2759c4', accent: '#ffd95e', artWords: 'A small child in a patched blue tunic, full of energy', says: 'Are you a real hero?' },
  { name: 'Elder', color: '#6a5a8c', accent: '#dfe5f5', artWords: 'A very old village elder with a long white beard and a walking stick', says: 'I remember when this place was only fields.' },
];

/** A few cheap things to start a shop with. */
export const firstStock = (items: readonly ItemDef[]) => items.filter((i) => i.kind !== 'story').sort((a, b) => a.buyPrice - b.buyPrice).slice(0, 4).map((i) => i.id);

/** What someone says, for a copy of them. Starting a battle is never copied. */
export function copyTalk(links: readonly StoryLink[], from: TownThing, to: { id: string; mapId: string }): Array<Omit<StoryLink, 'id'>> {
  const swap = (s: SceneStep): SceneStep => {
    if ((s.do === 'say' || s.do === 'ask') && s.who === from.id) return { ...s, who: to.id };
    if (s.do === 'move' && s.thingId === from.id) return { ...s, thingId: to.id };
    return s;
  };
  return links
    .filter((l) => l.when === 'talk' && l.target === from.id && !startsFight(l))
    .map(({ id: _old, ...l }) => ({ ...l, mapId: to.mapId, target: to.id, steps: mapSteps(l.steps, swap) }));
}
