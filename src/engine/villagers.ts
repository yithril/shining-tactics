import { mapSteps, startsFight } from './storyEngine';
import type { ItemDef, SceneStep, StoryLink, TownThing } from '../schemas/gameSchemas';

export interface ReadyVillager { name: string; color: string; accent: string; artWords: string; says: string; shop?: boolean; priest?: boolean; assetId?: string; sleepAssetId?: string; portraitAssetId?: string; wander?: number }

/** People every village needs, ready to stand somewhere and be changed. */
export const READY: ReadyVillager[] = [
  { name: 'Shopkeeper', color: '#b0523a', accent: '#f0a04d', artWords: 'A cheerful shopkeeper with rolled-up sleeves and a leather apron', says: 'Welcome! Take a look at what I have.', shop: true },
  { name: 'Guard', color: '#3d4860', accent: '#8d9cb8', artWords: 'A town guard in a simple helmet and a chain shirt', says: 'Keep your weapons away inside the walls.' },
  { name: 'Farmer', color: '#80663a', accent: '#5fbf6a', artWords: 'A sunburned farmer in a straw hat and muddy boots', says: 'The soil has been hard this year.' },
  { name: 'Priest', color: '#e8e6f0', accent: '#f0c44d', artWords: 'A calm priest in white robes with gold trim', says: 'May the light watch over your road.', priest: true },
  { name: 'Child', color: '#2759c4', accent: '#ffd95e', artWords: 'A small child in a patched blue tunic, full of energy', says: 'Are you a real hero?' },
  { name: 'Elder', color: '#6a5a8c', accent: '#dfe5f5', artWords: 'A very old village elder with a long white beard and a walking stick', says: 'I remember when this place was only fields.' },
];

