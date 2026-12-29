"""
Loads the design spreadsheet into the game: heroes, skills, starting weapons and items.

    npm run load:sheet

Run it again after changing the sheet (save it in Excel first). Only what the sheet decides is
replaced. Pictures, colours, quotes and anything else set in the Workbench stay as they are.
"""
import colorsys, json, os, re, sys, datetime
from collections import Counter
import openpyxl
from PIL import Image
from cut_portrait import finished

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = os.path.join(ROOT, 'art-source/portraits')
# One for each hero who promotes, named after them.
PROMOTED = os.path.join(SOURCE, 'promoted_portrait')
DATA = os.path.join(ROOT, 'src/data')
APPROVED = os.path.join(ROOT, 'public/assets/approved')

# ---------- Choices the sheet does not make yet ----------
LEADER = 'Amos'
START_WITH = ['Nyala', 'Thane', 'Kel', 'Aldric', 'Pheodon']
# Also joins promoted, and the level each one joins at.
JOINS_PROMOTED = {'Kados', 'Bastion'}
JOIN_LEVEL = {'Kados': 10, 'Bastion': 10, 'Teodor': 20, 'Zath': 20}
STARTER_WEAPONS = {
    'axe': 'Iron Axe', 'sword': 'Short Sword', 'dagger': 'Dagger', 'spear': 'Short Spear',
    'bow': 'Short Bow', 'gun': 'Blunderbuss', 'staff': 'Wooden Staff',
}
STARTER_PRICE = 100

WEAPON_WORDS = [('axe', 'axe'), ('light blade', 'dagger'), ('lance', 'spear'), ('bow', 'bow'), ('blunderbuss', 'gun'), ('staff', 'staff'), ('sword', 'sword'), ('unarmed', 'none')]
STATS = [('hp', 'HP'), ('mp', 'MP'), ('att', 'Attack'), ('def', 'Defense'), ('agi', 'Agility')]
STAT_ID = {name: key for key, name in STATS}
# Starting numbers decided after the sheet was written. Nyala can cast Blizzard three times.
START_NOW = {'Nyala': {'mp': 9}}
ELEMENTS = {'Fire': 'fire', 'Ice': 'ice', 'Lightning': 'lightning', 'Shadow': 'shadow', 'Holy': 'holy', 'Healing': 'holy', 'Buff': 'holy', 'Cleanse': 'holy', 'Poison': 'earth', 'Death': 'shadow', 'Debuff': 'shadow', 'Status': 'shadow'}
DIAMOND = {5: 1, 13: 2, 25: 3, 41: 4, 61: 5}
CONE = {4: 2, 9: 3, 16: 4, 25: 5}
ROMAN = ['I', 'II', 'III', 'IV', 'V']

problems = []


def slug(s):
    return re.sub(r'[^a-z0-9]+', '_', s.lower()).strip('_')


def skill_id(name):
    m = re.match(r'(.+) (I|II|III|IV|V)$', name)
    return f'{slug(m[1])}_{ROMAN.index(m[2]) + 1}' if m else slug(name)


def read(name):
    with open(os.path.join(DATA, name), encoding='utf8') as f:
        return json.load(f)


def write(path, value):
    with open(path, 'w', encoding='utf8', newline='\n') as f:
        json.dump(value, f, indent=2, ensure_ascii=False)
        f.write('\n')


def table(ws, first):
    """Rows as dictionaries, from the row whose first cell is `first`."""
    rows = list(ws.iter_rows(values_only=True))
    at = next(i for i, r in enumerate(rows) if r[0] == first)
    head = rows[at]
    out = []
    for r in rows[at + 1:]:
        if all(c is None for c in r):
            break
        out.append({h: c for h, c in zip(head, r) if h})
    return out


book = openpyxl.load_workbook(os.path.join(SOURCE, 'game_design_v2.xlsx'), data_only=True)

# ---------- Skills ----------

