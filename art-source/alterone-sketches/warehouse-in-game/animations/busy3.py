import sys,random,glob,concurrent.futures as cf
sys.path.insert(0,'.')
from pl import *
def anim(n,first,act,frames=8):
    x=make('/v2/animate-with-text-v3',dict(first_frame=png(first),last_frame=png(first),action=act+' Stays on the same spot. The same face, clothes, colours and size all the time, whole body inside the picture. No effects.',frame_count=frames,no_background=True,write_out_short_action=False,seed=random.randrange(1,10**9)))
    for i,p in enumerate(x): p.save(f'busy/A_{n}_{i:02d}.png')
    return n,len(x)
J=[('cook',Image.open('busy/cook_3.png').convert('RGBA'),'A happy cook stirs a big pot in front of him: both hands hold the top of the long wooden spoon and move it round in a wide slow circle, to the left, to the front, to the right and back, his shoulders and hat sway along.'),
('water',Image.open('busy/water_1.png').convert('RGBA'),'Gently waters flowers to the right: tips the watering can down so the water pours out, sways it slowly a little left and right, then lifts it a little so the water becomes thin, and returns to the first pose. Hair sways softly.')]
b=call('/v2/balance')[1]['credits']['usd']
with cf.ThreadPoolExecutor(2) as e: print([f.result() for f in [e.submit(anim,*j) for j in J]])
print('cost',b-call('/v2/balance')[1]['credits']['usd'])
# bag apart from its stand
B=img('prop_punching_bag'); B.save('busy/bag_src.png')
o=Image.new('RGB',(9*130+1000,2*132+600),'#a07a4e')
for r,n in enumerate(('cook','water')):
    for i,f in enumerate(sorted(glob.glob(f'busy/A_{n}_*.png'))): p=Image.open(f).convert('RGBA').resize((128,128),0); o.paste(p,(i*130,r*132),p)
p=B.resize((576,576),0); o.paste(p,(0,270),p); d=ImageDraw.Draw(o)
for k in range(0,64,8): d.line((k*9,270,k*9,846),fill='#fff'); d.line((0,270+k*9,576,270+k*9),fill='#fff')
o.save('busy/all4.png')
