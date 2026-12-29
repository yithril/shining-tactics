"""New pictures in the game's own style, through the running game's PixelLab connection. Costs real credit: only after the user said yes.

from draw import *
run([(prop, 'fountain', 'a round stone fountain with water'), (villager, 'guard', 'a tall ...')], 'OUT_FOLDER')
Every picture lands in OUT_FOLDER with a contact sheet. Pick by eye, then kit.Game().add_picture(...)."""
import base64, io, json, os, random, re, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from kit import Game, ROOT

sys.stdout.reconfigure(encoding='utf8')
URL = os.environ.get('GAME_URL', 'http://localhost:5173') + '/api/pixellab'
GAME = Game()
STYLE_FILE = json.loads((ROOT / 'src/data/game_style.json').read_text(encoding='utf8'))
STYLE = STYLE_FILE['look'] + '. Dark outline tinted with the colour inside it. Light from the top left. Five or six shades per colour, stepped cleanly. Crisp pixels, no blur.'
COLOURS = dict(colors=STYLE_FILE['palette'])


def picture(asset):
    return Image.open(ROOT / 'public' / GAME.assets[asset]['file'].lstrip('/')).convert('RGBA')


def png(im):
    b = io.BytesIO()
    im.convert('RGBA').save(b, 'PNG')
    return dict(type='base64', base64=base64.b64encode(b.getvalue()).decode(), format='png')


def like(im, use):
    return dict(image=png(im), size=dict(width=im.width, height=im.height), usage_description=use)