# What each line of skills does. Numbers come from the sheet; anything not listed here waits until its rules are built.
DAMAGE = {'Blaze', 'Inferno', 'Blizzard', 'Freeze Spray', 'Shock', 'Lightning Bolt', 'Storm', 'Shadow Bolt', 'Bomb', 'Smite Undead', 'Cataclysm', 'Life Drain',
          'Dragon Breath I', 'Dragon Breath II', 'Dragon Breath III', 'The Big One'}
FREEZES = {'Blizzard', 'Freeze Spray'}
GIVES = {
    'Combustion': ['burning'], 'Haste (Fire)': ['hasted'], 'Haste (Abjuration)': ['hasted'], 'Ice Shield': ['iced'], 'Deep Freeze': ['frozen'], 'Lightning Form': ['charged'], 'Weakness': ['weakened'],
    'Sleep': ['asleep'], 'Confusion': ['confused'], 'Charm': ['charmed'], 'Fear': ['afraid'], 'Poison': ['poisoned'], 'Plague': ['plagued'], 'Corrode': ['corroded'],
    'Shield': ['shielded'], 'Boost': ['boosted'], 'Elemental Shield': ['warded'], 'Taunt': ['taunted'], 'Poison Weapon': ['venomous'], 'Vanish': ['vanished'],
    'Divine Protection': ['protected'], 'Divine Favor': ['favored'], 'Smoke Screen': ['smoked'], 'Pin Shot': ['pinned'], 'Disarm': ['weakened'],
    'Feast': ['boosted', 'hasted'], 'Rally': ['boosted'], 'Into the Shell': ['shelled'], 'Spine Burst': ['poisoned'],
}
# The sheet writes these turns in words.
TURNS = {'Feast': 3, 'Rally': 1, 'Into the Shell': 1}
# Weapon skills. How hard they hit comes from the sheet; these are the twists.
BLOWS = {
    'Trample': {'push': 1}, 'Cleave': {}, 'Backstab': {'pct': 100, 'flankPct': 175}, 'Shadow Strike': {'arrives': 'behind'}, 'Pin Shot': {}, 'Long Shot': {}, 'Volley': {},
    'Lunge': {'pierce': 75, 'close': True}, 'Disarm': {}, 'Dive': {'arrives': 'dive'}, 'Angry Charge': {'arrives': 'dive'}, 'Thrash': {}, 'Devour': {'drains': 50}, 'Blood Price': {'times': 2},
}
# The sheet says Steal also hurts. It was decided later that it does not.
STEAL_SAYS = "Has a chance to take an enemy's item without hurting them"
SPECIAL = {
    'Antidote': {'effects': ['cure_poison']}, 'Dispel': {'effects': ['dispel']}, 'Resurrect': {'effects': ['revive']}, 'Shadow Step': {'effects': ['teleport']},
    'Execute': {'effects': ['execute']}, 'Soul Rend': {'effects': ['kill_chance']}, 'Sacrifice': {'effects': ['sacrifice']}, 'Grappling Hook': {'effects': ['pull']},
    'Meditation': {'effects': ['restore'], 'restores': {'hp': 25, 'mp': 15}}, 'Blood Pact': {'effects': ['restore'], 'restores': {'hp': -25, 'mp': 40}},
}
MORE = {
    'Long Shot': {'still': True}, 'Into the Shell': {'still': True, 'restores': {'hp': 10}}, 'The Big One': {'oncePerBattle': True}, 'Smite Undead': {'only': 'undead'},
    'Elemental Shield': {'choices': ['fire', 'ice', 'lightning', 'shadow']},
}


def number(v):
    return v if isinstance(v, (int, float)) else None


def percent(v):
    if isinstance(v, (int, float)):
        return round(v * 100) if v < 1 else round(v)
    m = re.match(r'(\d+)%', str(v or ''))
    return int(m[1]) if m else None


