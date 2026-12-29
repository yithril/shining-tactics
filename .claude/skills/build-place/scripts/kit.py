"""Builds places for the game from pieces that already exist. Import it from a build script; see SKILL.md."""
import json, os, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
DATA = ROOT / 'src' / 'data'
APPROVED = ROOT / 'public' / 'assets' / 'approved'
FILES = {n: DATA / f'{n}.json' for n in ('tiles', 'stamps', 'town_maps', 'story_flags', 'story_links', 'characters', 'world_map')}
FILES['manifest'] = APPROVED / 'manifest.json'
FILES['audio'] = APPROVED / 'audio' / 'manifest.json'
EMPTY = '.'


class Game:
    """Everything a place is made of. Nothing is written until save()."""

    def __init__(self):
        self.raw = {n: p.read_bytes() for n, p in FILES.items()}
        self.data = {n: json.loads(b) for n, b in self.raw.items()}
        self.before = {n: json.dumps(d, ensure_ascii=False) for n, d in self.data.items()}
        self.tiles = {t['id']: t for t in self.data['tiles']}
        self.by_code = {t['code']: t for t in self.data['tiles']}
        self.stamps = {s['id']: s for s in self.data['stamps']}
        self.assets = {a['id']: a for a in self.data['manifest']}

    def code(self, tile_id):
        if tile_id not in self.tiles:
            near = [i for i in self.tiles if any(w in i for w in tile_id.split('_'))]
            raise SystemExit(f'No tile "{tile_id}". Close: {", ".join(near) or "none"}')
        return self.tiles[tile_id]['code']

    def new_place(self, id, name, cols, rows, ground='grass_calm', kind='town', replace=False):
        """An empty place. `replace` starts an existing one over: only for a place made in this conversation."""
        maps = self.data['town_maps']
        old = next((m for m in maps if m['id'] == id), None)
        if old and not replace:
            raise SystemExit(f'"{id}" exists. Use place() to change it.')
        m = dict(id=id, name=name, kind=kind, cols=cols, rows=rows, groundRows=[], topRows=[], roofRows=[],
                 tileSet='Houses', things=[], start=dict(col=cols // 2, row=rows - 2), portals=[])
        if old:
            maps[maps.index(old)] = m
        else:
            maps.append(m)
        p = Place(self, m)
        p.ground(ground, 0, 0, cols, rows)
        return p

    def place(self, id):
        m = next((m for m in self.data['town_maps'] if m['id'] == id), None)
        if not m:
            raise SystemExit(f'No place "{id}". There are: {", ".join(m["id"] for m in self.data["town_maps"])}')
        return Place(self, m)

    def moment(self, id, label, set_by=''):
        """A story moment (a flag) that things and scenes can wait for."""
        if not any(f['id'] == id for f in self.data['story_flags']):
            self.data['story_flags'].append(dict(id=id, label=label, setBy=set_by or 'Not set by anything yet'))
        return id

    def scene(self, id, place_id, when, steps, target=None, only_if=(), **more):
        """What happens when. `only_if`: moment ids, or '!id' for not yet. Replaces a scene with the same id."""
        s = dict(id=id, mapId=place_id, when=when)
        if target:
            s['target'] = target
        s.update(more)
        if only_if:
            s['onlyIf'] = [dict(flag=f[1:], **{'not': True}) if f.startswith('!') else dict(flag=f) for f in only_if]
        s['steps'] = steps
        links = self.data['story_links']
        links[:] = [x for x in links if x['id'] != id] + [s]

    def add_picture(self, id, folder, image, words):
        """Puts a finished picture (PIL) in the game's approved art. Refuses to overwrite."""
        if id in self.assets:
            raise SystemExit(f'Picture "{id}" exists already.')
        (APPROVED / folder).mkdir(parents=True, exist_ok=True)
        image.save(APPROVED / folder / f'{id}.png', optimize=True)
        from datetime import datetime, timezone
        a = dict(id=id, category=folder, file=f'/assets/approved/{folder}/{id}.png', width=image.width, height=image.height, prompt=words,
                 createdAt=datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z'), tags=[], usageCount=0, styleVersion=2)
        self.data['manifest'].append(a)
        self.assets[id] = a
        return id

    def add_tile(self, id, name, image, walk=False, set='Furniture', **more):
        """A new tile. more: stands=True for furniture, joins='row' (192x64) or 'block' (192x192), talkOver=True for counters."""
        import numpy as np
        if id in self.tiles:
            raise SystemExit(f'Tile "{id}" exists already.')
        px = np.array(image.convert('RGBA')).reshape(-1, 4)
        px = px[px[:, 3] > 200][:, :3]
        shade = lambda q: '#%02x%02x%02x' % tuple(int(v) for v in np.percentile(px, q, axis=0))
        code = next(chr(i) for i in range(0x100, 0x250) if chr(i).isalpha() and chr(i) not in self.by_code)
        cost = 1 if walk else None
        t = dict(id=id, name=name, code=code, defBonusPct=0, moveCosts=dict(foot=cost, mounted=cost, flyer=cost, aquatic=None), transforms={},
                 revertHazard='none', palette=dict(base=shade(50), accent=shade(25), highlight=shade(80)),
                 assetId=self.add_picture(f'tile_{id}', 'tiles', image, name), set=set, **more)
        self.data['tiles'].append(t)
        self.tiles[id] = self.by_code[code] = t
        return id

    def save(self):
        for m in self.data['town_maps']:
            for layer in ('topRows', 'roofRows'):
                if layer in m and not any(ch != EMPTY for row in m[layer] for ch in row):
                    del m[layer]
        changed = [n for n, d in self.data.items() if json.dumps(d, ensure_ascii=False) != self.before[n]]
        for n in changed:
            # The Workbench may have saved in the meantime. Never write over that.
            if FILES[n].read_bytes() != self.raw[n]:
                raise SystemExit(f'{FILES[n].name} was changed by something else. Nothing written; run again.')
        for n in changed:
            text = json.dumps(self.data[n], ensure_ascii=False, indent=2) + ('\n' if self.raw[n].endswith(b'\n') else '')
            if b'\r\n' in self.raw[n]:
                text = text.replace('\n', '\r\n')
            FILES[n].write_bytes(text.encode('utf8'))
        print('saved', ', '.join(changed) or 'nothing new')


class Place:
    def __init__(self, game, m):
        self.game, self.m = game, m
        for layer in ('topRows', 'roofRows'):
            m.setdefault(layer, [])
            m[layer] = m[layer] or [EMPTY * m['cols']] * m['rows']
        m['groundRows'] = m['groundRows'] or [EMPTY * m['cols']] * m['rows']

    def _paint(self, layer, code, c, r, w, h):
        if c < 0 or r < 0 or c + w > self.m['cols'] or r + h > self.m['rows']:
            raise SystemExit(f'{(c, r, w, h)} does not fit in {self.m["cols"]} by {self.m["rows"]}')
        for y in range(r, r + h):
            row = self.m[layer][y]
            self.m[layer][y] = row[:c] + code * w + row[c + w:]

    def ground(self, tile, c, r, w=1, h=1):
        self._paint('groundRows', self.game.code(tile), c, r, w, h)

    def top(self, tile, c, r, w=1, h=1):
        """Stands on the ground: furniture, hedges, trees, walls. None takes it away."""
        self._paint('topRows', self.game.code(tile) if tile else EMPTY, c, r, w, h)

    def roof(self, tile, c, r, w=1, h=1):
        self._paint('roofRows', self.game.code(tile) if tile else EMPTY, c, r, w, h)

    def path(self, tile, *points, wide=1):
        """A path along straight lines from point to point. A wide one grows to the right and down, and stops at the edge."""
        for (a, b), (c, d) in zip(points, points[1:]):
            if a != c and b != d:
                raise SystemExit('Paths go straight; add a corner point.')
            x, y = min(a, c), min(b, d)
            self.ground(tile, x, y, min(abs(a - c) + wide, self.m['cols'] - x), min(abs(b - d) + wide, self.m['rows'] - y))

    def scatter(self, tile, squares):
        for c, r in squares:
            self.top(tile, c, r)

    def house(self, stamp, c, r, roof=None, wall=None, door=None):
        """A ready house with its top left at (c, r). Other colours: roof='roof_teal', wall='wall_sand', door='door_blue'. Gives back the square in front of the door."""
        g = self.game
        if stamp not in g.stamps:
            raise SystemExit(f'No house "{stamp}". There are: {", ".join(g.stamps)}')
        s = g.stamps[stamp]
        swap = {}
        for new, start in ((roof, 'roof_'), (wall, 'wall_'), (door, 'door')):
            if new:
                swap.update({t['code']: g.code(new) for i, t in g.tiles.items() if i.startswith(start) and i not in ('door_frame', 'doorway')})
        entry = None
        for layer, key in (('groundRows', 'ground'), ('topRows', 'tops'), ('roofRows', 'roofs')):
            for y, row in enumerate(s.get(key, [])):
                for x, ch in enumerate(row):
                    if ch != EMPTY or layer != 'groundRows':
                        self._paint(layer, swap.get(ch, ch), c + x, r + y, 1, 1)
                    if layer == 'roofRows' and ch != EMPTY and g.by_code[ch]['id'].startswith('door'):
                        entry = (c + x, r + y + 1)
        return entry

    def behind_counter(self, c, r, w=9, h=6):
        """The squares behind the counter of a house at (c, r): where a shopkeeper can stand, and the open ends where the player could slip in."""
        g, m = self.game, self.m
        top = lambda x, y: (g.by_code.get(m['topRows'][y][x]) or {}).get('id', '')
        row = [(x, y) for y in range(r, min(r + h, m['rows'])) for x in range(c, min(c + w, m['cols'])) if top(x, y).startswith('counter')]
        if not row:
            raise SystemExit(f'No counter in the house at {(c, r)}.')
        spots = [(x, y - 1) for x, y in row if not top(x, y - 1)]
        inside = lambda x, y: m['roofRows'][y][x] != EMPTY and not top(x, y)
        ends = [(x, spots[0][1]) for x in (row[0][0] - 1, row[-1][0] + 1) if inside(x, spots[0][1])]
        return spots, ends

    def thing(self, id, kind, name, c, r, **more):
        """kind: object, person, sign, chest, crate, switch. An id is used once in the whole game."""
        for m in self.game.data['town_maps']:
            for t in m['things']:
                if t['id'] == id and m is not self.m:
                    raise SystemExit(f'"{id}" is already in {m["name"]}.')
        self.m['things'] = [t for t in self.m['things'] if t['id'] != id] + [dict(id=id, kind=kind, name=name, col=c, row=r, **more)]
        return id

    def prop(self, id, name, c, r, asset, **more):
        """Furniture as a thing, so it can come and go. more: flat=True, showsWhen='moment', goesWhen='moment'."""
        if asset not in self.game.assets:
            raise SystemExit(f'No picture "{asset}".')
        return self.thing(id, 'object', name, c, r, assetId=asset, **more)

    def person(self, id, name, c, r, picture=None, wander=None, says=None, **more):
        """picture: 'mouse_baker' for villager_mouse_baker. says: the user's own words, one string per box. more: sells=[...], priest=True."""
        g = self.game
        look = dict(color='#5a6378', accent='#f0c44d')
        if picture:
            for key, asset in (('assetId', f'villager_{picture}'), ('sleepAssetId', f'villager_{picture}_sleep'), ('portraitAssetId', f'portrait_{picture}')):
                if asset in g.assets:
                    look[key] = asset
            if 'assetId' not in look:
                raise SystemExit(f'No villager picture "{picture}".')
        if wander:
            look['wander'] = wander
        self.thing(id, 'person', name, c, r, **look, **more)
        if says:
            steps = [dict(do='say', who=id, text=t) for t in ([says] if isinstance(says, str) else says)]
            g.scene(f'{id}_talk', self.m['id'], 'talk', steps, target=id)
        return id

    def sign(self, id, text, c, r):
        return self.thing(id, 'sign', 'Sign', c, r, text=text)

    def door_to(self, id, label, c, r, place_id, col=0, row=0):
        """Leads to another place, or '@last' for where the player came from."""
        self.m['portals'] = [p for p in self.m['portals'] if p['id'] != id] + [
            dict(id=id, label=label, col=c, row=r, targetMapId=place_id, targetCol=col, targetRow=row, fastTravelEnabled=True)]

    def start(self, c, r):
        self.m['start'] = dict(col=c, row=r)

    def song(self, track_id):
        if not any(a['id'] == track_id for a in self.game.data['audio']):
            raise SystemExit(f'No song "{track_id}".')
        self.m['bgmTrackId'] = track_id

    def show(self):
        """The place as letters, to compare with the drawing. # blocks, r is roofed, letters are people."""
        g, m = self.game, self.m
        blocks = lambda ch: ch in g.by_code and g.by_code[ch]['moveCosts']['foot'] is None
        rows = [['#' if blocks(m['topRows'][r][c]) or (m['topRows'][r][c] == EMPTY and blocks(m['groundRows'][r][c])) else 'r' if m['roofRows'][r][c] != EMPTY else '.' for c in range(m['cols'])] for r in range(m['rows'])]
        for t in m['things']:
            rows[t['row']][t['col']] = t['name'][0].upper() if t['kind'] == 'person' else 'o'
        for p in m['portals']:
            rows[p['row']][p['col']] = '>'
        print('    ' + ''.join(str(c // 10) if c % 10 == 0 else str(c % 10) for c in range(m['cols'])))
        for r, row in enumerate(rows):
            print(f'{r:3} ' + ''.join(row))
