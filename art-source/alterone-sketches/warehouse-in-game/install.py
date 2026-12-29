import json,sys,os,random; sys.path.insert(0,'.'); sys.path.insert(0,'C:/Coding/shining-tactics/scripts')
from kit2 import I,T,R; from PIL import Image,ImageDraw; import numpy as np
import cut_portrait
RD='C:/Coding/shining-tactics/src/data/'; NOW='2026-12-29T22:00:00.000Z'; K='#1d1418'
def rd(p): return json.load(open(p,encoding='utf8'))
def wr(p,d,raw): 
    s=json.dumps(d,ensure_ascii=False,indent=2)+('\n' if raw.endswith('\n') else ''); open(p,'w',encoding='utf8',newline='').write(s.replace('\n','\r\n') if '\r\n' in raw else s)
RAW={n:open(RD+n+'.json',encoding='utf8',newline='').read() for n in('tiles','town_maps','story_flags','characters')}; MP=R+'manifest.json'; MR=open(MP,encoding='utf8',newline='').read()
man=json.loads(MR); tiles=json.loads(RAW['tiles']); maps=json.loads(RAW['town_maps']); flags=json.loads(RAW['story_flags']); chars=json.loads(RAW['characters'])
man=[a for a in man if not a['id'].startswith(('hq_','prop_')) and a['id'] not in('portrait_aurora','portrait_friar_andrews','villager_aurora','villager_friar_andrews')]; tiles=[t for t in tiles if not (t.get('assetId') or '').startswith('hq_')]; maps=[m for m in maps if m['id']!='alterone_warehouse']; flags=[f for f in flags if not f['id'].startswith('home_')]
def asset(i,cat,im,words):
    d=R+cat; os.makedirs(d,exist_ok=True); im.save(f'{d}/{i}.png',optimize=True)
    man.append(dict(id=i,category=cat,file=f'/assets/approved/{cat}/{i}.png',width=im.width,height=im.height,prompt=words,createdAt=NOW,tags=[],usageCount=0,styleVersion=2)); return i
used={t['code'] for t in tiles}; pool=[c for c in map(chr,range(0x100,0x17f)) if c not in used]
def tile(key,name,im,foot=None,sett='Furniture',**kw):
    im=im.convert('RGBA'); a=np.array(im); px=a[a[...,3]>200][:,:3]; q=lambda p:'#%02x%02x%02x'%tuple(int(v) for v in np.percentile(px,p,axis=0)); c=pool.pop(0)
    tiles.append(dict(id=key,name=name,code=c,defBonusPct=0,moveCosts=dict(foot=foot,mounted=foot,flyer=foot,aquatic=None),transforms={},revertHazard='none',palette=dict(base=q(50),accent=q(25),highlight=q(80)),assetId=asset('hq_'+key,'tiles',im,name),set=sett,**kw)); return c
C={t['id']:t['code'] for t in tiles}
# bunks
def bunk(q):
    a=Image.new('RGBA',(64,96)); a.alpha_composite(I(q),(0,32)); a.alpha_composite(I(q),(0,0)); d=ImageDraw.Draw(a)
    for x in(7,53): d.rectangle((x,8,x+4,93),fill='#5b3520',outline=K)
    return a
for k,q,n in(('bunk_red','bed','red'),('bunk_blue','bed_blue','blue'),('bunk_green','bed_green','green')): C[k]=tile(k,f'Bunk bed, {n} quilts',bunk(q),stands=True)
# a long table with cups: left end, middle, right end
def longtable():
    s=np.array(I('counter'))[16:33].copy(); a=Image.new('RGBA',(192,64)); d=ImageDraw.Draw(a)
    for x in(12,172): d.rectangle((x,40,x+7,61),fill='#4a2a1a',outline=K)
    top=Image.fromarray(s).crop((6,0,186,17)).resize((184,24),0); a.paste(top,(4,16)); d.rectangle((4,16,187,46),outline=K,width=2); d.rectangle((6,40,185,45),fill='#573822')
    for x,y in((24,14),(46,20),(84,15),(108,21),(140,14),(166,20)):
        d.rectangle((x,y,x+9,y+11),fill='#c9ccd6',outline=K); d.rectangle((x+2,y+1,x+7,y+3),fill='#7a4322'); d.arc((x+7,y+2,x+15,y+9),270,90,fill=K,width=2)
    return a
