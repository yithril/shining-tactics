import sys,random,concurrent.futures as cf
sys.path.insert(0,'.')
from pl import *
from busy1 import SH
for c in chars():
    if c['id'] in('jabari','kel','rikki_tikki'): SH[c['id']]=c['assetId']; print(c['id'],c['assetId'],(c.get('gear') or {}).get('weaponId'),c.get('raceId') or c.get('race'))
def cc(h,r,c): return img(SH[h]).crop((c*64,r*64,c*64+64,r*64+64))
def anim(n,first,act,frames=8,loop=True):
    first=first.convert('RGBA')
    x=make('/v2/animate-with-text-v3',dict(first_frame=png(first),action=act+' Stays on the same spot. The same face, clothes, colours and size all the time, whole body inside the picture. No effects.',frame_count=frames,no_background=True,write_out_short_action=False,seed=random.randrange(1,10**9),**(dict(last_frame=png(first)) if loop else {})))
    for i,p in enumerate(x): p.save(f'busy/A_{n}_{i:02d}.png')
    return n,len(x),x[0].size
def still(n,h,r,w,extra=''):
    d=f'One single small map figure of this exact character, {w}. Same size, same place in the picture and same proportions as in the first reference. Same face, clothes and colours. No furniture, no pot, no ground, no shadow, no weapon. {STYLE}'
    x=make('/v2/generate-image-v2',dict(description=d,image_size=dict(width=64,height=64),no_background=True,target_palette=dict(colors=style['palette']),seed=random.randrange(10**9),reference_images=[ref(cc(h,r,1),'The same character on the map. Match its size, view, face, clothes and colours exactly.'),ref(cc(h,0 if r else 1,1),'The same character from another side.')]))
    for i,p in enumerate(x): p.save(f'busy/{n}_{i}.png')
    return n,len(x)
def prop(n,w):
    x=make('/v2/generate-image-v2',dict(description=f'{w}. One single object for a cosy village game map, seen from the front and slightly from above, filling most of the picture, the whole object inside the picture. No ground, no shadow, no person. {STYLE}',image_size=dict(width=64,height=64),no_background=True,target_palette=dict(colors=style['palette']),seed=random.randrange(10**9),reference_images=[ref(img('house_armchair'),'Only the drawing style, view and outline. Do not draw a chair.')]))
    for i,p in enumerate(x): p.save(f'busy/{n}_{i}.png')
    return n,len(x)
J=[
(anim,'rikki',cc('rikki_tikki',1,1),'A small fighter training on a punching bag that hangs just to the right: raises both fists, throws a fast straight punch to the right with the whole arm stretched out, pulls back, throws a second punch to the right with the other fist, then returns to the first pose.'),
(anim,'thane',Image.open('busy/thane_0.png'),'A cheerful dwarf toasts with a friend to the right: swings his beer mug up and forward to the right so it clinks, foam splashes a little, then brings the mug to his mouth, takes a deep drink with his head tilted back, and lowers it to the first pose.',12),
(anim,'grum',Image.open('busy/grum_4.png'),'A big orc toasts with a friend to the right: swings his beer mug up and forward to the right so it clinks, foam splashes a little, then brings the mug to his mouth, takes a deep drink with his head tilted back, and lowers it to the first pose.',12),
(anim,'nyala',Image.open('busy/nyala_2.png'),'Sits quietly and reads a book in her lap: her eyes move along the page, one hand turns a page of the book from right to left, she blinks and her tail tip sways gently. The body stays seated and still.'),
(still,'cook','truffles',0,'seen from the front, facing the viewer, both hands together in front of his chest holding the top end of a long wooden cooking spoon that points straight down in front of his belly, looking down happily at what he is stirring'),
(still,'water','kel',1,'standing and seen exactly from the side, facing right, holding a small copper watering can with both hands stretched forward and tipping it to the right to water plants, a gentle smile'),
(anim,'jabari',cc('jabari',1,1),'A warrior training on a straw dummy that stands just to the right: steps in, winds up and strikes hard to the right with a stretched arm, then a second blow with the other arm, then returns to the first pose.'),
(prop,'g_box','A long wooden flower box full of colourful blooming flowers: pink, yellow, white and violet, with fresh green leaves hanging over the edge'),
(prop,'g_trellis','A tall wooden garden trellis in a planter, covered in climbing pink roses and green ivy'),
(prop,'g_pots','A small group of clay pots standing close together with different blooming flowers: purple lavender, a tall sunflower and red tulips'),
]
b=call('/v2/balance')[1]['credits']['usd']
with cf.ThreadPoolExecutor(5) as e:
    for f in [e.submit(*j) for j in J]:
        try: print(f.result(),flush=True)
        except Exception as x: print('ERR',str(x)[:300],flush=True)
print('cost',b-call('/v2/balance')[1]['credits']['usd'])
import glob
def sheet(rows,out):
    o=Image.new('RGB',(16*130,len(rows)*132),'#a07a4e')
    for r,fs in enumerate(rows):
        for i,f in enumerate(fs[:16]): p=Image.open(f).convert('RGBA').resize((128,128),0); o.paste(p,(i*130,r*132),p)
    o.save(out)
num=lambda n:sorted(glob.glob(f'busy/{n}_[0-9]*.png'),key=lambda f:int(re.findall(r'(\d+)\.png',f)[0]))
sheet([sorted(glob.glob(f'busy/A_{n}_*.png')) for n in('rikki','jabari','thane','grum','nyala')],'busy/all2.png')
sheet([num(n) for n in('cook','water','g_box','g_trellis','g_pots')],'busy/all3.png')
