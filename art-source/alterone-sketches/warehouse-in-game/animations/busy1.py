import sys,random,concurrent.futures as cf
sys.path.insert(0,'.')
from pl import *
SH={'truffles':'set__truffles__map_my8dswpv0','thane':'set__toren__map_my6myrcy0','grum':'set__grum__map_my8eqene0','nyala':'set__nyala__map_my87kwvn0'}
def c64(h,r,c): s=img(SH[h]); return s.crop((c*64,r*64,c*64+64,r*64+64))
W={
'truffles':('side','standing and seen exactly from the side, facing right, holding a long wooden cooking spoon with both hands in front of him, the spoon slanting down to the right as if into a big pot that is NOT drawn'),
'thane':('side','standing and seen exactly from the side, facing right, one arm stretched forward at chest height holding a big wooden beer mug with white foam'),
'grum':('side','standing and seen exactly from the side, facing right, one arm stretched forward at chest height holding a big wooden beer mug with white foam'),
'nyala':('front','sitting down as if on a low seat that is NOT drawn, seen from the front, knees bent toward the viewer, feet hanging, holding a large open book with cream pages in her lap with both hands and looking down at it, calm and cosy'),
}
def go(h):
    v,w=W[h]; r=1 if v=='side' else 0
    d=f'One single small map figure of this exact character, {w}. Same size, same place in the picture and same proportions as in the first reference. Same face, clothes and colours. No furniture, no pot, no table, no ground, no shadow, no weapon. {STYLE}'
    refs=[ref(c64(h,r,1),'The same character on the map. Match its size, view, face, clothes and colours exactly.'),ref(c64(h,0 if r else 1,1),'The same character from another side.')]
    if h=='nyala': refs.append(ref(img('house_armchair'),'Only for size: she must fit sitting on the seat of this chair. Do not draw the chair.'))
    x=make('/v2/generate-image-v2',dict(description=d,image_size=dict(width=64,height=64),no_background=True,target_palette=dict(colors=style['palette']),seed=random.randrange(10**9),reference_images=refs))
    for i,p in enumerate(x): p.save(f'busy/{h}_{i}.png')
    return h,len(x)
if __name__=='__main__':
    b=call('/v2/balance')[1]['credits']['usd']
    with cf.ThreadPoolExecutor(4) as e:
        for f in [e.submit(go,h) for h in W]:
            try: print(f.result(),flush=True)
            except Exception as x: print('ERR',x)
    print('cost',b-call('/v2/balance')[1]['credits']['usd'])
    o=Image.new('RGB',(16*130,4*132),'#a07a4e')
    import glob
    for r,h in enumerate(W):
        for i in range(16):
            try: p=Image.open(f'busy/{h}_{i}.png').convert('RGBA').resize((128,128),0); o.paste(p,(i*130,r*132),p)
            except FileNotFoundError: pass
    o.save('busy/all1.png')