C['long_table']=tile('long_table','Long table with cups',longtable(),joins='row',stands=True,talkOver=True)
# altar: three squares, spoken across
def altar():
    a=Image.new('RGBA',(192,64)); d=ImageDraw.Draw(a); o='#1a1420'
    d.rectangle((4,54,187,62),fill='#8d90a0',outline=o,width=2); d.rectangle((14,26,177,54),fill='#b9bccb',outline=o,width=2)
    for x in range(26,170,24): d.line((x,30,x,52),fill='#9a9dae',width=2)
    d.rectangle((8,16,183,28),fill='#f4f1e6',outline=o,width=2); d.polygon([(70,28),(121,28),(121,48),(96,57),(70,48)],fill='#f4f1e6',outline=o); d.line([(73,46),(96,54),(118,46)],fill='#f0c44d',width=2); d.ellipse((86,30,105,48),fill='#f0c44d',outline='#8a6420',width=2)
    for x in(20,166): d.rectangle((x,4,x+6,17),fill='#fff8df',outline=o); d.ellipse((x+1,0,x+5,5),fill='#ffb52e')
    d.rectangle((44,10,60,18),fill='#8f2230',outline=o); d.rectangle((132,8,142,18),fill='#f0c44d',outline=o); return a
C['altar']=tile('altar','Altar of the Church of Light',altar(),joins='row',stands=True,talkOver=True)
# side walls and cracks
def side(left):
    a=Image.new('RGBA',(64,64),'#171019'); d=ImageDraw.Draw(a); x=46 if left else 0; d.rectangle((x,0,x+17,63),fill='#5b3a22'); d.rectangle((x+4,0,x+8,63),fill='#74492b')
    for y in(12,40): d.line((x+2,y,x+15,y+1),fill='#3b2415')
    d.line((x,0,x,63),fill=K,width=2); d.line((x+17,0,x+17,63),fill=K,width=2); return a
C['side_left']=tile('side_left','Side wall, left',side(1),sett='Houses'); C['side_right']=tile('side_right','Side wall, right',side(0),sett='Houses')
def crack(im,seed,x,y,col='#5a4a3c'):
    a=im.copy(); d=ImageDraw.Draw(a); r=random.Random(seed)
    for _ in range(6):
        nx,ny=x+r.choice([-7,-4,4,7]),y+r.randint(5,8); d.line((x,y,nx,ny),fill=col,width=2)
        if r.random()<.6: d.line((nx,ny,nx+r.choice([-8,8]),ny+5),fill=col,width=1)
        x,y=nx,ny
    return a
