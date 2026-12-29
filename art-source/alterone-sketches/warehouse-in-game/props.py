from pl import *
from concurrent.futures import ThreadPoolExecutor
T='C:/Coding/shining-tactics/public/assets/approved/tiles/house_'
r=Image.new('RGBA',(256,256))
for i,n in enumerate('barrels table bookcase armchair hearth desk plant shelf bed forge anvil tool_rack potion_shelf oven bread_shelf loom'.split()): x=Image.open(T+n+'.png').convert('RGBA'); r.alpha_composite(x,((i%4)*64,(i//4)*64))
A=['a round copper brewing kettle over a small fire with foam on top','three wooden beer kegs stacked in a pyramid','one wooden beer keg lying on a stand with a brass tap','a small round table with foaming beer mugs',
'a home-made straw training dummy on a wooden pole with outstretched arms','a home-made straw training dummy wearing an old dented helmet','a straw training dummy with two arrows stuck in it','a round archery target on a wooden stand with arrows in it',
'a tall leaning pile of colourful old books','a small pile of books with one open book on top','a big iron cooking pot of vegetable stew over a small fire','a leather punching bag hanging from a wooden frame',
'one plain wooden crate','two wooden crates stacked on each other','a tall iron candle stand with five burning candles','an open wooden crate full of straw and apples']
B=['one plain wooden bunk bed with two beds above each other and a red patchwork quilt','a framed little painting of a mountain landscape, only the frame, seen flat from the front','a framed little painting of a sailing ship, only the frame, seen flat from the front','a framed little painting of a bunch of flowers, only the frame, seen flat from the front']
def go(a):
    k,L,n=a; c=4 if len(L)>4 else 2
    try:
        x=make('/v2/generate-image-v2',dict(description=f'Sheet of separate furniture and props for a cosy fantasy village game, {c} columns and {c} rows, one single object centred in each square with a clear empty gap around it, never touching another object. Seen from the front and slightly from above, the same size and pixel style as the example. From left to right, top to bottom: '+'; '.join(f'{i+1}) {w}' for i,w in enumerate(L))+f'. No people, no text, no floor, no shadow on the ground. {STYLE}',image_size=dict(width=c*64,height=c*64),no_background=True,target_palette=dict(colors=style['palette']),seed=random.randrange(10**9),reference_images=[ref(r,'The furniture this must belong to: match the size, angle, outline, colours and amount of detail exactly.')]))
        snap(x[0]).save(f'faces/prop_{k}{n}.png'); print(k,n,x[0].size,flush=True)
    except Exception as e: print('ERR',a[0],e,flush=True)
J=[('a',A,0),('a',A,1),('b',B,0)]
with ThreadPoolExecutor(3) as ex: list(ex.map(go,J))
o=Image.new('RGB',(2100,700),'#8a6340')
for i,(k,_,n) in enumerate(J):
    try: x=Image.open(f'faces/prop_{k}{n}.png').resize((690,690),0); o.paste(x,(i*700+5,5),x)
    except Exception as e: print(e)
o.save('props.png'); print(call('/v2/balance')[1].get('credits'))
