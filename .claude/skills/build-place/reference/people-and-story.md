# People and story

## People

1. Look at `people.png` and the portraits first. The mice belong to the mouse village; there are no mice in Alterone (elves, humans, some dwarves).
2. Reuse a picture for ordinary townsfolk. Someone with a name and a part in the story gets their own.
3. New person: `portrait()` first if they speak in the story, then `villager()` with that portrait as the example, so both match. Ordinary villagers need no portrait. Give two choices for people who matter.
4. After a yes: `g.add_picture('villager_guard', 'characters', im, words)` and `g.add_picture('portrait_guard', 'portraits', im, words)`; then `p.person(..., picture='guard')`.
5. Children, farmers and gossips wander (`wander=2` to `4`); shopkeepers, guards and priests stand still.
6. Heroes who stand in a town: `characterId='kel'`, and `leavesOnJoin=True` when they can join there.

Use they/them for anyone whose pronouns the user has not given. Never decide someone's name, past or fate.

## Their words

- Type what the user says exactly as said. Fix only plain dictation slips (a wrong homophone, a missing full stop), and mention it if a meaning could change.
- One box holds one or two short sentences. Break a longer speech where a speaker would breathe.
- The user writes the villagers' stories in a doc of their own (link in the memory file on the mouse village). Read it before touching those people.
- If the user asks you to write lines, write them, and say which ones are yours.

`p.person(..., says=['First box.', 'Second box.'])` is enough for simple talk. Anything more is a scene:

```python
g.moment('bridge_open', 'The bridge is open again', 'Scene: the mayor')
g.scene('mayor_before', 'riverford', 'talk', [
    dict(do='say', who='riverford_mayor', text='...'),
    dict(do='ask', who='riverford_mayor', text='...', answers=[dict(text='Yes', steps=[dict(do='moment', flag='bridge_open')]), dict(text='No', steps=[])]),
], target='riverford_mayor', only_if=['!bridge_open'])
```

- When: `talk`, `look`, `enter` (the place), `step` (with col and row), `chest`, `crate`, `use` (with itemId), `turn`, `fall`, `win`, `lose`.
- Steps: `say`, `ask`, `emote`, `title`, `music`, `item`, `gold`, `join`, `moment`, `move` (aside, to, hide, show), `sleep`, `foe`, `map`, `fight`, `save`, `shop`. Their exact fields are in `src/schemas/gameSchemas.ts`, `simpleSteps`.
- Two talks with one person: give each its own `only_if`, so only one fits at a time.
- A place that changes with the story: things with `showsWhen` and `goesWhen`. The play bar has a button for every moment the place uses.
- After dictation, tell the scene back as a short list of what happens in order, so the user can hear mistakes.

## Shops and priests

`sells=['item_id', ...]` opens the shop after they speak; `priest=True` brings back the fallen. Ask for the stock only if the user cares; otherwise pick four things that fit the shop and say so. The square menus are meant for these too, but are not built there yet.

## A headquarters

`kind='hq'`. Alterone's warehouse is the example; copy how it does things.
- `lineup`: where the Force stands, one block on one carpet. `lounge`: where the others are. A hero can have a second entry with `when`, their own corner once that moment has happened, only when they are not in the Force.
- `busy` on a lounge entry is a small animation there. It happens now and then, never all the time: rest 7 to 11 seconds, uneven. Friends who do it together share the same `beat`, `times`, `rest` and number of pictures.
- To draw one: `doing()` for a still with the thing in their hands, `animate()` to move it, `strip()` to join the pictures, `add_picture('busy_NAME', 'characters', ...)`. Keep the hero's own map picture in `wearing`.
- `check.py` counts resting heroes as solid. Everybody must stay reachable with every moment off and on.