C['plaster_crack']=tile('plaster_crack','Inside wall, cracked plaster',crack(I('inside_plaster'),3,30,11),sett='Houses')
fl=I('floor_planks').crop((0,0,64,64)).copy(); d=ImageDraw.Draw(fl); d.rectangle((5,20,58,42),fill='#c79a63',outline='#5b3a20',width=2); [d.rectangle((x,y,x+2,y+2),fill='#3a2a20') for x in(9,52) for y in(24,36)]
C['floor_patched']=tile('floor_patched','Plank floor, mended',fl,foot=1,sett='Houses')
# props
def cell(n,i): im=Image.open(f'faces/prop_a{n}.png'); return im.crop(((i%4)*64,(i//4)*64,(i%4+1)*64,(i//4+1)*64))
P={}
for k,n,i,w in(('kettle',0,0,'Brewing kettle'),('kegs',1,1,'Stacked kegs'),('keg',1,2,'Keg with a tap'),('beer_table',1,3,'Table with beer mugs'),('dummy',0,4,'Straw dummy'),('dummy_helmet',0,5,'Straw dummy with a helmet'),('dummy_arrows',0,6,'Straw dummy with arrows'),('target',1,7,'Archery target'),('books',1,8,'Tall pile of books'),('books_open',1,9,'Pile with an open book'),('stew',1,10,'Stew pot'),('punching_bag',1,11,'Punching bag'),('crate',1,12,'Wooden crate'),('crates',0,13,'Stack of crates'),('candles',1,14,'Candle stand'),('apples',0,15,'Open crate of apples')): P[k]=asset('prop_'+k,'props',cell(n,i),w)
def web():
    import math; a=Image.new('RGBA',(64,64)); d=ImageDraw.Draw(a); an=[math.radians(q) for q in(3,32,60,88)]; c=(238,238,246,200)
    for q in an: d.line((0,0,52*math.cos(q),52*math.sin(q)),fill=c,width=1)
    for k in(.35,.62,.92): d.line([(52*k*math.cos(q)*(1 if j%2==0 else .92),52*k*math.sin(q)) for j,q in enumerate(an)],fill=c,width=1)
    return a
P['web']=asset('prop_web_left','props',web(),'Spiderweb, left corner'); P['web_r']=asset('prop_web_right','props',web().transpose(0),'Spiderweb, right corner')
def picture(n):
    a=Image.new('RGBA',(64,64)); d=ImageDraw.Draw(a); d.rectangle((9,11,54,49),fill='#7a4e2b',outline=K,width=2); d.rectangle((14,16,49,44),fill=['#8fc6ea','#f2d9a0','#c9e6c0'][n],outline=K)
    if n==0: d.polygon([(15,43),(25,24),(33,36),(39,28),(48,43)],fill='#6d7a92'); d.polygon([(25,24),(21,31),(29,31)],fill='#fff'); d.ellipse((40,18,46,24),fill='#fff3c8')
    if n==1: d.rectangle((15,36,48,43),fill='#3f7fb0'); d.polygon([(22,35),(43,35),(39,40),(26,40)],fill='#7a4322'); d.polygon([(32,19),(32,34),(43,34)],fill='#fff'); d.polygon([(30,22),(30,34),(23,34)],fill='#f4e4d0')
    if n==2:
        for x,y,c in((24,26,'#e5566a'),(32,22,'#f0c44d'),(40,27,'#8a5ab0')): d.line((x,y,32,40),fill='#2f6b3c',width=2); d.ellipse((x-4,y-4,x+4,y+4),fill=c,outline=K)
        d.rectangle((27,36,37,43),fill='#c9753a',outline=K)
    return a
for n,w in enumerate(('mountains','a ship','flowers')): P[f'pic{n}']=asset(f'prop_picture_{n+1}','props',picture(n),'Framed picture of '+w)
def banner(n):
    a=Image.new('RGBA',(80,128)); d=ImageDraw.Draw(a); d.rectangle((37,6,42,122),fill='#7a4e2b',outline=K); d.rectangle((24,120,55,126),fill='#5b3520',outline=K); d.ellipse((34,0,45,11),fill='#f0c44d',outline=K); b=Image.open(f'home/ban_{n}.png').convert('RGBA').resize((72,108),0); a.alpha_composite(b,(4,8)); return a
for n,w in(('dawn','rising sun'),('cross','sword and staff'),('mouse','mouse'),('cheese','cheese'),('mug','beer mug'),('fish','angry Puff'),('pig','Truffles'),('patch','everyone’s patches')): P['ban_'+n]=asset('prop_banner_'+n,'props',banner(n),'Banner: '+w)
for k,i,w in(('aurora','aurora','Aurora, an owl adviser with horn-like ear feathers, a long feather beard, small golden spectacles and a blue and purple robe'),('friar_andrews','andrews','Friar Andrews, a kindly bearded monk with a tall black hat, a brown habit and a cream stole with golden suns')):
    asset('portrait_'+k,'portraits',cut_portrait.cut(Image.open(f'faces/{i}_0.png')),w); asset('villager_'+k,'characters',Image.open(f'faces/map_{i}_1.png'),w)
# ---- the map
W,H=18,20; g=[[C['floor_planks']]*W for _ in range(H)]; t=[['.']*W for _ in range(H)]; th=[]
for c in range(W): g[0][c]=C['inside_plaster']; g[19][c]=C['wall_grey']
for c in(3,6,11,14): g[0][c]=C['plaster_crack']
for r in range(H): g[r][0]=C['side_left']; g[r][17]=C['side_right']
for r in range(9,14):
    for c in range(6,12): g[r][c]=C['rug_red']
for r,c in((8,4),(13,12),(7,10)): g[r][c]=C['floor_patched']
for c in(8,9): g[19][c]=C['floor_planks']
Q=['bunk_red','bunk_blue','bunk_green']
for i,(r,c) in enumerate([(1,c) for c in(1,2,3,4,5,6,11,12,13,14,15,16)]+[(4,1),(4,2),(4,15),(4,16),(6,1),(6,16)]): t[r][c]=C[Q[i%3]]
for r,c in((4,4),(3,8),(4,12),(6,4),(6,8),(6,12)): t[r][c]=t[r][c+1]=C['long_table']
t[0][8]=C['hearth']
for c in(2,3,4): t[17][c]=C['counter']
for c in range(13,17): t[15][c]=C['inside_wood']
for c in(13,14,15): t[17][c]=C['altar']
def obj(i,name,c,r,a,**k): th.append(dict(id='hq1_'+i,kind='object',name=name,col=c,row=r,assetId=a,**k))
person=lambda i,name,c,r,a,**k: th.append(dict(id=i,kind='person',name=name,col=c,row=r,assetId='villager_'+a,portraitAssetId='portrait_'+a,color='#2d4578',accent='#f0c44d',**k))
person('aurora','Aurora',3,16,'aurora'); person('friar_andrews','Friar Andrews',14,16,'friar_andrews',priest=True)
for i,c in enumerate((13,15)): obj(f'candles_{i+1}','Candle stand',c,16,P['candles'])
F=dict(brew='home_brewery',train='home_training',books='home_library',cook='home_kitchen',plants='home_plants',bag='home_practice',settled='home_settled')
for f,l in((F['brew'],'Thane starts brewing'),(F['train'],'Aldric builds a training corner'),(F['books'],'Nyala collects books'),(F['cook'],'Truffles starts cooking'),(F['plants'],'Kel brings in plants'),(F['bag'],'Rikki Tikki hangs up a punching bag'),(F['settled'],'Everyone settles in'),('home_banner_1','First banner: cheese'),('home_banner_2','Second banner: beer mug'),('home_banner_3','Third banner: Truffles'),('home_banner_chosen','The banner is chosen')): flags.append(dict(id=f,label=l,setBy=''))
def crates(k,L):
    for i,(c,r,a) in enumerate(L): obj(f'crates_{k}_{i+1}',{'crates':'Crates','crate':'Crate'}.get(a,'Barrels'),c,r,P.get(a,'house_barrels'),goesWhen=F[k])
crates('brew',[(1,9,'crates'),(2,9,'crate'),(1,10,'crate'),(2,10,'barrels')]); crates('train',[(1,13,'crates'),(2,13,'crates'),(3,13,'crate')]); crates('books',[(16,9,'crates'),(15,10,'crate'),(16,10,'crates'),(15,9,'barrels')]); crates('bag',[(16,13,'crates'),(15,13,'crate')])
def corner(k,L):
    for i,(n,c,r,a,*x) in enumerate(L): obj(f'{k}_{i+1}',n,c,r,a,showsWhen=F[k],**(x[0] if x else {}))
corner('brew',[('Brewing kettle',1,9,P['kettle']),('Kegs',2,9,P['kegs']),('Keg',3,9,P['keg']),('Beer table',2,11,P['beer_table'])])
corner('train',[('Straw dummy',1,13,P['dummy']),('Straw dummy',2,14,P['dummy_helmet']),('Straw dummy',3,13,P['dummy_arrows']),('Target',5,14,P['target'])])
corner('books',[('Blue carpet',14,11,'house_rug_blue',dict(flat=True)),('Bookcase',13,8,'house_bookcase'),('Bookcase',14,8,'house_bookcase_plants'),('Bookcase',15,8,'house_bookcase'),('Pile of books',16,8,P['books']),('Armchair',15,9,'house_armchair'),('Pile of books',13,9,P['books_open']),('Pile of books',16,10,P['books'])])
corner('cook',[('Stew pot',7,1,P['stew']),('Shelf of bread',9,0,'house_bread_shelf'),('Rack of herbs',7,0,'house_herb_rack'),('Crate of apples',10,1,P['apples'])])
corner('plants',[('Fern',12,17,'house_fern'),('Plant',6,16,'house_plant'),('Fern',11,16,'house_fern'),('Plant',1,18,'house_plant'),('Plant',16,18,'house_plant')])
corner('bag',[('Punching bag',15,13,P['punching_bag']),('Practice mat',14,14,'house_rug_green',dict(flat=True))]); th[-1]['row']=14
corner('settled',[('Picture',3,0,P['pic0']),('Picture',6,0,P['pic1']),('Picture',11,0,P['pic2']),('Picture',14,0,P['pic0']),('Armchair',6,8,'house_armchair_red'),('Armchair',11,8,'house_armchair')])
obj('web_1','Spiderweb',1,0,P['web'],flat=True,goesWhen=F['settled']); obj('web_2','Spiderweb',16,0,P['web_r'],flat=True,goesWhen=F['settled']); obj('web_3','Spiderweb',1,12,P['web'],flat=True,goesWhen=F['settled'])
B=[('home_banner_1','cheese'),('home_banner_2','mug'),('home_banner_3','pig'),('home_banner_chosen','dawn')]
for i,(f,n) in enumerate(B):
    for j,c in enumerate((5,12)): obj(f'banner_{i+1}_{j+1}','Banner',c,10,P['ban_'+n],showsWhen=f,**({'goesWhen':B[i+1][0]} if i<3 else {}))
# side pieces that close the altar corner
t[17][16]=C['fern']; t[16][16]=C['bookcase']
sq=lambda c,r,h=None: dict(col=c,row=r,**({'heroId':h} if h else {}))
maps.append(dict(id='alterone_warehouse',name='The old warehouse',kind='hq',cols=W,rows=H,groundRows=[''.join(r) for r in g],topRows=[''.join(r) for r in t],tileSet='Furniture',things=th,
 lineup=[sq(c,r) for r in(10,11,12) for c in(7,8,9,10)],
 lounge=[sq(10,2,'truffles'),sq(13,13,'rikki_tikki'),sq(7,4,'sylia'),sq(11,6,'jabari'),sq(6,4,'grum'),sq(14,7,'imara'),sq(11,4,'tristran'),sq(3,7,'rook'),sq(3,10,'thane'),sq(4,15,'aldric'),sq(14,9,'nyala'),sq(11,15,'kel'),sq(7,5,'pheodon'),sq(3,5)],
 start=sq(8,14),portals=[dict(id=f'warehouse_exit_{i}',label='Back to town',col=c,row=19,targetMapId='@last',targetCol=0,targetRow=0,fastTravelEnabled=True) for i,c in((1,8),(2,9))]))
late=set('elara merril lucien fenn puff seraph fizzle jaxwin rodigar almund nahuato alzabree zath bastion teodor kados'.split())
for c in chars:
    if c['id'] in late: assert c['faction']=='player'; c['joins']='scene'
for n,d in(('tiles',tiles),('town_maps',maps),('story_flags',flags),('characters',chars)): wr(RD+n+'.json',d,RAW[n])
wr(MP,man,MR); print(len(th),'things',len(late),'join by story')
