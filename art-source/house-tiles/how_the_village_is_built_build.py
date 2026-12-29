from kit import *; import datetime,os
TD='c:/Coding/shining-tactics/public/assets/approved/tiles/'; D='c:/Coding/shining-tactics/src/data/'
rd=lambda f:json.load(open(f,encoding='utf8'))
man=rd(R+'public/assets/approved/manifest.json'); tiles_j=rd(D+'tiles.json')
man=[m for m in man if not m['id'].startswith('house_')]; tiles_j=[t for t in tiles_j if not t.get('assetId','').startswith('house_') and t['id']!='blocked']
used={t['code'] for t in tiles_j}; pool=[c for c in 'abcdefghijklmnopqrstuvwxyz0123456789ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõöøùúûüýþÿ' if c not in used]
CODE={}; NOW='2026-12-29T21:00:00.000Z'
def add(key,name,im,words,sett='Houses',foot=None,**kw):
    if isinstance(im,np.ndarray): im=Image.fromarray(im)
    im=im.convert('RGBA'); i='house_'+key; im.save(TD+i+'.png'); a=np.array(im); px=a[a[...,3]>200][:,:3]; q=lambda p:'#%02x%02x%02x'%tuple(int(v) for v in np.percentile(px,p,axis=0))
    man.append(dict(id=i,category='tiles',file=f'/assets/approved/tiles/{i}.png',width=im.width,height=im.height,prompt=words,createdAt=NOW,tags=[],usageCount=0,styleVersion=2))
    c=pool.pop(0); CODE[key]=c
    t=dict(id=key,name=name,code=c,defBonusPct=0,moveCosts=dict(foot=foot,mounted=foot,flyer=foot if sett!='Village' else 1,aquatic=None),transforms={},revertHazard='none',palette=dict(base=q(50),accent=q(25),highlight=q(80)),assetId=i,set=sett); t.update(kw); tiles_j.append(t)
def sheet_of(T,poses): return np.concatenate([np.concatenate([np.concatenate([T[p,n] for p in row],1) for row in poses],0) for n in(0,1,2)],1)
def clear_ends(a,w=7):
    o=np.dstack([a,np.full(a.shape[:2],255,np.uint8)])
    for k in range(3): x=k*192; o[:,x:x+w]=0; o[:,x+192-w:x+192]=0; o[:,x+w:x+w+2,:3]=(20,14,14); o[:,x+190-w:x+192-w,:3]=(20,14,14)
    return o
for k,nm,a,b in[('roof_red','Red tile roof','tile','terracotta'),('roof_straw','Straw roof','thatch','straw'),('roof_slate','Blue slate roof','tile','slate'),('roof_wood','Wooden roof','shingle','bark'),('roof_teal','Teal tile roof','tile','teal'),('roof_moss','Mossy roof','shingle','moss'),('roof_plum','Plum roof','tile','plum')]:
    T=tiles(a,ROOF[b],'brick',WALL['red']); add(k,nm,sheet_of(T,[['Rtl','Rt','Rtr'],['Rl','Rm','Rr'],['Rbl','Rb','Rbr']]),nm,joins='block',roof=True,foot=1)
for k,nm,a,b,tm in[('wall_red','Red brick wall','brick','red',0),('wall_rose','Rose brick wall','brick','rose',0),('wall_dark','Dark brick wall','brick','grey',0),('wall_sand','Sandstone wall','stone','sandstone',0),('wall_timber','Timber and plaster wall','plaster','cream',1),('wall_plank','Wooden wall','plank','honey',0),('wall_grey','Grey wooden wall','plank','driftwood',0)]:
    T=tiles('tile',ROOF['terracotta'],a,WALL[b],bool(tm)); add(k,nm,clear_ends(sheet_of(T,[['Wl','Wm','Wr']])),nm,joins='row',stands=True)
