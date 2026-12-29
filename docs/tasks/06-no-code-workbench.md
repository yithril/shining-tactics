# Phase 06 — Make the Whole Game Without Code

**Goal:** what you make in the Workbench is what the game plays. If a screen lets you change something, the game has to use it.

Worked top to bottom: each step uses the one before it. A box is only ticked once it has been tried in the running Workbench or covered by a test.

## Step 0 · Agree on the screens
- [x] First mock-ups: seven steps that stay down the left side
- [x] Second mock-ups: many towns, heroes, spells and items, and the story glue
- [x] Decided: the Force picked at HQ is who fights
- [x] Decided: each hero has their own gear, and the player manages it
- [x] Decided: the fairy appears at the opening, between acts, when the player loses, and at the end
- [x] Decided: explanations go in hover tips, not on the screen

## Game style (after the shared pieces, before making any characters)
- [x] Decided: 64×64 tiles and heroes, for more detail
- [x] Game style screen: one palette, one master picture, outline, light and angle, with a lock
- [x] Prompt built in three parts: locked game style, locked rules for that kind of art, then your words
- [x] Every kind of art gets the same game style (today tiles skip it and ask for flat colours)
- [ ] Tiles made at 64: written and covered by a test, not yet tried with the real PixelLab
- [ ] Palette and master picture sent with every request: covered by a test, not yet tried with the real PixelLab
- [x] Warn when typed words fight the game style
- [x] Side-by-side check against approved art before approving
- [x] Mark each picture with the style version it was made with
- [x] Moving tiles made in code: water, sway, flicker, sparkle, with an off switch

## Shared pieces (built once, used on every screen)
- [x] Searchable list in folding groups on the left, one form with tabs on the right
- [x] On map screens the list folds into a menu at the top
- [x] Scene builder: steps in order (say, give item, join, story moment, go to map, start battle, title card, save, music, enemy arrives)
- [x] Links: when this happens, only if, then do these steps
- [x] Links can start from: talk, step on a square, look, enter a map, open a chest, push a crate, use an item, win or lose a battle
- [x] Scenes can move, show or hide things on the map
- [x] Test chain works in the real game: talk to the mermaid, stone moves, enter the cave, battle 5, back to the cove
- [x] Hover tips that also work by keyboard and touch
- [x] Story moments: each shows what switches it on and what it opens

## Step 1 · Towns
- [x] The game loads painted towns instead of a built-in Oakhaven
- [x] Oakhaven's people, chest, crates and signs live in its map file
- [x] Place people, chests, crates, switches and signs from one tab; click one to edit it
- [x] Write what a person says (3 lines × 34 letters), and what they say later in the story
- [x] People can open the shop or the save menu
- [x] Chests give the gold and items you choose
- [x] Doors lead to any map, put you on the right square, and can be locked by a story flag
- [x] A new town can be made, played, saved and reloaded
- [x] The HQ hall uses its painted floor and doors

## Step 2 · Campaign order
- [x] New Journey starts at the first stop in the campaign
- [x] Winning a battle leads to the next stop
- [x] Each battle sets its own "won" story flag, so it can unlock doors
- [x] The published game plays any battle, not just Chapter 1
- [x] Reorder, rename and add acts and stops, laid out top to bottom
- [x] Choose what lets the player move on from each stop
- [x] Act change: storyteller scene, offer to save, next act's title, next act's first stop
- [x] Choose which character is the storyteller (art comes later)
- [x] Publish follows the story and points out where a player would get stuck
- [x] Release scope on the Publish screen decides what is built
- [ ] Maps from unfinished acts stay out of the published game: they are closed to the player, but their data is still inside the files

## Step 3 · Story and battle events
- [x] Battle event editor: when it happens, who speaks, what they say
- [x] Every line of a battle scene is shown, not only the first
- [x] Reinforcements and story flags from battle events
- [x] Choose how a battle is won or lost
- [x] Recruit editor: who can join, how, and what they say
- [x] The Force you pick at HQ is who fights (today each battle map lists its own fighters)

## Step 4 · Enemy behaviour
- [x] Aggression, heal and guard-distance sliders change how enemies act
- [x] Behaviours you create work, not only the four built-in ones

## Step 5 · Smaller gaps
- [x] Edit every part of an item, not only its price
- [x] The player equips each hero, and gear changes their stats in battle (today it only sits in the bag)
- [x] Delete characters, spells and items safely
- [x] Put several copies of one enemy on a map
- [x] Choose among all of a caster's spells in battle
- [x] Choose where the battle map's exit square is, or have none

## Found along the way, not done yet
- [x] Herbs bought in the shop add to the herbs used in battle (every hero also has 2 of their own; change it in Library, Pace)
- [x] Levels gained in a battle carry over to the next one
- [x] Each shop sells its own items
- [ ] More kinds of ground on the world map (today five)
- [ ] The battle music choice is saved
- [ ] Listen to the combat sounds and adjust them
- [x] Battle text like Shining Force: one line at a time, typed out, and each stays long enough to read
- [x] Talk in towns and scenes types out at the same steady pace
- [x] Slower, more deliberate walking in towns, HQ, battles and the world map
- [x] Walking pictures: left foot, standing, right foot, for front, side and back; also used for stepping in place
- [x] Battle pictures drawn for the diagonal: heroes near right from behind, enemies far left from the front
- [x] Heroes drawn with empty hands; the equipped weapon is its own picture, placed at a hand mark in every battle pose
- [x] Each weapon says how it is used (swing, thrust, bow, bare hands), which picks the attack motion
- [x] A casting motion for each caster, with the weapon hand staying out of the way
- [x] Battle text order: who attacks or casts what, then the damage or healing, then who was defeated
- [x] Spells say it in a full sentence
- [x] Experience, gold and level-up lines after a fight

