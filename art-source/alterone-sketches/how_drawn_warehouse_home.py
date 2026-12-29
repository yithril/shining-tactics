import sys; src=open('stages.py').read(); exec(src[:src.index('# ---- 1 warehouse')])
import concurrent.futures as cf
OUT=sys.argv[1]+'/home/'; SZ=(1100,1150)
def new():
    m=Map(22,23); m.im=Image.new('RGBA',(22*T,23*T)); return m
def save(m,n): m.im.resize(SZ,Image.LANCZOS).quantize(256,method=Image.Quantize.FASTOCTREE).save(OUT+n+'.png',optimize=True)
def art(w,h): a=Image.new('RGBA',(w,h)); return a,ImageDraw.Draw(a)
def up(a): return a.resize((a.width*2,a.height*2),0)
O='#1d1418'
def dummy(kind=0):
    a,e=art(32,40); e.rectangle((14,24,17,38),fill='#6b4426',outline=O); e.rectangle((8,37,23,39),fill='#6b4426',outline=O); e.rectangle((3,14,28,18),fill='#d9b45a',outline=O)
    e.rounded_rectangle((9,12,22,29),3,fill='#e3c06a',outline=O); e.ellipse((10,1,21,13),fill='#e9cd84',outline=O)
    for y in(17,24): e.line((10,y,21,y),fill='#8a4a2a',width=1)
    for x in(1,30): e.line((x,13,x,19),fill='#e3c06a')
    e.point([(13,6),(18,6)],fill=O)
    if kind==0: e.line((13,10,18,10),fill=O)
    if kind==1: e.arc((12,7,19,12),180,360,fill=O); e.polygon([(9,3),(22,3),(16,-3)],fill='#5c6b8a',outline=O)
    if kind==2: e.line((14,20,26,10),fill='#7a4a28'); e.line((25,9,28,12),fill='#fff'); e.line((12,26,2,30),fill='#7a4a28'); e.line((13,10,18,9),fill=O)
    return up(a)
def target():
    a,e=art(30,38); e.line((6,37,14,4),fill='#6b4426',width=2); e.line((23,37,15,4),fill='#6b4426',width=2)
    for r,c in((13,'#f0e6cc'),(9,'#b23a3f'),(5,'#f0e6cc'),(2,'#b23a3f')): e.ellipse((15-r,15-r,15+r,15+r),fill=c,outline=O)
    e.line((16,14,25,8),fill='#7a4a28',width=1); e.line((11,18,3,12),fill='#7a4a28'); e.line((24,7,27,8),fill='#fff'); return up(a)
def keg():
    a,e=art(30,28); e.rectangle((3,23,27,27),fill='#5b3520',outline=O); e.ellipse((3,1,27,25),fill='#8d5a30',outline=O); e.ellipse((6,4,24,22),fill='#b98048',outline='#5b3520')
    for x in(10,15,20): e.line((x,5,x,21),fill='#8d5a30')
    e.rectangle((14,17,16,23),fill='#f0c44d',outline=O); return up(a)
def kettle():
    a,e=art(34,42); e.rectangle((6,34,28,41),fill='#6d7488',outline=O); e.polygon([(10,36),(14,30),(17,34),(21,29),(24,36)],fill='#ffb52e'); e.rounded_rectangle((4,12,30,33),6,fill='#c9753a',outline=O); e.rectangle((7,14,9,30),fill='#eca566'); e.ellipse((4,8,30,17),fill='#8d4a24',outline=O); e.ellipse((8,10,26,15),fill='#f5dc9a')
    for x,y in((12,3),(18,0),(23,4)): e.ellipse((x,y,x+4,y+4),fill='#ffffffaa')
    return up(a)
def books(n,seed=1):
    a,e=art(20,24); r=random.Random(seed); y=22
    for i in range(n): w=r.randint(11,16); x=r.randint(1,3); e.rectangle((x,y-4,x+w,y),fill=r.choice(['#8f2230','#2d4578','#1f7a55','#6b3f8c','#c9913a']),outline=O); e.line((x+2,y-2,x+w-2,y-2),fill='#f3e8cd'); y-=4
    return up(a)
