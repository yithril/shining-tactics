---
name: build-place
description: Builds places for Oath of Dawn (villages, towns, shops, houses, headquarters, rooms) from the user's grid paper drawing, photo, sketch or spoken description, reusing the tiles, houses, furniture and villagers that already exist, then fills them with people, talk and story scenes the user dictates. Use whenever the user wants to make or change a place, shares a drawing of one, asks for villagers or townspeople, or tells what happens or what someone says in the game.
---

# Build a place

The user draws or tells, you build. They find that faster than painting in the Workbench. They are the storyteller; you are the builder.

Tools are in `.claude/skills/build-place/scripts`. Put build scripts and pictures in the scratchpad, never in the project.

## 1. Read the drawing

- One square on the paper is one square in the game. Count the squares; do not guess from proportions. Read `reference/grid-paper.md` for the letters the user was given; labels in plain words win over letters.
- Write down for yourself: size, ways in and out, every building with its footprint and door side, paths, water, trees, people.
- Check what you already know: the memory files on places, headquarters, village and Alterone, and what was decided in this conversation.
- Ask only what changes the layout and cannot be guessed, all in one message. Fill small gaps yourself and say which gaps you filled.

## 2. See what already exists

```
python .claude/skills/build-place/scripts/catalog.py SCRATCH/catalog
```

Look at the sheets (`houses.png`, `tiles_*.png`, `props.png`, `people.png`) before planning. Add words to filter: `catalog.py OUT rose fern`.

**Reuse, in this order:**
1. A ready house (`ready_*`), as it is or with another roof, wall and door colour. Leave `blue_house`, `red_house` and the tiles that show as plain colours alone; they are old stand-ins.
2. A new house put together from existing roof, wall, door, window, floor and furniture tiles.
3. An existing tile or prop, recoloured or combined by script. Free.
4. A new drawing. Only when nothing fits.

Give each town its own mix of two or three roof and wall colours, so towns belong together without being copies. New pieces are named by what they are (`stone_well`), never by the place, so the next town can use them.

**Drawing costs real credit.** If something new is needed, say what and roughly how much (8 cents a request), and wait for a yes. One question for the whole place, not one per picture. Build everything else meanwhile.

## 3. Build

Write one script per place in the scratchpad and run it. It can be run again after changes.

```python
import sys; sys.path.insert(0, r'C:\Coding\shining-tactics\.claude\skills\build-place\scripts')
from kit import Game
g = Game()
p = g.new_place('riverford', 'Riverford', 30, 24, ground='grass_calm')   # add replace=True to run it again
p.path('road', (15, 23), (15, 12), (6, 12), wide=2)
front = p.house('ready_inn', 3, 4, roof='roof_teal', wall='wall_sand', door='door_blue')   # the square in front of its door
p.top('hedge', 0, 0, 30)
p.prop('riverford_kegs', 'Kegs', 8, 13, 'prop_kegs')
p.person('riverford_baker', 'Baker', 7, 14, wander=2)
p.door_to('riverford_exit', 'World Map', 15, 23, 'overworld_valeria')
p.start(15, 21)
p.show()
g.save()
```

Change an existing place with `g.place(id)`, and touch only what was asked: the user may have moved things by hand. Never use `replace=True` on a place from an earlier conversation.

A new place stays out of the story until the user says where it belongs.

What makes a place good here:
- **Shining Force style.** People walk straight in through the door and the roof lifts. No teleporting into houses. A house is as big outside as its room is inside.
- **Lived in.** Carpets, bookcases, plants, cups on tables, flowers by the door. Never bare, never miserable.
- **Room to walk.** Paths two squares wide where people wander. Nobody plugs a gap.
- **Behind the counter means behind it.** Shopkeepers, priests and advisers have a wall at their back and both ends closed, so nobody gets behind them. Talk goes across tiles with `talkOver`. In a ready shop, `spots, ends = p.behind_counter(c, r)` gives where the keeper can stand and which ends still need closing with a barrel, a plant or a shelf.
- **Walls that mean something look different** from the floor. No wooden wall on a wooden floor.
- **No bars or shadows under people, no marks over their heads.**
- **Nature:** many small flower and dirt patches, tall swaying grass only now and then.

## 4. People, talk and story

Read `reference/people-and-story.md` before adding anyone who speaks, changing scenes, or making a headquarters corner.

The short version: the user's words go in exactly as said. Someone without words stays silent; list them at the end and do not press for names or lines.

## 5. Check, then look

Run these together in one command:

```
python SKILL/scripts/check.py ID & node scripts/validate-data.mjs & npx tsc --noEmit & npx vitest run & node SKILL/scripts/look.mjs ID SCRATCH/look --walk "Up5,Left3" & wait
```

- `look.mjs` needs the game running (`npm run dev`, usually already on port 5173; do not stop or restart one you did not start). It saves nothing.
- Look at every picture yourself, close up. Compare with the drawing square by square. Fix what is wrong before showing anything.
- `--moments all` switches on every story moment; `--rest` sends the heroes to their corners; `--talk` presses Enter at the end of the walk; `--watch 8` shows movement.
- Tests: only for new behaviour in code, on a tiny map of their own. Placing things needs none.

## 6. Hand it over

Short and in plain words, no code talk:
- How to see it: reload the Workbench, pick the place on the left, **Play from here**.
- What was reused and what is new.
- What you filled in yourself, so they can throw it out.
- Who has no lines yet.

Commit when they ask, with a message in plain words. Save decisions that will matter in later conversations to memory. If you learned something every later place needs, or made a tool better, change this skill too.