def call(path, body=None):
    q = urllib.request.Request(URL + path, data=json.dumps(body).encode() if body is not None else None, headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(q, timeout=170) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, dict(error=e.read().decode(errors='replace')[:400])
    except OSError as e:
        return 599, dict(error=str(e))


def dollars():
    return call('/v2/balance')[1].get('credits', {}).get('usd', 0)


def ask(path, body):
    body.setdefault('seed', random.randrange(1, 10**9))
    for _ in range(20):
        status, j = call(path, body)
        if status != 429:  # Busy: wait. Anything else that fails is not sent again, it may have been charged.
            break
        time.sleep(8)
    if status >= 300:
        raise RuntimeError(f'{status} {j.get("error")}')
    for _ in range(150):
        if j.get('images') or j.get('image'):
            break
        time.sleep(4)
        s, job = call('/v2/background-jobs/' + j['background_job_id']) if 'background_job_id' in j else (500, {})
        if job.get('status') == 'failed':
            raise RuntimeError('PixelLab gave up: ' + str(job.get('last_response'))[:300])
        if job.get('status') == 'completed':
            j = job['last_response']
    out = []
    for x in j.get('images') or [j['image']]:
        data = x if isinstance(x, str) else x.get('base64') or x['image']['base64']
        out.append(Image.open(io.BytesIO(base64.b64decode(re.sub(r'^data:image/\w+;base64,', '', data)))).convert('RGBA'))
    return out


def crisp(im):
    """No half see-through edges."""
    a = np.array(im.convert('RGBA'))
    a[a[..., 3] < 128] = 0
    a[a[..., 3] >= 128, 3] = 255
    return Image.fromarray(a)


def generate(words, size, refs, see_through=True, palette=True):
    return ask('/v2/generate-image-v2', dict(description=words, image_size=dict(width=size[0], height=size[1]), no_background=see_through, reference_images=refs, **(dict(target_palette=COLOURS) if palette else {})))


def prop(words, sample='house_armchair'):
    """One piece of furniture or decoration, 64 by 64. 16 to pick from. About 8 cents."""
    return [crisp(p) for p in generate(f'{words}. One single object for a cosy fantasy village game map, seen from the front and slightly from above, filling most of the picture, the whole object inside it. No ground, no shadow, no person. {STYLE}', (64, 64), [like(picture(sample), 'Only the drawing style, view, outline and amount of detail. Do not draw this object.')])]


def villager(words, portrait=None, sample='villager_mouse_farmer'):
    """A whole walking sheet, 192 by 192. One comes back; ask twice to choose. About 8 cents each."""
    refs = [like(picture(sample), 'The example for the layout, the size of the figures, the space around them and the pixel style. It is another person: do not copy the species, face, clothes or colours.')]
    if portrait:
        refs.append(like(portrait if isinstance(portrait, Image.Image) else picture(portrait), 'Who to draw: exactly this person, same face, clothes and colours, as a small full figure.'))
    return [crisp(p) for p in generate(f'Sprite sheet of one villager as a small map character with a big head and short body, 3 columns and 3 rows, one small figure in the middle of each square with empty space all around it. The character: {words}. Top row: facing the viewer. Middle row: side view, all three facing the right edge. Bottom row: seen from behind, only the back of the head and clothes, no face. In each row: left foot raised, standing still, right foot raised. Same person, clothes, colours and size in every square. The top of the head or hat fits completely inside the square. Empty hands, no weapon. {STYLE}', (192, 192), refs)]


def portrait(words, sample, difference):
    """sample: a portrait by the same painter, e.g. 'portrait_grum'. difference: how the new person is unlike them. About 8 cents."""
    s = picture(sample)
    card = Image.new('RGBA', s.size, (11, 99, 33, 255))
    card.alpha_composite(s)
    sys.path.insert(0, str(ROOT / 'scripts'))
    import cut_portrait
    made = generate(f'Portrait, chest up, turned slightly to the right: {words}. One person, plain flat dark green background, finely painted pixel art portrait, rich detail, dark outlines, bright warm light. No text.', (192, 256), [like(card.resize((192, 256), Image.LANCZOS), f'Match this way of painting, this brightness and this framing. {difference}')], see_through=False, palette=False)
    return [cut_portrait.cut(p) for p in made]


def frame(sheet, row, col=1):
    """One picture from a walking sheet. Rows: 0 front, 1 side facing right, 2 back."""
    im = picture(sheet) if isinstance(sheet, str) else sheet
    n = im.width // 3
    return im.crop((col * n, row * n, col * n + n, row * n + n))


def doing(sheet, side, words):
    """Someone from the map in a new pose, such as holding a mug. 16 to pick from. About 8 cents."""
    r = 1 if side else 0
    return [crisp(p) for p in generate(f'One single small map figure of this exact character, {words}. Same size, same place in the picture and same proportions as in the first reference. Same face, clothes and colours. No furniture, no ground, no shadow, no weapon. {STYLE}', (64, 64), [like(frame(sheet, r), 'The same character on the map. Match its size, view, face, clothes and colours exactly.'), like(frame(sheet, 1 - r), 'The same character from another side.')])]


def animate(first, words, pictures=8):
    """Brings one picture to life and back again, for `busy` corners. About 1 cent. The last picture repeats the first and is left out."""
    made = ask('/v2/animate-with-text-v3', dict(first_frame=png(first), last_frame=png(first), action=words + ' Stays on the same spot. The same face, clothes, colours and size all the time, whole body inside the picture. No effects.', frame_count=pictures, no_background=True, write_out_short_action=False))
    return [crisp(p) for p in made[:-1]]


def strip(pictures):
    out = Image.new('RGBA', (sum(p.width for p in pictures), pictures[0].height))
    for i, p in enumerate(pictures):
        out.paste(p, (i * p.width, 0))
    return out


def run(jobs, out):
    """jobs: (function, name, its arguments...). Runs them side by side, at most four at once."""
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    before, made = dollars(), {}

    def one(job):
        f, name, *args = job
        try:
            made[name] = f(*args)
            for i, p in enumerate(made[name]):
                p.save(out / f'{name}_{i}.png')
        except Exception as e:
            print(f'{name} did not work: {e}')

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(one, jobs))
    names = [j[1] for j in jobs if j[1] in made]
    if names:
        card = Image.new('RGB', (100 + 16 * 132, 200 * len(names)), '#a07a4e')
        d = ImageDraw.Draw(card)
        for r, n in enumerate(names):
            d.text((4, r * 200 + 80), n, fill='white')
            for i, p in enumerate(made[n][:16]):
                p = p.resize((128, 128), 0) if p.size == (64, 64) else p.copy()
                p.thumbnail((128 if len(made[n]) > 8 else 192, 192), 0)
                card.paste(p, (100 + i * (132 if len(made[n]) > 8 else 196), r * 200 + 4), p)
        card.save(out / 'choices.png')
    print(f'cost ${before - dollars():.2f}, ${dollars():.2f} left. Look at {out / "choices.png"}')
    return made