def pot():
    a,e=art(30,32); e.polygon([(6,30),(11,22),(15,27),(19,21),(24,30)],fill='#ffb52e'); e.rounded_rectangle((4,9,26,26),7,fill='#4b4f5e',outline=O); e.ellipse((4,6,26,14),fill='#2f323d',outline=O); e.ellipse((7,8,23,13),fill='#c96a3a')
    for x,c in((10,'#6db05a'),(15,'#f0c44d'),(19,'#6db05a')): e.rectangle((x,9,x+2,10),fill=c)
    return up(a)
def bench():
    a,e=art(64,38)
    for x in(4,56): e.rectangle((x,20,x+4,36),fill='#5b3520',outline=O)
    e.rectangle((1,16,62,24),fill='#a06a3c',outline=O)
    for x,y,r,c in((12,10,6,'#c9913a'),(21,13,3,'#9aa0ae'),(50,11,5,'#9aa0ae')): e.ellipse((x-r,y-r,x+r,y+r),fill=c,outline=O); e.ellipse((x-1,y-1,x+1,y+1),fill=O)
    e.polygon([(29,15),(41,9),(41,17)],fill='#d89a3a',outline=O); e.rectangle((26,12,32,16),fill='#6b4426',outline=O); e.rectangle((44,25,55,34),fill='#b23a3f',outline=O); return up(a)
def lay(n,f): m=new(); f(m); save(m,n); return n
def fig(n): x=Image.open('faces/map_'+n+'.png'); return x.crop((64,0,128,64))
def base(m):
    m.fill('grass_calm',0,0,22,23); m.floor(3,2,16,18); shell(m,3,16,20,'inside_plaster','wall_grey',10,'#4a2f1c'); Q=['bed','bed_blue','bed_green']
    for i,c in enumerate((3,4,5,6,7,8,13,14,15,16,17,18)): bunk(m,c,2,Q[i%3])
    for i,(c,r) in enumerate(((3,5),(4,5),(17,5),(18,5),(3,7),(18,7))): bunk(m,c,r,Q[(i+1)%3])
    m.put(I('hearth'),10.5,1)
    for c,r in((6,5),(10,4),(14,5),(6,7),(10,7),(14,7)): table(m,c,r)
    for c,r in((4.4,1.2),(7.6,1.2),(12.4,1.2),(16.6,1.2),(6.6,20.2),(15.4,20.2)): m.crack(c,r)
    block(m,'rug_red',8,10); hero(m,'amos',10.5,17,2); hero(m,'truffles',12.1,3); hero(m,'fizzle',13.6,8.6)
    m.row('counter',4,18,3); m.put(fig('aurora_1'),5,17); altar(m,15,17); m.put(fig('andrews_1'),14,17.8)
def cr(L):
    def f(m):
        for c,r,n in L: crate(m,c,r,n) if n else m.put(I('barrels'),c,r)
    return f
def beer(m):
    m.put(kettle(),3,9.6); 
    for c,r in((4.3,10.1),(5.3,10.1),(4.8,9.4)): m.put(keg(),c,r)
    table(m,4,11.6); m.label("Thane's brewery",5,13.1,26)
def train(m):
    m.nine('rug_green',3,14,0,0) if 0 else None
    for i,(c,r) in enumerate(((3.1,14),(4.4,14.3),(5.7,14))): m.put(dummy(i),c,r)
    m.put(target(),6.9,13.9)
    e=D(m)
    for _ in range(26): x,y=(3.2+rnd.random()*4.4)*T,(15.1+rnd.random()*.45)*T; e.line((x,y,x+rnd.randint(-9,9),y+4),fill='#e3c06a',width=2)
    m.label("Aldric's training corner",5.6,16.1,26)
def lib(m):
    m.nine('rug_blue',15,10,4,3); m.put(I('bookcase'),15,9); m.put(I('bookcase_plants'),16,9); m.put(I('bookcase'),17,9); m.put(I('armchair'),17,10.6)
    for c,r,n,q in((15.1,10.9,5,2),(15.8,11.3,3,3),(18.2,10.9,4,5),(18.2,9.4,5,8)): m.put(books(n,q),c,r)
    m.label("Nyala's library",17,13.1,26)
