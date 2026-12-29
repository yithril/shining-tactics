"""Can everyone be reached? python check.py PLACE_ID. Tries the story moments the place uses, on and off."""
import json, random, sys
from kit import DATA, Game, EMPTY

sys.stdout.reconfigure(encoding='utf8')
g = Game()
m = g.place(sys.argv[1]).m
cols, rows = m['cols'], m['rows']
problems = []
for layer in ('groundRows', 'topRows', 'roofRows'):
    if len(m[layer]) != rows or any(len(r) != cols for r in m[layer]):
        sys.exit(f'{layer} is not {cols} by {rows}')
    for ch in {ch for r in m[layer] for ch in r}:
        if ch != EMPTY and ch not in g.by_code:
            problems.append(f'{layer}: unknown letter {ch}')
tile = lambda layer, c, r: g.by_code.get(m[layer][r][c])
inside = lambda c, r: 0 <= c < cols and 0 <= r < rows
NEAR = ((1, 0), (-1, 0), (0, 1), (0, -1))


def floor(c, r):
    t = tile('topRows', c, r) or tile('groundRows', c, r)
    return bool(t) and t['moveCosts']['foot'] is not None


def roof_between(a, b):
    closed = lambda p: bool((tile('roofRows', *p) or {}).get('joins'))
    is_open = lambda p: m['roofRows'][p[1]][p[0]] == EMPTY
    return (closed(a) and is_open(b)) or (is_open(a) and closed(b))


moments = sorted({f for t in m['things'] for f in (t.get('showsWhen'), t.get('goesWhen')) if f} | {s['when'] for s in m.get('lounge', []) if s.get('when')})
tries = [set()] + [set(moments)] + [{f} for f in moments]
tries += [set(random.Random(i).sample(moments, random.Random(i).randint(0, len(moments)))) for i in range(200)] if len(moments) > 2 else []
for on in tries:
    here = [t for t in m['things'] if not (t.get('goesWhen') in on) and (t['showsWhen'] in on if t.get('showsWhen') else not t.get('startsHidden'))]
    heroes = {}
    for s in m.get('lounge', []):
        if s.get('heroId') and (not s.get('when') or s['when'] in on) and (s.get('when') or s['heroId'] not in heroes):
            heroes[s['heroId']] = s
    solid = {(t['col'], t['row']) for t in here if not t.get('flat')} | {(s['col'], s['row']) for s in heroes.values()}
    start = (m['start']['col'], m['start']['row'])
    if not floor(*start) or start in solid:
        problems.append(f'The start {start} is blocked')
    seen, todo = {start}, [start]
    while todo:
        c, r = todo.pop()
        for a, b in NEAR:
            n = (c + a, r + b)
            if inside(*n) and n not in seen and floor(*n) and n not in solid and not roof_between((c, r), n):
                seen.add(n)
                todo.append(n)

    def reached(c, r):
        for a, b in NEAR:
            n = (c + a, r + b)
            if n in seen and not roof_between(n, (c, r)):
                return True
            # Across a counter or an altar.
            far = (c + 2 * a, r + 2 * b)
            if inside(*n) and far in seen and (tile('topRows', *n) or {}).get('talkOver'):
                return True
        return False

    for t in here:
        at = (t['col'], t['row'])
        if not inside(*at):
            problems.append(f'{t["name"]} is outside the place')
        elif t['kind'] == 'person' and not floor(*at):
            problems.append(f'{t["name"]} stands inside something at {at}')
        elif t['kind'] in ('person', 'chest', 'sign', 'switch') and not reached(*at):
            problems.append(f'Nobody can get to {t["name"]} at {at}, moments on: {sorted(on) or "none"}')
    for h, s in heroes.items():
        if not reached(s['col'], s['row']):
            problems.append(f'Nobody can get to {h} at {(s["col"], s["row"])}, moments on: {sorted(on) or "none"}')
    for p in m['portals']:
        if (p['col'], p['row']) not in seen:
            problems.append(f'The way "{p["label"]}" at {(p["col"], p["row"])} is blocked, moments on: {sorted(on) or "none"}')
for r in range(rows):
    for c in range(cols):
        t = tile('roofRows', c, r)
        if t and t['id'].startswith('door') and r + 1 < rows and not floor(c, r + 1):
            problems.append(f'The door at {(c, r)} opens onto something solid')
battles = {json.loads(f.read_text(encoding='utf8'))['id'] for f in (DATA / 'maps').glob('*.json')}
places = {x['id'] for x in g.data['town_maps']} | battles | {g.data['world_map']['id'], '@last'}
problems += [f'The way "{p["label"]}" leads nowhere: {p["targetMapId"]}' for p in m['portals'] if p['targetMapId'] not in places]
talks = {l.get('target') for l in g.data['story_links'] if l['when'] == 'talk'}
silent = [t['name'] for t in m['things'] if t['kind'] == 'person' and t['id'] not in talks and not t.get('priest')]
print('\n'.join(dict.fromkeys(problems)) or f'Fine: everyone and every way out can be reached ({len(tries)} mixes of moments).')
if silent:
    print('No lines yet:', ', '.join(silent))
sys.exit(bool(problems))