def inner(kind,rr,s): a=shade(wall(kind,s),rr); beam(a,0,0,64,10); beam(a,0,56,64,64); return a
add('inside_plaster','Inside wall, plaster',inner('plaster',WALL['cream'],4),'plaster wall inside a house'); add('inside_wood','Inside wall, wood',inner('plank',WALL['honey'],5),'wooden wall inside a house')
fl=[f.copy() for f in FLOOR]; add('floor_planks','Plank floor',np.concatenate([fl[(i+j)%3] for i in range(3) for j in range(3)],1),'warm wooden floor boards',foot=1,joins='row')
f=fl[0].copy(); beam(f,0,0,9,64); beam(f,55,0,64,64); add('door_frame','Open doorway',f,'the open doorway of a house',foot=1)
def fit(im,x=None,y=None,size=64): o=Image.new('RGBA',(size,size)); o.alpha_composite(im,((size-im.width)//2 if x is None else x,size-im.height if y is None else y)); return o
def tint(im,to):  # the same picture in another colour family
    a=np.array(im).astype(float); m=(a[...,3]>0)&(a[...,0]>a[...,2]*1.25); l=a[...,:3].mean(-1)/110; 
    for k in range(3): a[...,k]=np.where(m,np.clip(l*to[k],0,255),a[...,k])
    return Image.fromarray(a.astype(np.uint8))
add('door','Wooden door',fit(DOOR),'a rounded wooden door',roof=True,foot=1); add('door_green','Green door',fit(tint(DOOR,(62,112,70))),'a rounded green door',roof=True,foot=1); add('door_blue','Blue door',fit(tint(DOOR,(66,96,150))),'a rounded blue door',roof=True,foot=1); add('door_lilac','Lilac door',fit(tint(DOOR,(142,104,158))),'a rounded lilac door',roof=True,foot=1)
add('window','Round window',fit(WIN,y=18),'a round window with warm light',roof=True,foot=1)
wf=fit(WIN,y=14); wf.alpha_composite(flowerbox(5),(15,40)); add('window_flowers','Window with flowers',wf,'a round window with a flower box',roof=True,foot=1)
ch=T0=fit(CH,y=6); add('chimney','Chimney',ch,'a brick chimney',roof=True,foot=1)
P=lambda k,i:V(f'{k}_0_{i}')
for k,i,nm in[('s_bread',1,'Bread sign'),('s_mug',0,'Mug sign'),('s_hammer',0,'Hammer sign'),('s_herb',0,'Leaf sign'),('s_wool',9,'Wool sign'),('s_wheat',3,'Wheat sign')]: im=P(k,i); add(k.replace('s_','sign_'),nm,fit(im,y=14),nm,roof=True,foot=1)
# rugs, laid on the boards
def rug(c1,c2,c3):
    fl3=np.concatenate([np.concatenate([fl[0]]*3,1)]*3,0); o=fl3.copy(); c1,c2,c3=[hx(c) for c in(c1,c2,c3)]; m,M=9,183
    for y in range(m,M):
        for x in range(m,M):
            e=min(x-m,M-1-x,y-m,M-1-y); 
            if (x-m<3 or M-1-x<3) and y%4<1: continue
            c=c1*.55 if e in(0,) else c3 if 1<=e<4 else c1 if e<9 else c3 if e<11 else c2
            if e>=11 and ((x%32-16.5)**2)**.5+((y%32-16.5)**2)**.5<6: c=c3
            elif e>=11 and ((x%32-16.5)**2)**.5+((y%32-16.5)**2)**.5<9: c=c1
            o[y,x]=np.clip(c*(1.06 if (x+y)%3==0 else .97),0,255)
    o[M:M+3,m:M]=(o[M:M+3,m:M]*.7).astype(np.uint8); return o
add('rug_red','Red carpet',rug('#8f2230','#b23a3f','#f0c44d'),'a warm red carpet',joins='block',foot=1); add('rug_blue','Blue carpet',rug('#2d4578','#3f63a6','#e8d8b4'),'a blue carpet',joins='block',foot=1); add('rug_green','Green carpet',rug('#1f5c32','#3a7f4a','#e8d8b4'),'a green carpet',joins='block',foot=1)
# counters
def counter(goods):
    out=Image.new('RGBA',(192,64)); a=np.zeros((64,192,3),np.uint8); top=shade(wall('plank',7),WALL['honey']); fr=shade(wall('plank',8),ramp('#24150c #4a2f1c #63412a #7d5535 #96693f #b58d60'))
    for k in range(3): a[16:36,k*64:k*64+64]=top[2:22]; a[36:62,k*64:k*64+64]=fr[4:30]
    beam(a,0,33,192,39); beam(a,0,56,192,63)
    for x in(4,60,124,180): beam(a,x,39,x+8,57)
    al=np.zeros((64,192),np.uint8); al[15:63,4:188]=255; a[15,4:188]=(27,17,12); a[15:63,4]=(27,17,12); a[15:63,187]=(27,17,12)
    o=Image.fromarray(np.dstack([a,al]));
    for k,g in enumerate(goods):
        if g: im=P(*g); o.alpha_composite(im,(k*64+32-im.width//2,34-im.height))
    return o
for k,nm,g in[('counter','Shop counter',[None,None,('g_coins',0)]),('counter_bread','Bakery counter',[('g_loaf',0),('g_pie',0),('g_loaf',5)]),('counter_herbs','Herbalist counter',[('g_mortar',5),('g_potion',0),('g_mortar',2)]),('counter_inn','Inn counter',[('g_mug',0),None,('g_mug',1)]),('counter_goods','General store counter',[('g_fruit',0),('g_coins',0),('g_potion',1)]),('counter_smith','Smith counter',[('g_horseshoe',0),None,('g_horseshoe',2)]),('counter_cloth','Cloth counter',[('g_cloth',0),None,('g_cloth',6)])]: add(k,nm,counter(g),nm,sett='Furniture',joins='row',stands=True,talkOver=True)
def hue(im,shift):
    import colorsys; a=np.array(im); 
    for y,x in zip(*np.where((a[...,3]>0)&(a[...,0]>a[...,1]*1.9)&(a[...,0]>60))):
        r,g,b=a[y,x,:3]/255; h,s,v=colorsys.rgb_to_hsv(r,g,b); a[y,x,:3]=[int(c*255) for c in colorsys.hsv_to_rgb((h+shift)%1,s*.8,v)]
    return Image.fromarray(a)
bed=V('bed_0_0')
FU=[('bed','Bed, red quilt',bed),('bed_blue','Bed, blue quilt',hue(bed,.6)),('bed_green','Bed, green quilt',hue(bed,.36)),('cradle','Cradle',P('f_crib',0)),('table','Table with supper',P('table',6)),('table_cheese','Table with bread and cheese',P('table',0)),('armchair','Green armchair',P('f_armchair',1)),('armchair_red','Red armchair',None),('bookcase','Bookcase',P('f_bookcase',11)),('bookcase_plants','Bookcase with plants',P('f_bookcase',1)),('desk','Writing desk',P('f_desk',0)),('dresser','Dresser with plates',P('f_dresser',12)),('shelf','Cupboard',V('shelf_0_3')),('plant','Potted plant',P('f_plant',0)),('fern','Potted fern',P('f_plant',5)),('fruit','Baskets of fruit',P('f_fruit',0)),('herb_rack','Rack of herbs',P('f_herbs',1)),('potion_shelf','Shelf of potions',P('f_potions',11)),('bread_shelf','Shelf of bread',P('f_bread',2)),('loom','Weaving loom',P('f_yarn',11)),('anvil','Anvil',P('f_anvil',0)),('tool_rack','Rack of tools',P('f_weapons',5)),('fish_rack','Drying fish',P('f_fish',4)),('barrels','Barrels and crate',P('f_barrel',0))]
arm=P('f_armchair',1)
def rearm(im):
    a=np.array(im); m=(a[...,1]>a[...,0]*1.1)&(a[...,3]>0); g=a[...,1].astype(float); a[...,0]=np.where(m,np.clip(g*1.75,0,255),a[...,0]); a[...,1]=np.where(m,g*.42,a[...,1]); a[...,2]=np.where(m,g*.45,a[...,2]); return Image.fromarray(a)
for k,nm,im in FU: add(k,nm,fit(rearm(arm) if im is None else im),nm,sett='Furniture',stands=True)
for k,nm,im in[('hearth','Fireplace',V('hearth_0_0')),('oven','Bread oven',P('f_stove',0)),('forge','Forge',P('f_stove',14))]: add(k,nm,fit(im),nm,sett='Furniture',stands=True,motion='flicker')
# ---- outdoors
VP=lambda n:Image.open(R+f'art-source/village-pieces/{n}.png').convert('RGBA'); VS='Village'
rr=random.Random(3); g=np.array(Image.open(TD+'grass_with_some_wildflowers__m8p12.png').convert('RGB')); u,c=np.unique(g.reshape(-1,3),axis=0,return_counts=True); base=u[c.argmax()]
bl=sorted([p for p in blobs((g!=base).any(2)) if all(0<y<63 and 0<x<63 for y,x in p)],key=lambda p:p[0]); G=np.empty((64,64,3),np.uint8); G[:]=base
for p in rr.sample(bl,min(6,len(bl))):
    for y,x in p: G[y,x]=g[y,x]
add('grass_calm','Calm grass',G,'short calm grass with only a few blades',sett=VS,foot=1,edge=3); [t for t in tiles_j if t['id']=='grass_calm'][0]['fightAssetId']='set__castle_meadow__fight_own'
rng=np.random.default_rng(6); pts=[(j*16+rng.uniform(-2,2)+8,i*21.33+(j%2)*10.6+rng.uniform(-2.5,2.5)+6) for j in range(4) for i in range(3)]; yy,xx=np.mgrid[0:64,0:64].astype(float); best=np.full((64,64),1e9); sec=best.copy(); idx=np.zeros((64,64),int); oy=best.copy(); ox=best.copy()
for k,(a,b) in enumerate(pts):
    for sy in(-64,0,64):
        for sx in(-64,0,64):
            d=np.hypot((yy-a-sy)*1.2,xx-b-sx); n=d<best; sec=np.where(n,best,np.minimum(sec,d)); idx=np.where(n,k,idx); oy=np.where(n,yy-a-sy,oy); ox=np.where(n,xx-b-sx,ox); best=np.where(n,d,best)
cols=np.array([hx('#8b8f9b'),hx('#9a9ca4'),hx('#a39c92'),hx('#b0a898')])[np.array([0,2,1,3,1,0,3,2,2,1,0,3])[idx]]; q=oy*1.2+ox; cols=np.clip(cols*np.where(q<-7,1.16,np.where(q>9,.82,1))[...,None],0,255); gap=sec-best; cols[gap<2.6]=hx('#4f5263'); cols[(gap>=2.6)&(gap<4)]*=.86
add('cobbles_round','Round cobbles',cols.astype(np.uint8),'round grey cobblestones',sett=VS,foot=1,edge=2)
hd=[VP(f'hedge_{i}') for i in range(1,13)]; sh=Image.new('RGBA',(576,64))
for k in range(9):
    s=Image.new('RGBA',(128,64)); 
    for im,x in((hd[0],0),(hd[0],64),(hd[3+k],32)): im=im.resize((im.width+8,64),0) if im.width<52 else im; s.alpha_composite(im,(x+32-im.width//2 if x!=32 else 32+32-im.width//2,64-im.height)) if 0 else s.alpha_composite(im,(max(0,x+32-im.width//2),64-im.height))
    sh.paste(s.crop((32,0,96,64)),(k*64,0))
add('hedge','Bramble hedge',sh,'a thick thorny bramble hedge',sett=VS,joins='row',stands=True)
for n,(p,q_) in enumerate([(0,1),(4,6),(8,10)]):
    s=Image.new('RGBA',(76,86))
    for im,dy in((hd[p],0),(hd[q_],22)):
        im=im.resize((74,64),0); s.alpha_composite(im,(1,dy))
    add(f'hedge_side_{n+1}',f'Hedge, going down {n+1}',s,'a thick thorny bramble hedge',sett=VS,stands=True)
exec(open('petals.py').read())
for k,nm,kinds in[('flowers_white','White and yellow flowers','wwy'),('flowers_pink','Pink and white flowers','ppw'),('flowers_yellow','Yellow flowers','yyw')]: add(k,nm,petals(kinds),nm,sett=VS,joins='row',stands=True,foot=1)
add('tall_grass','Tall grass in the wind',fit(VP('tall_grass_2')),'tall grass swaying in the wind',sett=VS,stands=True,foot=1,motion='sway')
for k,nm,n in[('apple_tree','Apple tree','apple_tree_1'),('apple_tree_2','Wide apple tree','apple_tree_3'),('well','Well','well'),('market_cart','Market cart','market_cart'),('garden_1','Vegetable garden','garden_1'),('garden_2','Pumpkin garden','garden_2')]: add(k,nm,VP(n),nm,sett=VS,stands=True)
add('gate_arch','Gate with lanterns',VP('gate_arch'),'a wooden gate with lanterns',sett=VS,stands=True,foot=1)
tiles_j.append(dict(id='blocked',name='Nothing, but blocked',code=pool.pop(0),defBonusPct=0,moveCosts=dict(foot=None,mounted=None,flyer=1,aquatic=None),transforms={},revertHazard='none',palette=dict(base='#00000000',accent='#00000000',highlight='#00000000'),stands=True,set=VS)); CODE['blocked']=tiles_j[-1]['code']
print(len(CODE),'tiles')
# ---- houses
C=CODE; stamps=[s for s in rd(D+'stamps.json') if not s['id'].startswith('ready_')]
def home(i,name,w,R_,roof,wal,front,items,rugs=(),chim=None,inside='inside_plaster'):
    g=[[C[inside]]*w]+[[C['floor_planks']]*w for _ in range(R_-1)]+[[C['grass_calm']]*w]; t=[['.']*w for _ in range(R_+1)]; o=[[C[roof]]*w for _ in range(R_)]+[['.']*w]
    for x,y,a,b,k in rugs:
        for r in range(y,y+b):
            for c in range(x,x+a): g[r][c]=C[k]
    for (c,r),k in items.items(): t[r][c]=C[k]
    for c,k in enumerate(front):
        if k.startswith('door'): g[R_][c]=C['door_frame']; o[R_][c]=C[k]
        else:
            t[R_][c]=C[wal]
            if k!='.': o[R_][c]=C[k]
    if chim is not None: o[0][chim]=C['chimney']
    j=lambda a:[''.join(x) for x in a]; s=dict(id='ready_'+i,name=name,ground=j(g),tops=j(t),roofs=j(o)); stamps.append(s); return s
W_,FW='window','window_flowers'
A=home('cottage_red','Brick cottage, red roof',7,5,'roof_red','wall_red',['.',FW,'.','door','.',FW,'.'],{(0,0):'bookcase',(2,0):'dresser',(1,0):'bookcase_plants',(3,0):'hearth',(4,0):'fern',(5,0):'shelf',(6,0):'desk',(0,1):'bed',(6,1):'plant',(5,3):'table',(1,3):'armchair',(6,4):'barrels',(0,4):'fern'},[(2,1,3,3,'rug_red')],5)
home('hall','Great hall',9,5,'roof_moss','wall_sand',[FW,'.',W_,'sign_wheat','door_green','.',W_,'.',FW],{(0,0):'bookcase',(1,0):'bookcase_plants',(2,0):'bookcase',(3,0):'plant',(5,0):'plant',(4,0):'hearth',(6,0):'bookcase',(7,0):'shelf',(8,0):'bookcase_plants',(0,1):'fern',(8,1):'fern',(2,2):'armchair',(6,2):'armchair_red',(0,3):'desk',(8,3):'bed_green',(8,4):'plant',(0,4):'plant'},[(3,1,3,4,'rug_green')],7)
home('inn','Inn',8,5,'roof_slate','wall_timber',[W_,FW,'sign_mug','door','.',FW,'.',W_],{(0,0):'barrels',(1,0):'shelf',(2,0):'dresser',(4,0):'hearth',(5,0):'fern',(6,0):'bookcase',(1,4):'table',(0,2):'counter_inn',(1,2):'counter_inn',(2,2):'counter_inn',(7,1):'bed_blue',(7,3):'bed',(5,2):'armchair',(5,4):'table',(0,4):'table_cheese',(7,0):'plant'},[(3,2,2,3,'rug_blue')],2)
home('bakery','Bakery',7,4,'roof_red','wall_rose',[W_,'sign_bread','.','door','.',FW,'.'],{(0,0):'oven',(1,0):'bread_shelf',(2,0):'bread_shelf',(3,0):'fruit',(4,0):'dresser',(5,0):'hearth',(6,0):'bed',(0,2):'counter_bread',(1,2):'counter_bread',(2,2):'counter_bread',(6,2):'table',(6,3):'fruit',(4,1):'barrels'},[(4,2,2,2,'rug_red')],0)
home('smithy','Smithy',7,4,'roof_slate','wall_dark',['.',W_,'sign_hammer','door','.',W_,'.'],{(0,0):'forge',(1,0):'tool_rack',(2,0):'tool_rack',(3,0):'barrels',(1,3):'table_cheese',(6,3):'armchair',(4,0):'shelf',(5,0):'hearth',(6,0):'bed_blue',(0,1):'anvil',(4,2):'counter_smith',(5,2):'counter_smith',(6,2):'counter_smith',(0,3):'barrels'},(),0)
home('herbs','Herb shop',6,4,'roof_moss','wall_plank',[W_,'sign_herb','door_green','.',FW,'.'],{(0,0):'herb_rack',(1,0):'potion_shelf',(2,0):'dresser',(3,0):'herb_rack',(4,0):'hearth',(5,0):'bed_green',(3,2):'counter_herbs',(4,2):'counter_herbs',(5,2):'counter_herbs',(0,1):'plant',(0,2):'fruit',(0,3):'fern',(5,3):'herb_rack'},[(1,2,2,2,'rug_green')],4,'inside_wood')
home('weaver',"Weaver's shop",6,4,'roof_plum','wall_plank',['.',FW,'.','door','sign_wool',W_],{(0,0):'loom',(1,0):'loom',(2,0):'hearth',(3,0):'bookcase',(4,0):'dresser',(5,0):'bed',(0,2):'counter_cloth',(1,2):'counter_cloth',(5,2):'armchair_red',(5,3):'plant'},[(2,1,3,3,'rug_blue')],2,'inside_wood')
home('farm','Farm cottage, straw roof',7,4,'roof_straw','wall_red',['.',FW,'.','door','.',W_,'.'],{(0,0):'bed_green',(1,0):'cradle',(2,0):'shelf',(3,0):'hearth',(4,0):'plant',(5,0):'dresser',(6,0):'bed_blue',(5,2):'table_cheese',(1,2):'armchair',(0,3):'fruit',(6,3):'barrels'},[(2,1,3,2,'rug_green')],3)
home('fishing','Fishing cabin',5,4,'roof_wood','wall_grey',['.','door_blue','.',W_,'.'],{(0,0):'hearth',(1,0):'shelf',(2,0):'fish_rack',(3,0):'fish_rack',(4,0):'bed_blue',(3,2):'table',(0,3):'barrels',(4,3):'armchair'},[(1,1,2,2,'rug_blue')],0,'inside_wood')
home('merchant',"General store",6,4,'roof_teal','wall_red',[W_,'.','door','.',FW,'.'],{(0,0):'bookcase',(1,0):'shelf',(2,0):'bookcase',(3,0):'hearth',(4,0):'potion_shelf',(5,0):'bed',(3,2):'counter_goods',(4,2):'counter_goods',(5,2):'counter_goods',(0,1):'barrels',(0,2):'fruit',(0,3):'barrels'},[(1,2,2,2,'rug_red')],3)
home('cottage_rose','Rose cottage',6,4,'roof_plum','wall_rose',['.',FW,'door_lilac','.',FW,'.'],{(0,0):'bookcase_plants',(1,0):'dresser',(2,0):'hearth',(3,0):'plant',(4,0):'bed',(5,0):'bed_blue',(0,2):'armchair',(4,2):'table_cheese',(5,3):'fern',(0,3):'plant'},[(1,1,3,3,'rug_red')],2)
# ---- the village, with nobody in it
W,H=38,32; g=[[C['grass_calm']]*W for _ in range(H)]; t=[['.']*W for _ in range(H)]; o=[['.']*W for _ in range(H)]
def box(x0,y0,x1,y1,k):
    for y in range(y0,y1+1):
        for x in range(x0,x1+1): g[y][x]=k
R1='R'
box(3,8,34,9,R1); box(3,16,34,16,R1); box(17,14,18,31,R1); box(4,23,34,23,R1); box(18,30,34,30,R1); box(26,10,26,15,R1); box(10,10,10,15,R1)
for y in range(8,17):
    for x in range(W):
        if ((x-17.5)/5.6)**2+((y-12)/4.1)**2<1: g[y][x]=C['cobbles_round']
for x,y in((12,4),(25,4),(1,14),(36,13),(15,19),(16,20),(35,26),(28,27),(2,26),(12,12),(24,11),(19,26),(20,27),(8,20)): g[y][x]=R1
for y in range(25,30):
    for x in range(7,15):
        if ((x-10.5)/3.4)**2+((y-27)/2.1)**2<1: g[y][x]='W'
def put(i,x,y):
    s=next(s for s in stamps if s['id']=='ready_'+i)
    for r in range(len(s['ground'])):
        for c in range(len(s['ground'][0])): g[y+r][x+c]=s['ground'][r][c]; t[y+r][x+c]=s['tops'][r][c]; o[y+r][x+c]=s['roofs'][r][c]
for a in[('inn',2,2),('hall',13,2),('bakery',28,3),('weaver',3,11),('smithy',28,11),('farm',2,18),('fishing',10,18),('cottage_red',20,17),('merchant',30,18),('herbs',22,25),('cottage_rose',30,25)]: put(*a)
for x in range(W):
    for y in(0,H-1): t[y][x]=C['hedge']
for y in range(H):
    for x in(0,W-1):
        if 0<y<H-1: t[y][x]=C[f'hedge_side_{(y*5+(x>0))%3+1}']
t[H-1][17]='.';t[H-1][18]='.'
g[H-1][17]=g[H-1][18]=R1; G_=C['gate_arch']; t[H-1][18]=G_; t[H-1][17]=C['blocked']; t[H-1][19]=C['blocked']; g[H-1][17]=C['grass_calm']
def top(k,*sq): 
    for x,y in sq:
        assert t[y][x]=='.' and o[y][x]=='.' and g[y][x] in(C['grass_calm'],C['cobbles_round']),(k,x,y); t[y][x]=C[k]
top('well',(17,12)); top('market_cart',(20,14)); top('garden_1',(3,29)); top('garden_2',(5,29)); top('blocked',(2,29),(4,29),(6,29),(2,28),(3,28),(4,28),(5,28),(6,28),(19,14),(21,14))
top('apple_tree',(12,7) if 0 else (24,6),(36,16) if 0 else (36,10),(15,29)); top('apple_tree_2',(11,7) if 0 else (11,5),(13,17) if 0 else (24,13),(4,26))
free=[(x,y) for y in range(1,H-1) for x in range(1,W-1) if t[y][x]=='.' and o[y][x]=='.' and g[y][x]==C['grass_calm']]
q=random.Random(12); q.shuffle(free); taken=[]
for x,y in free:
    if len(taken)>=52: break
    if any(abs(x-a)+abs(y-b)<2 for a,b in taken): continue
    if y+1<H and o[y+1][x]!='.' : pass
    taken.append((x,y)); n=len(taken); t[y][x]=C['tall_grass'] if n%8==0 else C[('flowers_white','flowers_pink','flowers_yellow')[n%3]]
towns=[m for m in rd(D+'town_maps.json') if m['id']!='mouse_village']; j=lambda a:[''.join(x) for x in a]
towns.append(dict(id='mouse_village',name='Mouse village',kind='town',cols=W,rows=H,groundRows=j(g),topRows=j(t),roofRows=j(o),tileSet='Houses',things=[],start=dict(col=22,row=19),portals=[dict(id='mouse_village_exit',label='World Map',col=18,row=H-1,targetMapId='overworld_valeria',targetCol=0,targetRow=0,fastTravelEnabled=True)]))
TI={t['code']:t for t in tiles_j}; J=lambda c:c!='.' and 'joins' in TI[c]
ok=lambda x,y:0<=x<W and 0<=y<H and TI[g[y][x]]['moveCosts']['foot'] is not None and (t[y][x]=='.' or TI[t[y][x]]['moveCosts']['foot'] is not None)
wl=lambda a,b:(J(o[a[1]][a[0]]) and o[b[1]][b[0]]=='.') or (J(o[b[1]][b[0]]) and o[a[1]][a[0]]=='.')
seen={(22,19)}; todo=[(22,19)]
while todo:
    x,y=todo.pop()
    for n in((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
        if n not in seen and ok(*n) and not wl((x,y),n): seen.add(n); todo.append(n)
print('cannot reach',[(x,y) for y in range(H) for x in range(W) if ok(x,y) and (x,y) not in seen],'gate',(18,31) in seen)
def dump(f,v): open(f,'w',encoding='utf8',newline='').write(json.dumps(v,indent=2,ensure_ascii=False)+'\n')
dump(R+'public/assets/approved/manifest.json',man); dump(D+'tiles.json',tiles_j); dump(D+'stamps.json',stamps); dump(D+'town_maps.json',towns); json.dump(CODE,open('codes.json','w'))