def cook(m):
    m.put(pot(),9.3,2.2); m.put(I('herb_rack'),9.2,1); m.put(I('bread_shelf'),12,1); m.put(I('fruit'),13.2,3.4); m.label("Truffles' stew pot",6.9,3.75,26)
def fizz(m): m.put(bench(),15.6,13.9); m.put(I('tool_rack'),17.7,14); m.label("Fizzle's workbench",16.9,15.7,26)
def green(m):
    for c,r,n in((17.2,17.6,'plant'),(18,18.6,'fern'),(13,18.7,'fern'),(3,16.8,'plant'),(9,15.6,'plant'),(12.2,15.6,'fern')): m.put(I(n),c,r)
    for c in(4,17): m.put(I('window_flowers'),c,20)
    m.label("Kel's plants",17.3,19.7,26)
def cosy(m):
    e=D(m)
    # mended wall, pictures and a clothes line
    for c,col in((4.1,'#5aa5e0'),(7.3,'#6db05a'),(12.95,'#e58a92'),(16.3,'#f0c44d')):
        x,y=int(c*T),int(1.12*T); e.rectangle((x,y,x+50,y+36),fill=col,outline='#6b4426',width=6); e.ellipse((x+17,y+10,x+31,y+24),fill='#fff3c8')
    x0,y0,x1=int(5.1*T),int(5.0*T),int(8.9*T); e=D(m); 
    for i,(c,r) in enumerate(((6,5),(14,5),(6,7),(14,7))): x,y=int((c+1)*T),int(r*T)+6; e.rectangle((x-5,y-14,x+5,y+4),fill='#fff3c8',outline=K); e.ellipse((x-4,y-24,x+4,y-13),fill='#ffb52e')
    for c,r,q in((9,8.2,'armchair_red'),(12,8.2,'armchair')): m.put(I(q),c,r)
def bunt(m):
    e=D(m); import math; cols=['#c92e3a','#f0c44d','#3f7fb0','#6db05a','#8a5ab0']
    P=[(3*T+k*16*T/32,8.55*T+34*abs(math.sin(k*math.pi/8))) for k in range(33)]; e.line(P,fill='#f3e8cd',width=3)
    for i,(x,y) in enumerate(P[:-1]): x+=8; y+=2; e.polygon([(x,y),(x+20,y),(x+10,y+26)],fill=cols[i%5],outline=O)
    m.label("Jaxwin's party flags",11,9.75,26)
jobs=dict(base=base,crates_a=cr([(3,10,2),(4,10,1),(3,11,1),(4,11,0)]),crates_b=cr([(3,14,2),(4,14,2),(5,14,1)]),crates_c=cr([(18,10,2),(17,11,1),(18,11,1),(17,10,0)]),crates_d=cr([(18,14,2),(17,14,1),(16,14,0)]),beer=beer,train=train,lib=lib,cook=cook,fizz=fizz,green=green,cosy=cosy,bunt=bunt,
 webs=lambda m:[web(m,3.02,1.2,1),web(m,18.98,1.2,-1),web(m,18.95,19.0,-1,34)])
for n,f in jobs.items(): lay(n,f)
m=new(); base(m); m.im.convert('RGB').resize(SZ,1).save(OUT+'base.jpg',quality=88)
# banners
def ban(n,bg,rim,f):
    a,e=art(36,54); e.line((1,2,34,2),fill='#6b4426',width=3); e.polygon([(4,4),(31,4),(31,50),(18,43),(4,50)],fill=bg,outline=O); e.line([(6,5),(6,46),(18,40),(29,46),(29,5)],fill=rim,width=1); f(e); a.resize((144,216),0).save(OUT+'ban_'+n+'.png')
def dawn(e):
    import math
    for q in range(180,361,30): e.line((18,27,18+11*math.cos(math.radians(q)),27+11*math.sin(math.radians(q))),fill='#f7d774',width=1)
    e.pieslice((11,20,25,34),180,360,fill='#f0c44d',outline=O); e.line((8,28,28,28),fill='#f6ecd2',width=2); e.line((11,31,25,31),fill='#f6ecd2')
