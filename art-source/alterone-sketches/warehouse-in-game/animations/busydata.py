import json,glob,os,sys
import numpy as np
from PIL import Image
S=sys.argv[1]; P='public/assets/approved/'
def load(p): return json.load(open(p,encoding='utf8'))
def save(p,v): open(p,'w',encoding='utf8',newline='').write(json.dumps(v,indent=2,ensure_ascii=False)+'\n')
def hard(im):
    a=np.array(im.convert('RGBA')); a[a[...,3]<128]=0; a[a[...,3]>=128,3]=255; return a
def biggest(a):
    m=a[...,3]>0; seen=np.zeros_like(m); best=[]
    for y,x in zip(*np.where(m)):
        if seen[y,x]: continue
        st=[(y,x)]; seen[y,x]=1; p=[]
        while st:
            v,u=st.pop(); p.append((v,u))
            for dv in(-1,0,1):
                for du in(-1,0,1):
                    b,c=v+dv,u+du
                    if 0<=b<64 and 0<=c<64 and m[b,c] and not seen[b,c]: seen[b,c]=1; st.append((b,c))
        if len(p)>len(best): best=p
    o=np.zeros_like(a)
    for v,u in best: o[v,u]=a[v,u]
    return o
A=load(P+'manifest.json'); base=next(a for a in A if a['id']=='prop_stew'); new={}
def add(i,folder,a,words):
    im=Image.fromarray(a); f=f'{P}{folder}/{i}.png'; im.save(f)
    new[i]={**base,'id':i,'category':folder,'file':'/assets/approved/'+f'{folder}/{i}.png','width':im.width,'height':im.height,'prompt':words}
for n,h,words in(('rikki','rikki_tikki','punches the bag'),('jabari','jabari','hits a straw dummy'),('thane','thane','toasts and drinks'),('grum','grum','toasts and drinks'),('nyala','nyala','reads in her armchair'),('cook','truffles','stirs the stew'),('water','kel','waters her flowers')):
    fr=[hard(Image.open(f)) for f in sorted(glob.glob(f'{S}/busy/A_{n}_*.png'))][:-1]
    if n=='thane': fr.append(fr[11].copy())
    if n=='grum': fr.append(hard(Image.open(f'{S}/busy/grum_11.png')))
    if n!='water': fr=[biggest(a) for a in fr]
    if n=='cook':
        for a in fr:  # below the rim only the spoon goes into the soup
            r,g,b=[a[...,k].astype(int) for k in range(3)]; op=a[...,3]>0
            br=op&(r>g+12)&(g>b)&(r<190); keep=br.copy()
            keep[:,1:]|=br[:,:-1]; keep[:,:-1]|=br[:,1:]; cut=op&~(keep&op); cut[:53]=False; a[cut]=0
    add(f'busy_{h}','characters',np.concatenate(fr,1),words)
bag=hard(Image.open(S+'/busy/bag_src.png')); m=np.zeros((64,64),bool); m[12:16,30:37]=1; m[16:20,29:38]=1; m[20:24,27:40]=1; m[24:53,26:41]=1
a=bag.copy(); a[~m]=0; b=bag.copy(); b[m]=0; add('prop_bag','props',a,'punching bag on a chain'); add('prop_bag_stand','props',b,'wooden stand for a punching bag')
for i,f,w in(('prop_roses','g_trellis_15','trellis with climbing roses'),('prop_roses_2','g_trellis_2','trellis with climbing roses'),('prop_flowers','g_box_0','boxes of flowers'),('prop_flowers_2','g_box_12','boxes of flowers'),('prop_flower_pots','g_pots_5','pots of flowers'),('prop_flower_pots_2','g_pots_3','pots of flowers')):
    add(i,'props',hard(Image.open(f'{S}/busy/{f}.png')),w)
A=[a for a in A if a['id'] not in new]+list(new.values()); save(P+'manifest.json',A)
C={c['id']:c['assetId'] for c in load('src/data/characters.json')}
M=load('src/data/town_maps.json'); m=next(x for x in M if x['id']=='alterone_warehouse'); T=m['things']
t={x['id']:x for x in T}
t['hq1_cook_1'].update(col=7,row=2)
t['hq1_bag_1'].update(name='Punching bag stand',assetId='prop_bag_stand')
if 'hq1_bag_3' not in t: T.insert(T.index(t['hq1_bag_1'])+1,{**t['hq1_bag_1'],'id':'hq1_bag_3','name':'Punching bag','assetId':'prop_bag'})
pl=t.get('hq1_plants_1'); T[:]=[x for x in T if not x['id'].startswith(('hq1_plants_','hq1_garden_'))]
for i,(c,r,a,n) in enumerate(((5,15,'prop_roses','Climbing roses'),(6,15,'prop_roses_2','Climbing roses'),(6,16,'prop_flower_pots','Pots of flowers'),(7,16,'prop_flower_pots_2','Pots of flowers'),(6,17,'prop_flowers','Flower boxes'),(7,17,'prop_flowers_2','Flower boxes')),1):
    T.append(dict(id=f'hq1_garden_{i}',kind='object',name=n,col=c,row=r,assetId=a,showsWhen='home_plants'))
L={l['heroId']:l for l in m['lounge'] if l.get('when')}
def put(h,c,r,**k): L[h].update(col=c,row=r,**k)
def busy(h,beat,**k): return dict(assetId='busy_'+h,wearing=C[h],beat=beat,**k)
put('rikki_tikki',14,13,busy=busy('rikki_tikki',110,rest=9000,times=2,dx=20,dy=1,hits=dict(thingId='hq1_bag_3',at=[2,6],hangs=True)))
put('jabari',2,13,busy=busy('jabari',130,rest=8000,times=2,dx=14,hits=dict(thingId='hq1_train_3',at=[3,5,7])))
put('thane',3,11,busy=busy('thane',170,rest=11000,idle=12,lean=3.5,dx=-1,friend='grum',alone=5,spark=dict(at=3,x=17,y=-4)))
put('grum',4,11,busy=busy('grum',170,rest=11000,idle=12,lean=-3.5,flip=True,dx=1,friend='thane',alone=5))
put('nyala',15,9,seat=True,busy=busy('nyala',240,rest=7000,dx=2,dy=0))
put('truffles',7,1,busy=busy('truffles',170,rest=7500,times=3,dy=12))
put('kel',5,16,busy=busy('kel',220,rest=8500,times=2,idle=4))
put('tristran',14,9,face='right'); put('sylia',6,2,face='right')
save('src/data/town_maps.json',M)