def make_skill(name, line, r, target, cost_mp, cost_hp):
    tiles, reach = number(r['Tiles']), number(r['Range'])
    shape_word, kind = str(r['Shape'] or ''), str(r['Type'] or '')
    shape = 'all' if 'All' in shape_word else 'adjacent' if shape_word == 'Adjacent' else 'arc' if shape_word == 'Arc' else 'diamond' if 'Diamond' in shape_word else 'cone' if 'Cone' in shape_word else 'line' if shape_word.startswith('Line') else 'single'
    ally = target.startswith('Ally') or target == 'Self'
    reach = 1 if not isinstance(reach, (int, float)) else int(reach)
    span = [0 if ally else 1, max(reach, 0 if ally else 1)]
    skill = {'id': skill_id(name), 'name': name, 'mpCost': cost_mp or 0}
    if cost_hp:
        skill['hpPct'] = cost_hp
    effects, power = None, number(r['Power']) or 0
    if line in DAMAGE:
        effects = ['damage'] + (['transform_tile'] if line in FREEZES else [])
    elif line == 'Heal':
        effects = ['heal']
    elif name == 'Charge':
        effects, shape, power = ['dash_move'], 'line', 0
    elif name == 'Steal':
        effects = ['steal']
    elif line in SPECIAL:
        skill.update(SPECIAL[line])
        effects = SPECIAL[line]['effects']
    elif line in BLOWS:
        effects, skill['blow'], power = ['strike'], {'pct': int(power) or 100, **BLOWS[line]}, 0
    if line == 'Life Drain':
        effects.append('drain')
    if line in GIVES or line == 'Miasma':
        turns = number(r.get('Turns')) or TURNS.get(line)
        skill['gives'] = [{'id': g, **({'turns': int(turns)} if turns else {})} for g in GIVES.get(line, ['poisoned'])]
        if line == 'Miasma':
            effects = ['cloud']
        elif line == 'Spine Burst':
            effects = ['damage', 'condition']
        elif 'strike' not in (effects or []):
            effects = ['condition']
    skill.update(MORE.get(line, {}))
    if 'restores' in MORE.get(line, {}):
        effects.append('restore')
    if line.startswith('Dragon Breath'):
        skill['choices'] = ['fire', 'ice', 'lightning']
    if shape == 'line' and name != 'Charge':
        span = [1, int(tiles)]
    if shape in ('cone', 'arc'):
        span = [1, 1]
    elif shape in ('all', 'adjacent') or (reach == 0 and shape != 'line'):
        span = [0, 0]
    elif target in ('Self', 'Fallen ally'):
        span = [1, max(reach, 1)]
    if line in ('Deep Freeze', 'Ice Shield'):
        kind = 'Ice'
    elif line == 'Lightning Form':
        kind = 'Lightning'
    elif line in ('Shadow Step', 'Vanish', 'Smoke Screen'):
        kind = 'Shadow'
    skill.update(range=span, shape=shape)
    if shape == 'diamond' and tiles:
        if tiles not in DIAMOND:
            problems.append(f'{name}: a diamond cannot have {tiles} tiles.')
        skill['size'] = DIAMOND.get(tiles, 1)
    if shape == 'cone' and tiles in CONE:
        skill['size'] = CONE[tiles]
    if not effects:
        skill['soon'] = True
    skill.update(element=ELEMENTS.get(kind, 'none'), power=int(power), effects=effects or [], description=STEAL_SAYS if name == 'Steal' else str(r['Effect'] or ''))
    return skill


skills = {}
for r in table(book['Abilities'], 'Discipline'):
    s = make_skill(r['Ability'], r['Ability Line'], r, str(r['Target'] or 'Enemy'), number(r['MP']), percent(r['HP Cost']))
    skills[s['id']] = s
uniques = table(book['Passives and Uniques'], 'Unique')
for r in uniques:
    cost = str(r['Cost'] or '')
    mp = re.match(r'(\d+) MP', cost)
    s = make_skill(r['Unique'], r['Unique'], r, 'Self' if r['Type'] == 'Buff' else 'Enemy', int(mp[1]) if mp else 0, percent(cost) if 'HP' in cost else None)
    skills[s['id']] = s