def cross(e): e.line((10,14,26,34),fill='#dfe5f5',width=2); e.line((26,14,10,34),fill='#a06a3c',width=2); e.line((21,31,27,27),fill='#f0c44d',width=2); e.ellipse((23,10,29,16),fill='#5aa5e0',outline=O)
def mouse(e):
    for x in(8,20): e.ellipse((x,12,x+8,20),fill='#dfe5f5',outline=O)
    e.polygon([(10,18),(26,18),(18,34)],fill='#dfe5f5',outline=O); e.point([(15,23),(21,23)],fill=O); e.rectangle((17,31,19,33),fill='#e58a92')
def cheese(e):
    e.polygon([(8,28),(27,16),(27,28)],fill='#f7d774',outline=O); e.rectangle((8,28,27,34),fill='#f0c44d',outline=O)
    for x,y in((13,30),(20,24),(23,30)): e.ellipse((x,y,x+3,y+3),fill='#c9913a')
def mug(e): e.rectangle((11,18,22,33),fill='#c9853a',outline=O); e.arc((20,21,28,30),270,90,fill='#dfe5f5',width=2); [e.ellipse((x,13,x+6,20),fill='#fff',outline=O) for x in(9,14,19)]; e.rectangle((11,17,22,19),fill='#fff')
def fish(e):
    import math
    for q in range(0,360,30): e.line((18,24,18+12*math.cos(math.radians(q)),24+12*math.sin(math.radians(q))),fill='#fff3c8')
    e.ellipse((9,15,27,33),fill='#ef7a3a',outline=O); e.line((12,19,16,21),fill=O); e.line((24,19,20,21),fill=O); e.point([(14,22),(22,22)],fill=O); e.arc((14,25,22,31),180,360,fill=O)
def pig(e): e.ellipse((8,16,28,35),fill='#f2a0ab',outline=O); e.ellipse((13,25,23,31),fill='#e07a8a',outline=O); e.point([(16,28),(20,28),(13,22),(23,22)],fill=O); e.rectangle((12,13,24,17),fill='#fff',outline=O); e.ellipse((10,7,26,15),fill='#fff',outline=O)
def patch(e):
    for i,(x,y) in enumerate(((7,6),(18,6),(7,17),(18,17),(7,28),(18,28))): e.rectangle((x,y,x+10,y+10),fill=['#c92e3a','#3f7fb0','#6db05a','#8a5ab0','#ef7a3a','#2d4578'][i],outline='#f3e8cd')
    e.pieslice((9,14,27,32),180,360,fill='#f0c44d',outline=O); e.line((8,23,28,23),fill='#fff3c8',width=2)
for a in(('dawn','#26366b','#f0c44d',dawn),('cross','#7c2632','#f0c44d',cross),('mouse','#1f5c46','#dfe5f5',mouse),('cheese','#3f7fb0','#f7d774',cheese),('mug','#6b3f2a','#f3e8cd',mug),('fish','#1f8a8a','#fff3c8',fish),('pig','#6db05a','#fff',pig),('patch','#8d5a30','#f3e8cd',patch)): ban(*a)
# check picture
c=Image.open(OUT+'base.png').convert('RGBA')
for n in'beer train lib cook fizz green cosy bunt'.split(): c.alpha_composite(Image.open(OUT+n+'.png').convert('RGBA'))
b=Image.open(OUT+'ban_dawn.png').resize((78,117),1); 
for x in(6.75,13.95): c.alpha_composite(b,(int(x*50),int(10.6*50)))
c.convert('RGB').save(sys.argv[1]+'/home_check.png'); o=Image.new('RGB',(8*150,220),'#d9c9a0')
for i,n in enumerate('dawn cross mouse cheese mug fish pig patch'.split()): x=Image.open(OUT+'ban_'+n+'.png'); o.paste(x,(i*150+3,2),x)
o.save(sys.argv[1]+'/bans.png')