## Making heroes
Until a picture is made, the game uses simple stand-in drawings in the same poses.
- [x] Pictures tab: portrait, full body front and back, map pictures, battle poses, other ways to attack; each made from the ones before it
- [x] Use your own sheet at any step, with its shape checked and a guide to draw over
- [x] A request that fails partway keeps the finished parts
- [x] Drag the hand marks and turn the weapon in every pose
- [x] Promotions tab: up to three per hero, with new colors, one extra, or a whole new look
- [x] The player picks one promotion at HQ, and it is final
- [x] Heroes get two classes; the third comes from promotion
- [x] Pace and levels: walking speed, text speed, promotion level
- [ ] To confirm: armor changes numbers only; the outfit is part of the hero's pictures
- [x] One real hero (Kael) made start to finish with PixelLab
- [x] One click makes everything after the portrait, checks it, and remakes a sheet that is plainly wrong
- [x] Always unarmed, front always straight on, no horse unless the hero was drawn with one
- [x] Finished pictures can be locked; a one-click hero locks itself
- [x] Weapons sit in the hand: hands are found by PixelLab, and fingers close over the handle
- [x] Shields show on the other arm (not with a bow)
- [ ] "Fix a spot" brush for small mistakes in a picture
- [x] New portraits copy how the heroes' portraits are painted, bright and in full colour (covered by a test, not yet tried with the real PixelLab)
- [ ] Not tried for real yet: enemies start to finish, bow and bare-hand sheets, promotion pictures

## Built around the map

- [x] Opens on the last map worked on: maps on the left, map in the middle, tiles on the right
- [x] Pencil, Box and Fill; right click copies a tile
- [x] Towns and battles can be made bigger or smaller, and play scrolls on big ones
- [x] Tiles, monsters and items are made from the map, then you land back on the same square
- [x] Tile colors can be changed on the map
- [x] Two layers: trees and rocks stand on any ground, and Erase takes only them away
- [x] Tile sets, one shown at a time; each map remembers its own, and search looks through all
- [x] Villagers belong to their town; heroes and monsters have their own searchable lists
- [x] Shopkeepers have their own stock
- [x] Heroes can stand in a town without being in a battle
- [x] Each battle shows how it starts: talking, a square, arriving, looking, a door, or the story
- [x] Each battle shows what winning does: how to win, the map and square they go to, what people say afterwards
- [ ] Not tried for real yet: new tiles, monsters and villagers drawn by PixelLab from the map
- [x] Edges draw themselves where grass, paths and water meet; each tile says how its edges behave
- [x] Stamps: save a house and place it whole
- [x] Copy a villager, or start from a ready-made one
- [x] Battle difficulty check at a chosen hero level
- [x] Classes and items as easy to make as in RPG Maker
- [x] Cut the green out from behind the portraits
- [x] Fight backgrounds: each tile gives its own, landmarks on a battle map take over nearby, and each can be drawn or uploaded
- [x] Where each spell appears: hand, above the head, ground or sky; a hero can have their own spot
- [x] Signature moves: described in words, two tries to watch in a fight, bad pictures left out, used on critical hits, always, or for one spell
- [x] Creatures: drawn with their own kind of body, nothing put in their hands
- [x] How they fight: leap, swoop, glide, charge or stay put; slash, claw, bite, slap or sting; flyers float
- [x] Any moment of a fight can have its own pictures: resting, attacking, casting, getting hurt, falling
- [ ] Try a signature move with a real PixelLab key: Kael spinning with the spear; a creature, and wings that flap at rest
- [ ] Try drawing a fight background with a real PixelLab key

## Things on monsters, stealing and sounds

- [x] Each monster on a battle map can hold a weapon and carry things; one button gives the same to its whole kind
- [x] Steal is a skill, learned by the Thief class; the player sees the chance and picks what to go for
- [x] Each carried thing: how hard it is to steal, and whether it is dropped when beaten
- [x] One-of-a-kind items: never sold, never found twice, never missed for good, and the item page shows where the player gets it
- [x] A song for one map, chosen or added without leaving it
- [x] Starter sounds (free, public domain), and a Sounds page to change each one
- [x] Sharp battle menu icons and lettering
- [ ] Try making a sound with a real PixelLab key
- [ ] Listen to the starter sounds and swap the ones that do not fit

## Falling, wisps and priests

- [x] After healing, the fight goes back to the healer, who gains experience
- [x] A press rushes the movement in a fight, not only the words
- [x] Ice that melts drops whoever is on it into the water, unhurt; climbing out takes their whole turn
- [x] A bridge over a pit that gives way defeats whoever is on it; flyers do not care
- [x] A warning before stopping on ground that is about to give way
- [x] Fallen heroes keep their place in the Force, stay out of battle, and float at HQ as a wisp in their own color
- [x] Priests in towns and at HQ bring them back for gold; the price for each level is in the Library, Pace
- [x] Losing the leader is game over and costs half the gold
- [x] Spells can do several things in one cast, and can say how long changed ground lasts
- [x] Fire Bolt melts ice and Rock Slide bridges pits; mages learn them at levels 5 and 7
- [ ] Each spell picks its own look, so fire looks like fire (today only ice has its own)
- [ ] River currents, for a map of their own