passives = {r['Passive'] for r in table(book['Passives and Uniques'], 'Passive')}

# Kept until the Homeward Bell takes its place.
old_skills = {s['id']: s for s in read('skills.json')}
skills['egress'] = old_skills['egress']
# Looks chosen in the Workbench stay.
for sid, s in skills.items():
    for k in ('timeline', 'appears', 'cutsceneTiming', 'groundTurns'):
        if k in old_skills.get(sid, {}):
            s[k] = old_skills[sid][k]

# ---------- Weapons and items ----------

weapon_rows = {}
for r in table(book['Weapons'], 'Weapon'):
    kind = next(k for word, k in WEAPON_WORDS if word in r['Weapon'].lower())
    weapon_rows[kind] = r


def bonuses(kind, name=None):
    """Early, middle and late attack. Some have their own number, such as "6 (Kados 10)"."""
    out = []
    for col in ('Attack Bonus, Early', 'Attack Bonus, Mid', 'Attack Bonus, Late'):
        cell = str(weapon_rows[kind][col])
        own = re.search(rf'{name} (\d+)', cell) if name else None
        out.append(int(own[1] if own else re.match(r'\d+', cell)[0]))
    return out


items = []
for kind, name in STARTER_WEAPONS.items():
    items.append({'id': slug(name), 'name': name, 'kind': 'weapon', 'buyPrice': STARTER_PRICE, 'sellPrice': STARTER_PRICE // 2, 'statBonus': {'att': bonuses(kind)[0]}, 'weaponKind': kind})

waiting = []
for r in table(book['Items'], 'Item'):
    name, does, price = r['Item'], str(r['What it does'] or ''), number(r['Price (Gold)']) or 0
    bonus, kind, extra = {}, None, {}
    if r['Type'] in ('Ring', 'Cursed'):
        for part in re.split(r', but |, ', does):
            if m := re.match(r'(Attack|Defense|Agility|Max MP) \+(\d+)$', part):
                kind, bonus = 'ring', {**bonus, STAT_ID.get(m[1], 'mp'): int(m[2])}
            elif m := re.match(r'(Dodge|Move) ([+-]\d+)%?$', part):
                kind, extra = 'ring', {**extra, {'Dodge': 'dodge', 'Move': 'mov'}[m[1]]: int(m[2])}
            elif m := re.match(r'lose (\d+)% HP every turn$', part):
                extra = {**extra, 'hurts': int(m[1])}
            else:
                problems.append(f'{name}: "{part}" is not something a ring can do yet.')
    elif m := re.match(r'(?:Casts|An axe that casts) (.+?)(?: for free)?, once per battle$', does):
        held = 'axe' if r['Type'] == 'Spell weapon' else 'staff'
        # A better weapon than the ones to start with.
        kind, bonus, extra = 'weapon', {'att': bonuses(held)[1]}, {'weaponKind': held, 'casts': skill_id(m[1])}
        if skill_id(m[1]) not in skills:
            problems.append(f'{name} casts "{m[1]}", which is not in Abilities.')
    elif r['Type'] == 'Booster' and (m := re.match(r'(?:Max )?(\w+) \+(\d+), permanent$', does)):
        kind, extra = 'consumable', {'seed': {STAT_ID[m[1]]: int(m[2])}}
    elif m := re.match(r'Restores (\d+) HP to everyone nearby$', does):
        kind, bonus, extra = 'consumable', {'healHp': int(m[1])}, {'near': 2}
    elif does.startswith('Cures poison'):
        kind, extra = 'consumable', {'cures': True}
    elif does.startswith('Leaves the battle'):
        kind, extra = 'consumable', {'escapes': True}
    elif r['Type'] == 'Staff' and (m := re.match(r'Max MP \+(\d+)$', does)):
        kind, bonus, extra = 'weapon', {'att': bonuses('staff')[0], 'mp': int(m[1])}, {'weaponKind': 'staff'}
    elif m := re.match(r'Restores (\d+) (HP|MP)$', does):
        kind, bonus = 'consumable', {'healHp' if m[2] == 'HP' else 'mp': int(m[1])}
    if not kind:
        waiting.append(name if name != 'To design' else f"{r['Type']} (to design)")
        continue
    if r['Who can use it'] == 'Casters' and kind != 'consumable':
        extra = {**extra, 'casters': True}
    rare = {'rare': True} if 'Shop' not in str(r['How you get it'] or '') else {}
    items.append({'id': slug(name), 'name': name, 'kind': kind, 'buyPrice': int(price), 'sellPrice': int(price) // 2, 'statBonus': bonus, **rare, **extra})
old_items = {i['id']: i for i in read('items.json')}
for i in items:
    for k in ('assetId', 'heldPicture', 'upgradeTo', 'oneOfAKind'):
        if k in old_items.get(i['id'], {}):
            i[k] = old_items[i['id']][k]

# ---------- Heroes ----------

odds = {'body': {}, 'rest': {}}
section = None
for r in book['Growth Rates'].iter_rows(values_only=True):
    if r[0] == 'HP and MP':
        section = 'body'
    elif r[0] == 'Attack, Defense and Agility':
        section = 'rest'
    elif section and isinstance(r[1], (int, float)):
        odds[section][r[0]] = [float(x or 0) for x in r[1:5]]
        if abs(sum(odds[section][r[0]]) - 1) > 0.001:
            problems.append(f'Growth Rates, {r[0]}: the chances do not add up to 100%.')

sheet_stats = {}
for r in book['Stats'].iter_rows(min_row=1, values_only=True):
    # Role, name, five growth ratings, favorite, five numbers at level 1.
    if r[1] and r[7] in STAT_ID and isinstance(r[8], (int, float)):
        sheet_stats[r[1]] = {
            'ratings': dict(zip([k for k, _ in STATS], r[2:7])), 'favorite': STAT_ID[r[7]],
            'start': dict(zip([k for k, _ in STATS], map(int, r[8:13]))),
        }


def learn(who, cell, promoted, kit):
    """"Combustion (5)", "Blaze I-III" or "Charge", one on each line."""
    for part in str(cell or '').split('\n'):
        part = part.strip()
        if not part or part == 'Kit complete':
            continue
        m = re.match(r'(.+?) \((\d+)\)$', part)
        name, level = (m[1], int(m[2])) if m else (part, 1)
        # A passive that only gets stronger is not learned again.
        if name.endswith(' peaks'):
            continue
        when = {'level': level, **({'promoted': True} if promoted else {})}
        if name in passives:
            kit['passives'].append({'name': name, **when})
            continue
        r = re.match(r'(.+) (I|II|III|IV)-(I|II|III|IV)$', name)
        names = [f'{r[1]} {x}' for x in ROMAN[ROMAN.index(r[2]):ROMAN.index(r[3]) + 1]] if r else [name]
        for n in names:
            if skill_id(n) in skills:
                kit['skills'].append({'skillId': skill_id(n), **when})
            else:
                problems.append(f'{who} learns "{n}", which is not in Abilities or Passives and Uniques.')


def colours_of(path):
    """The colours that stand out in a portrait, for stand-in figures until the real ones are drawn."""
    img = Image.open(path).convert('RGB').resize((120, 160))
    back = img.getpixel((1, 1))
    px = [p for p in zip(*[iter(img.tobytes())] * 3) if sum(abs(a - b) for a, b in zip(p, back)) > 90 and max(p) > 60]
    groups = Counter()
    for p in px:
        h, s, v = colorsys.rgb_to_hsv(*[c / 255 for c in p])
        # Skin, fur and leather are not clothes.
        dull = s < 0.3 or (0.03 < h < 0.11 and s < 0.65)
        groups[tuple(c // 24 * 24 + 12 for c in p)] += 0.25 if dull else 1 + s
    picked = []
    for c, _ in groups.most_common(80):
        if all(sum(abs(a - b) for a, b in zip(c, d)) > 110 for d in picked):
            picked.append(c)
        if len(picked) == 3:
            break
    picked += [(90, 90, 110)] * (3 - len(picked))
    out = ['#%02x%02x%02x' % c for c in picked]
    return {'primary': out[0], 'secondary': '#6e4624', 'cape': out[1], 'accent': out[2]}


def promoted_colours(p):
    r, g, b = [int(p['primary'][i:i + 2], 16) / 255 for i in (1, 3, 5)]
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    new = colorsys.hsv_to_rgb((h + 0.08) % 1, min(1, s * 1.1), min(1, v * 1.25 + 0.05))
    return {**p, 'primary': '#%02x%02x%02x' % tuple(round(c * 255) for c in new), 'accent': '#ffc93c'}


manifest = json.load(open(os.path.join(APPROVED, 'manifest.json'), encoding='utf8'))
have = {a['id']: a for a in manifest}
pictures_in = lambda folder: {f[:-4].lower(): f for f in os.listdir(folder) if f.lower().endswith('.png')} if os.path.isdir(folder) else {}
faces, promoted_faces = pictures_in(SOURCE), pictures_in(PROMOTED)


def portrait(name, promoted=False, pid=None):
    """Puts the portrait with the finished pictures, without its green. Done again when a newer one is put in the folder."""
    f = (promoted_faces if promoted else faces).get(name.lower())
    pid = pid or f'portrait_{slug(name)}{"_promoted" if promoted else ""}'
    if not f:
        return pid if pid in have else None
    path = os.path.join(PROMOTED if promoted else SOURCE, f)
    entry = have.get(pid)
    rel = entry['file'] if entry else f'/assets/approved/portraits/{pid}.png'
    out = os.path.join(ROOT, 'public' + rel)
    if entry and os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(path):
        return pid
    img = finished(path)
    img.save(out, optimize=True)
    now = {'width': img.width, 'height': img.height, 'createdAt': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')}
    if entry:
        entry.update(now)
    else:
        style = max((a.get('styleVersion', 1) for a in manifest), default=1)
        have[pid] = {'id': pid, 'category': 'portraits', 'file': rel, 'prompt': '', 'tags': [], 'usageCount': 0, 'styleVersion': style, **now}
        manifest.append(have[pid])
    return pid


old = {c['id']: c for c in read('characters.json')}
progress = {r['Name']: r for r in table(book['Level Progression'], 'Role')}
heroes = []
for r in table(book['Characters'], 'Role'):
    name, cid = r['Name'], slug(r['Name'])
    stats, steps = sheet_stats[name], progress[name]
    ready = str(r['Joins Promoted?'] or '').strip().lower() == 'yes' or name in JOINS_PROMOTED
    words = str(r['Weapon']).lower()
    weapons = [k for word, k in WEAPON_WORDS if word in words]
    # A rapier is a light blade, a greatsword is a sword.
    kit = {'className': r['Promoted Class'] if ready else r['Starting Class'], 'weapons': weapons, 'skills': [], 'passives': []}
    learn(name, steps['Starts With'], False, kit)
    learn(name, steps['Levels 2-19 (Any Time)'], False, kit)
    for col in ('Right at Promotion', 'Levels 20-30 (Promoted)', 'Big Finish 31-40 (Promoted)'):
        learn(name, steps[col], True, kit)
    # Built at headquarters, not learned from a level.
    kit['skills'] = [s for s in kit['skills'] if s['skillId'] != 'the_big_one']
    kit['growth'] = {k: odds['body' if k in ('hp', 'mp') else 'rest'][stats['ratings'][k]] for k, _ in STATS}
    kit['favorite'] = stats['favorite']
    if 'none' in weapons:
        kit['fists'] = bonuses('none', name)
    if ready:
        kit['startsPromoted'] = True
    level = JOIN_LEVEL.get(name, 20) if ready else 1
    usual = {k: sum(i * p for i, p in enumerate(kit['growth'][k])) * (level - 1) for k, _ in STATS}
    numbers = {k: START_NOW.get(name, stats['start']).get(k, stats['start'][k]) + round(usual[k]) for k, _ in STATS}
    kept = old.get(cid, {})
    face = kept.get('portraitAssetId')
    # One made in the Workbench is left alone.
    if not face or face.startswith('portrait_'):
        face = portrait(name)
    palette = kept.get('spritePalette') or (colours_of(os.path.join(SOURCE, faces[name.lower()])) if name.lower() in faces else {'primary': '#7a5c34', 'secondary': '#6e4624', 'cape': '#8c3b2e', 'accent': '#e0b040'})
    role = r['Role']
    first = next((w for w in weapons if w != 'none'), None)
    hero = {
        # What the Workbench may decide.
        'spritePalette': palette,
        'portraitMood': 'mage' if role == 'Mage' else 'healer' if role == 'Healer' else 'hero',
        'joins': 'start' if name == LEADER or name in START_WITH else 'ask',
        'minBond': 0, 'startBond': 0,
        'quote': '',
        **({'gear': {'weaponId': slug(STARTER_WEAPONS[first])}} if first else {}),
        **({'creature': True, 'hitLook': 'sting', 'travel': 'charge'} if name == 'Puff' else {}),
        **({'hitLook': 'bite'} if name == 'Kados' else {}),
        **kept,
        # What the sheet decides.
        'id': cid, 'name': name, 'faction': 'player', 'isLeader': name == LEADER, 'isBoss': False,
        'level': level, 'disciplines': [], 'kit': kit,
        'movementClass': 'flyer' if r['Flies?'] == 'Yes' else 'swimmer' if 'swims' in str(r['Terrain'] or '').lower() else 'foot',
        'weaponRange': [1, 1],
        'stats': {**numbers, 'mov': int(r['Speed (Tiles)'])},
        **({'portraitAssetId': face} if face else {}),
    }
    if ready:
        hero.pop('promotions', None)
    else:
        was = (kept.get('promotions') or [{}])[0]
        hero['promotions'] = [{'look': 'colors', 'palette': promoted_colours(palette), **was, 'disciplineId': 'promoted', 'name': r['Promoted Class']}]
        new_face = was.get('portraitAssetId')
        if not new_face or new_face.startswith('portrait_'):
            new_face = portrait(name, True)
        if new_face:
            hero['promotions'][0]['portraitAssetId'] = new_face
    heroes.append(hero)

heroes.sort(key=lambda h: not h['isLeader'])
missing = [h['name'] for h in heroes if 'portraitAssetId' not in h]
extra = [f for n, f in faces.items() if n not in {h['name'].lower() for h in heroes}]
missing += [f'{h["name"]} (promoted)' for h in heroes if h.get('promotions') and 'portraitAssetId' not in h['promotions'][0]]
extra += [f for n, f in promoted_faces.items() if n not in {h['name'].lower() for h in heroes if h.get('promotions')}]

if problems:
    print('Nothing was changed. Fix these first:')
    for p in problems:
        print('  -', p)
    sys.exit(1)

write(os.path.join(DATA, 'skills.json'), list(skills.values()))
write(os.path.join(DATA, 'items.json'), items)
write(os.path.join(DATA, 'characters.json'), heroes + [c for c in old.values() if c['faction'] == 'enemy'])
write(os.path.join(APPROVED, 'manifest.json'), manifest)

waits = [s['name'] for s in skills.values() if s.get('soon')]
print(f'Loaded {len(heroes)} heroes, {len(skills)} skills and {len(items)} items.')
if waits:
    print(f'{len(waits)} skills wait for their rules: {", ".join(waits)}.')
print(f'Items not in the game yet: {", ".join(waiting)}.')
if extra:
    print(f'Portraits that belong to nobody: {", ".join(extra)}.')
if missing:
    print(f'No portrait yet: {", ".join(missing)}.')
