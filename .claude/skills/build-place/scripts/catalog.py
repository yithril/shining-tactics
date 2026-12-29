"""What exists already: python catalog.py OUT_FOLDER [words]. Writes picture sheets and prints every id. Read it before drawing anything new."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw
from kit import Game, ROOT, EMPTY

sys.stdout.reconfigure(encoding='utf8')
g = Game()
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
words = [w.lower() for w in sys.argv[2:]]


def picture(asset):
    a = g.assets.get(asset)
    return Image.open(ROOT / 'public' / a['file'].lstrip('/')).convert('RGBA') if a else None


def piece(tile, x=1, y=1):
    im = picture(tile.get('assetId'))
    if not im:
        return Image.new('RGBA', (64, 64), tile['palette']['base'])
    if tile.get('joins') and im.width >= 192:
        return im.crop((x * 64, y * 64 if im.height >= 192 else 0, x * 64 + 64, (y * 64 if im.height >= 192 else 0) + 64))
    return im if tile.get('stands') and im.height <= 128 and im.width <= 128 else im.crop((0, 0, 64, 64))


def sheet(name, cells, size=96, cols=12):
    if not cells:
        return
    if words:
        cells = [(i, im) for i, im in cells if any(w in i.lower() for w in words)]
    im = Image.new('RGB', (cols * (size + 36), (len(cells) + cols - 1) // cols * (size + 22) + 1), '#4b5a48')
    d = ImageDraw.Draw(im)
    for k, (label, p) in enumerate(cells):
        x, y = k % cols * (size + 36) + 4, k // cols * (size + 22) + 2
        p = p.copy()
        if max(p.size) <= size // 2:
            p = p.resize((p.width * 2, p.height * 2), 0)
        p.thumbnail((size, size), 0)
        im.paste(p, (x, y), p)
        d.text((x, y + size + 2), label[:22], fill='white')
    im.save(out / f'{name}.png')
    print(f'\n[{name}.png] ' + ', '.join(i for i, _ in cells))


def house(s, roofed):
    w, h = len(s['ground'][0]), len(s['ground'])
    im = Image.new('RGBA', (w * 64, h * 64))
    for key in ('ground', 'tops', 'roofs') if roofed else ('ground', 'tops'):
        rows = s.get(key, [])
        for r, row in enumerate(rows):
            for c, ch in enumerate(row):
                t = g.by_code.get(ch)
                if ch == EMPTY or not t:
                    continue
                same = lambda dc, dr: 0 <= r + dr < h and 0 <= c + dc < w and rows[r + dr][c + dc] == ch
                along = lambda a, b: 1 if a == b else 2 if a else 0
                p = piece(t, along(same(-1, 0), same(1, 0)), along(same(0, -1), same(0, 1)))
                im.alpha_composite(p, (max(0, c * 64 + 32 - p.width // 2), max(0, r * 64 + 64 - p.height)))
    return im


sets = {}
for t in g.data['tiles']:
    sets.setdefault(t.get('set', 'Other'), []).append((t['id'], piece(t)))
for name, cells in sets.items():
    sheet('tiles_' + name.lower(), cells)
sheet('houses', [(f'{s["id"]} {"open" if not roofed else ""}', house(s, roofed)) for s in g.data['stamps'] for roofed in (True, False)], 260, 6)
sheet('props', [(a['id'], picture(a['id'])) for a in g.data['manifest'] if a['category'] == 'props'])


def standing(a):
    im = picture(a)
    return im.crop((im.width // 3, 0, im.width // 3 * 2, im.height // 3)) if im.width == im.height >= 144 else im


sheet('people', [(a['id'], standing(a['id'])) for a in g.data['manifest'] if a['id'].startswith('villager_') and not a['id'].endswith('_sleep')])
print('\nPortraits of people who are not heroes: ' + ', '.join(i for i in g.assets if i.startswith('portrait_') and not any(c.get('portraitAssetId') == i or i.startswith('portrait_' + c['id']) for c in g.data['characters'])))
print('\nPlaces: ' + ', '.join(f'{m["id"]} "{m["name"]}" {m["cols"]}x{m["rows"]}' for m in g.data['town_maps']))
print('\nSongs: ' + ', '.join(f'{a["id"]} ({a["role"]})' for a in g.data['audio']))
print('\nMoments: ' + ', '.join(f["id"] for f in g.data['story_flags']))