/** The people of the mouse village, already drawn. */
export const MICE: ReadyVillager[] = [
  { name: 'Village Elder', color: '#1f5c32', accent: '#f0c44d', assetId: 'villager_mouse_elder', sleepAssetId: 'villager_mouse_elder_sleep', portraitAssetId: 'portrait_mouse_elder', artWords: 'A very old mouse man with silver-white fur, a long white beard, white bushy eyebrows and small round spectacles, in a long dark green robe with golden wheat embroidery on the wide collar and a grey knitted shawl, leaning on a short wooden walking stick', says: 'Ah, Amos. Come in, child. Sit with an old mouse a while.' },
  { name: 'Best Friend', color: '#c48b52', accent: '#1f9993', assetId: 'villager_mouse_friend', sleepAssetId: 'villager_mouse_friend_sleep', portraitAssetId: 'portrait_mouse_friend', shop: true, artWords: 'A cheerful young mouse man with golden-brown fur and messy blond hair under a floppy green hat with a feather, an open mustard yellow vest over a white shirt with rolled-up sleeves, a teal neckerchief, brown trousers, a coin purse at the belt and a big brown backpack with a bedroll', says: 'Amos! Perfect timing. Have I got a deal for you!' },
  { name: 'Baker', color: '#e58a92', accent: '#f4f7ff', assetId: 'villager_mouse_baker', sleepAssetId: 'villager_mouse_baker_sleep', wander: 1, artWords: 'A plump, rosy baker woman with cream-coloured fur, a white puffy baker cap, a pink dress with rolled sleeves and a big white apron dusted with flour', says: 'Mind the tray, dear, it is hot! The seed buns are fresh.' },
  { name: 'Farmer', color: '#9e6a3b', accent: '#f0c44d', assetId: 'villager_mouse_farmer', sleepAssetId: 'villager_mouse_farmer_sleep', wander: 4, artWords: 'A sturdy farmer man with dark brown fur, a wide straw hat with the ears poking through, brown dungarees over a faded yellow shirt and muddy boots', says: 'Rain by evening. My whiskers never lie.' },
  { name: 'Blacksmith', color: '#3a435c', accent: '#c4512d', assetId: 'villager_mouse_smith', sleepAssetId: 'villager_mouse_smith_sleep', wander: 1, artWords: 'A big, broad-shouldered blacksmith man with charcoal-grey fur, a short black beard, a rust-red shirt with torn-off sleeves, a heavy dark leather apron and thick gloves', says: 'Bring me your blade, Amos. I can hear it is dull from here.' },
  { name: 'Weaver', color: '#5a3ec8', accent: '#ff7eb6', assetId: 'villager_mouse_weaver', sleepAssetId: 'villager_mouse_weaver_sleep', wander: 2, artWords: 'A graceful young weaver woman with light grey fur, long auburn hair in one thick braid over the shoulder with a blue ribbon, a long violet dress and a colourful striped shawl', says: 'I used the last of the blue wool on your tunic. Take care of it.' },
  { name: 'Granny', color: '#8c3350', accent: '#a8b4cc', assetId: 'villager_mouse_granny', sleepAssetId: 'villager_mouse_granny_sleep', wander: 2, artWords: 'A tiny bent old grandmother with pale grey fur, white hair in a bun under a dark red flowered headscarf, a long plum-coloured skirt, a cream knitted cardigan and a basket on one arm', says: 'You are too thin! Come by later, there is soup.' },
  { name: 'Boy', color: '#2759c4', accent: '#c92e3a', assetId: 'villager_mouse_boy', sleepAssetId: 'villager_mouse_boy_sleep', wander: 4, artWords: 'A lively little boy with brown fur, a tuft of messy hair, a too big blue patched tunic with a rope belt, bare feet and an old red cloth tied around the shoulders as a pretend hero cape', says: 'I am Amos the brave! Oh. Hi, Amos.' },
  { name: 'Girl', color: '#ffe875', accent: '#c92e3a', assetId: 'villager_mouse_girl', sleepAssetId: 'villager_mouse_girl_sleep', wander: 4, artWords: 'A cheeky little girl with white fur, two short blond pigtails tied with red ribbons, a sunny yellow dress with a white collar and little brown shoes', says: 'Catch me if you can! You are too slow!' },
  { name: 'Little One', color: '#4ba858', accent: '#f2c39e', assetId: 'villager_mouse_tot', sleepAssetId: 'villager_mouse_tot_sleep', wander: 1, artWords: 'A very small shy toddler with soft beige fur, enormous ears, a green hooded romper with the ears poking out, hugging a tiny stuffed cat toy to the chest', says: '...squeak.' },
  { name: 'Innkeeper', color: '#8c3350', accent: '#f4f7ff', assetId: 'villager_mouse_innkeeper', sleepAssetId: 'villager_mouse_innkeeper_sleep', wander: 1, artWords: 'A round jolly innkeeper man with reddish-brown fur, a curly brown moustache, a wine-red waistcoat over a white shirt, a white towel over one shoulder and dark trousers', says: 'A bed, a bowl of stew, and no questions. That is my motto.' },
  { name: 'Fisherman', color: '#2759c4', accent: '#f0c44d', assetId: 'villager_mouse_fisher', sleepAssetId: 'villager_mouse_fisher_sleep', artWords: 'A thin weathered old fisherman man with sandy grey fur, a short scruffy white beard, a dark blue knitted cap, a yellow oilskin coat and tall brown boots', says: 'Shh. You will scare the big one away.' },
  { name: 'Herbalist', color: '#1f9993', accent: '#4ba858', assetId: 'villager_mouse_herbalist', sleepAssetId: 'villager_mouse_herbalist_sleep', wander: 2, artWords: 'A calm middle-aged herbalist woman with soft dark brown fur, black hair in a loose bun with small white flowers in it, a long teal dress, a moss green apron with pockets full of herbs', says: 'Chew this if your head aches. No, do not swallow it.' },
  { name: 'Young Mother', color: '#f0a04d', accent: '#f4f7ff', assetId: 'villager_mouse_mother', sleepAssetId: 'villager_mouse_mother_sleep', wander: 1, artWords: 'A gentle young mother woman with honey-coloured fur, chestnut brown hair tied back with a white kerchief, a long soft orange dress, holding a tiny baby mouse wrapped in a white blanket in her arms', says: 'Softly, please. The little one only just fell asleep.' },
  { name: 'Bookworm', color: '#5a3ec8', accent: '#c92e3a', assetId: 'villager_mouse_scholar', sleepAssetId: 'villager_mouse_scholar_sleep', wander: 2, artWords: 'A clever little girl with dark grey fur, short straight black hair, big round glasses, a purple pinafore dress over a white blouse, holding a big red book against her chest', says: 'Did you know there are lands past the mountains? It says so right here.' },
];

/** A few cheap things to start a shop with. */
export const firstStock = (items: readonly ItemDef[]) => items.filter((i) => i.kind !== 'story').sort((a, b) => a.buyPrice - b.buyPrice).slice(0, 4).map((i) => i.id);

/** What someone says, for a copy of them. Starting a battle is never copied. */
export function copyTalk(links: readonly StoryLink[], from: TownThing, to: { id: string; mapId: string }): Array<Omit<StoryLink, 'id'>> {
  const swap = (s: SceneStep): SceneStep => {
    if ((s.do === 'say' || s.do === 'ask' || s.do === 'emote') && s.who === from.id) return { ...s, who: to.id };
    if (s.do === 'sleep' && s.who === from.id) return { ...s, who: to.id, mapId: to.mapId };
    if (s.do === 'move' && s.thingId === from.id) return { ...s, thingId: to.id };
    return s;
  };
  return links
    .filter((l) => l.when === 'talk' && l.target === from.id && !startsFight(l))
    .map(({ id: _old, ...l }) => ({ ...l, mapId: to.mapId, target: to.id, steps: mapSteps(l.steps, swap) }));
}
