from pl import *; from PIL import ImageFont; import math
hx=lambda s:np.array([int(s[i:i+2],16) for i in(1,3,5)],float)
ramp=lambda s:[hx(c) for c in s.split()]
V=lambda n:(lambda im:im.crop(im.getbbox()))(Image.open(S+f'vil/{n}.png').convert('RGBA'))
ROOF=dict(terracotta=ramp('#3a1512 #6e2a1c #8f3926 #b34a2b #cf6338 #e88a55'),teal=ramp('#0c2a33 #14505a #1a7278 #1f9993 #3dbcae #7ddcc6'),slate=ramp('#141a2e #24304f #35466e #4a5f8c #6379a8 #93a8cf'),plum=ramp('#220f24 #44203f #63305a #83436f #a55c86 #cb86a6'),moss=ramp('#14261a #27431f #3d5c2a #577838 #74934a #a0b86c'),straw=ramp('#4a2f12 #7d541c #a87a2a #cfa03c #e8c25a #f8e08c'),bark=ramp('#20140d #3f2918 #5b3d24 #785433 #967047 #b89468'),sand=ramp('#4d2e22 #7d4d36 #a56e4c #c48f64 #dbb084 #f0d2a8'))
WALL=dict(red=ramp('#2e1212 #5c2620 #7d3529 #984634 #b25d43 #cf8763'),rose=ramp('#3a1c24 #6b3a42 #8f5358 #ad6e6e #c78c86 #e2b3a6'),grey=ramp('#1c2130 #3a4152 #535b6d #6d7587 #8b93a3 #b2b9c5'),honey=ramp('#3a2212 #6e4624 #8f6033 #ae7c46 #c99a5e #e2bd84'),cream=ramp('#4f3a28 #a08a68 #c7b08e #dccaa6 #e8d8b4 #f6ecd2'),driftwood=ramp('#1f2a33 #3d4d58 #566a75 #71868f #90a4aa #b8c8c8'),sandstone=ramp('#5a4028 #8f6d48 #b38f62 #cbaa7a #dfc497 #f0dfba'))
def shade(idx,r): return np.array(r)[np.clip(idx,0,5)].astype(np.uint8)
def roof(kind,seed):
    q=np.random.default_rng(seed); I=np.zeros((64,64),int)
    if kind=='thatch':
        for y in range(64):
            for x in range(64):
                v=y%32; I[y,x]=2+(v>4)+(v>18)
        for _ in range(420):
            x,y,l,t=q.integers(64),q.integers(64),q.integers(5,14),q.choice([-1,-1,1,1,1]); 
            for k in range(l): I[(y+k)%64,x]=np.clip(I[(y+k)%64,x]+t,1,5)
        for x in range(64):
            for b in(0,32):
                j=q.integers(0,5); I[(b+np.arange(j+2))%64,x]=0 if j<3 else 1
        return I
    h,w=(16,16) if kind=='tile' else (13 if 0 else 16,None)
    for r in range(4):
        edges=[(i*16+(8 if r%2 else 0)) for i in range(4)] if kind=='tile' else sorted(q.choice(np.arange(2,64,4),5,replace=False))
        for a,b in zip(edges,edges[1:]+[edges[0]+64]):
            t=int(q.choice([2]+[3]*9+[4])); d=int(q.integers(0,3)) if kind=='shingle' else 0
            for x in range(a,b):
                u=x-a; n=b-a
                for v in range(16):
                    c=t
                    if v<2: c=0 if v==0 else t-1
                    elif v==4 or v==3: c=t+1 if kind=='tile' and 2<u<n-3 else t
                    if v>=11: c=t-1
                    if u==0: c=0
                    elif u==1: c=t+1 if v>2 else c
                    elif u==n-1: c=t-1
                    if kind=='tile' and v==15 and (u<3 or u>n-3): c=0
                    if kind=='shingle':
                        if v>=15-d+0 and d: c=0
                        if u%5==3 and 4<v<11: c=t-1
                    I[r*16+v,x%64]=c
    return I
def wall(kind,seed):
    q=np.random.default_rng(seed); I=np.zeros((64,64),int)
    if kind in('brick','stone'):
        H,W=(8,16) if kind=='brick' else (16,21)
        for r in range(64//H):
            ed=[i*16+(8 if r%2 else 0) for i in range(4)] if kind=='brick' else [(o+(11 if r%2 else 0)) for o in(0,19,42)]
            for a,b in zip(ed,ed[1:]+[ed[0]+64]):
                t=int(q.choice([2,2,3,3,3,4,5] if kind=='brick' else [2,3,3,4]))
                for x in range(a,b):
                    for v in range(H):
                        u=x-a; n=b-a; c=t
                        if v==H-1 or u==n-1: c=0 if kind=='stone' else 1 if t>2 and 0 else 0
                        elif v==0 or u==0: c=t+1
                        elif v==H-2 or u==n-2: c=t-1
                        if kind=='stone' and (u in(0,n-2)) and v in(0,H-2): c=0
                        I[r*H+v,x%64]=c
    elif kind=='plank':
        for r in range(5):
            y0=r*13; t=(3,3,2,3,3)[r]; cut=int(q.integers(64))
            for v in range(13):
                if y0+v>=64: break
                for x in range(64): I[y0+v,x]=0 if v==12 else t+1 if v==0 else t-1 if v==11 else t
            for _ in range(5):
                x,v=q.integers(64),q.integers(3,10); 
                for k in range(q.integers(5,15)): 
                    if y0+v<64: I[y0+v,(x+k)%64]=t-1
            for v in range(12):
                if y0+v<64: I[y0+v,cut]=0
    elif kind=='plaster':
        I[:]=4
        for _ in range(26):
            x,y=q.integers(64),q.integers(64)
            for k in range(q.integers(2,7)): I[y,(x+k)%64]=q.choice([3,5])
    return I
WOOD=ramp('#1b110c #3b2618 #573822 #755031 #936b44 #b58d60')
def beam(a,x0,y0,x1,y1):
    v=(y1-y0)>(x1-x0)
    for y in range(max(0,y0),min(a.shape[0],y1)):
        for x in range(max(0,x0),min(a.shape[1],x1)):
            k=(x-x0) if v else (y-y0); n=(x1-x0) if v else (y1-y0); g=(y if v else x)
            c=0 if k in(0,n-1) else 4 if k==1 else 2 if k>=n-3 else 3
            if c==3 and (g*7+k*13)%23<4: c=2
            a[y,x]=WOOD[c]
WIN=V('window_0_1'); DOOR=V('door_0_0'); CH=Image.open(S+'vil/roofon_1_0.png').convert('RGBA').crop((284,5,328,46))
def tiles(rk,rr,wk,wr,timber=False):
    """every tile of one house style, each 64x64"""
    T={}; 
    for n in(0,1,2):
        b=shade(roof(rk,n+3),rr)
        for pos in('tl','t','tr','l','m','r','bl','b','br'):
            a=b.copy()
            if 't' in pos:  # the far slope in shade, then the ridge, then the near slope catching the light
                a[:40]=(a[:40]*.66).astype(np.uint8); beam(a,0,0,64,7); beam(a,0,36,64,47); a[47:50]=(a[47:50]*.6).astype(np.uint8); a[50:]=np.clip(a[50:]*1.1,0,255).astype(np.uint8)
            elif 'b' in pos: a[:]=(a*.92).astype(np.uint8)
            if 'b' in pos: beam(a,0,55,64,64); a[51:55]=(a[51:55]*.72).astype(np.uint8)
            if 'l' in pos: beam(a,0,0,8,64)
            if 'r' in pos: beam(a,56,0,64,64); a[:,50:56]=(a[:,50:56]*.8).astype(np.uint8)
            T['R'+pos,n]=a
        w=shade(wall(wk,n+9),wr)
        for pos in('l','m','r'):
            a=w.copy(); a[:9]=(a[:9]*np.linspace(.42,.85,9)[:,None,None]).astype(np.uint8); 
            if timber and pos=='m' : beam(a,28,0,36,64)
            if timber: beam(a,0,56,64,64)
            if pos=='l': beam(a,4,0,14,64)
            if pos=='r': beam(a,50,0,60,64)
            a[62:]=(a[62:]*.5).astype(np.uint8); T['W'+pos,n]=a
    return T
FLOOR=[shade(wall('plank',s),ramp('#4a3220 #6b4a2e #8a6340 #a27a50 #b89062 #cda678')) for s in(1,2,3)]
def on(a,im,x,y): 
    p=Image.fromarray(a).convert('RGBA'); p.alpha_composite(im,(x,y)); return np.array(p.convert('RGB'))
def house(T,w,rows,front,seed=0,chim=None,win=None,door=None,open_=False,inner=None,boxes=False):
    """w squares wide, `rows` rows of roof above one row of front wall. front: one letter a square: . wall, O window, D door"""
    win=win or WIN; door=door or DOOR; q=random.Random(seed); H=rows+1; o=np.zeros((H*64,w*64,3),np.uint8)
    put=lambda r,c,a:o.__setitem__((slice(r*64,r*64+64),slice(c*64,c*64+64)),a)
    for c in range(w):
        side='l' if c==0 else 'r' if c==w-1 else ''
        for r in range(rows):
            if not open_: put(r,c,T['R'+((('t' if r==0 else 'b' if r==rows-1 else '')+side) or 'm'),q.randrange(3)])
            elif r==0: a=T['Wm',q.randrange(3)].copy() if inner is None else inner.copy(); a[:8]=a[:8]; beam(a,0,0,64,10); beam(a,0,56,64,64); put(r,c,a)
            else: a=FLOOR[q.randrange(3)].copy(); (a.__setitem__(slice(0,8),(a[:8]*.6).astype(np.uint8)) if r==1 else None); put(r,c,a)
        a=T['W'+(side or 'm'),q.randrange(3)]
        if front[c]=='O': a=on(a,win,32-win.width//2+(4 if side=='l' else -4 if side=='r' else 0),18)
        if front[c]=='D':
            if open_: 
                a=FLOOR[0].copy(); beam(a,0,0,9,64); beam(a,55,0,64,64)
            else: a=on(T['Wm',0],door,32-door.width//2,64-door.height)
        put(rows,c,a)
    if open_: beam(o,0,0,10,rows*64); beam(o,w*64-10,0,w*64,rows*64); [beam(o,(0 if s==0 else (front.index('D')+1)*64),rows*64-5,(front.index('D')*64 if s==0 else w*64),rows*64+6) for s in(0,1)]
    p=Image.fromarray(o).convert('RGBA'); pad=Image.new('RGBA',(p.width,p.height+36)); pad.alpha_composite(p,(0,36))
    d=ImageDraw.Draw(pad); d.rectangle((0,36,p.width-1,p.height+35),outline=(20,14,14,255),width=2)
    if not open_:  # walls stand a little in under the roof
        z=np.array(pad); y=36+rows*64; z[y:,:7]=0; z[y:,-7:]=0; z[y:,7:9,:3]=20; z[y:,-9:-7,:3]=20; z[y:,7:9,3]=255; z[y:,-9:-7,3]=255; pad=Image.fromarray(z)
    if boxes:
        for c,ch in enumerate(front):
            if ch=='O': pad.alpha_composite(flowerbox(seed*9+c),(c*64+15+(4 if c==0 else -4 if c==w-1 else 0),36+rows*64+42))
    if chim is not None and not open_: pad.alpha_composite(CH,(chim,8))
    return pad
def flowerbox(n):
    q=random.Random(n); a=np.zeros((17,34,4),np.uint8); c=np.zeros((17,34,3),np.uint8); beam(c,1,9,33,17); a[9:,1:33,:3]=c[9:,1:33]; a[9:,1:33,3]=255
    for x in range(2,32):
        for y in range(q.randint(3,6),10): a[y,x]=(*(q.choice([(20,54,31),(31,92,50),(75,168,88)])),255)
    for k in range(7):
        x,y=3+k*4+q.randint(0,1),q.randint(2,6); f=q.choice([(244,247,255),(255,232,117),(255,126,182),(201,46,58)])
        for dx,dy in((0,0),(1,0),(0,1),(1,1),(2,0),(0,2)): a[y+dy,x+dx]=(*f,255)
        a[y+1,x+1]=(240,196,77,255)
    return Image.fromarray(a)
def shadow(o,x,y,w,h):
    s=Image.new('RGBA',o.size); ImageDraw.Draw(s).polygon([(x+w-7,y+40),(x+w+22,y+66),(x+w+22,y+h+6),(x+10,y+h+6),(x+10,y+h-4),(x+w-7,y+h-4)],fill=(12,30,30,95)); o.alpha_composite(s)
# ---- ground, the way the game softens it
TD=R+'public/assets/approved/tiles/'
def ground(W,H,lanes,seed=5):
    rd=random.Random(seed); g=np.array(Image.open(TD+'grass_with_some_wildflowers__m8p12.png').convert('RGB')); u,c=np.unique(g.reshape(-1,3),axis=0,return_counts=True); base=u[c.argmax()]
    bl=[p for p in blobs((g!=base).any(2)) if all(0<y<63 and 0<x<63 for y,x in p)]; G=np.empty((H*64,W*64,3),np.uint8); G[:]=base
    for r in range(H):
        for q in range(W):
            for p in rd.sample(bl,min(len(bl),rd.choice((3,4,5,6)))):
                a,b=rd.randint(-20,20),rd.randint(-20,20)
                for y,x in p:
                    if 0<=r*64+y+a<H*64 and 0<=q*64+x+b<W*64: G[r*64+y+a,q*64+x+b]=g[y,x]
    f=lambda s,k:np.array(Image.fromarray(np.random.default_rng(k).random((H*64//s+3,W*64//s+3)).astype(np.float32)).resize((W*64,H*64),Image.BICUBIC))-.5
    N=f(22,seed)*16+f(9,seed+1)*7; Y,X=np.mgrid[0:H*64,0:W*64]; D=np.full(Y.shape,1e6)
    for x0,y0,x1,y1 in lanes: D=np.minimum(D,np.maximum(np.maximum(x0*64-X,X-x1*64),np.maximum(y0*64-Y,Y-y1*64)))
    e=D+N; dirt=np.tile(np.array(Image.open(TD+'road_drawn.png').convert('RGB')),(H,W,1)); m=e<0; k=(e<5)&~m; G[k]=(G[k]*.72).astype(np.uint8); G[m]=dirt[m]; k=m&(e>-4); G[k]=(G[k]*.78).astype(np.uint8)
    return Image.fromarray(G).convert('RGBA')
def stand(o,im,cx,by,sh=True):
    x,y=int(cx*64-im.width/2),int(by*64-im.height)
    if sh: s=Image.new('RGBA',o.size); ImageDraw.Draw(s).ellipse((x+3,by*64-8,x+im.width+3,by*64+5),fill=(12,30,30,100)); o.alpha_composite(s)
    o.alpha_composite(im,(x,y))
F=lambda s:ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf',s)
def tag(o,x,y,t,s=22): d=ImageDraw.Draw(o); w=d.textlength(t,F(s))/2+12; d.rounded_rectangle((x-w,y-17,x+w,y+17),8,fill=(24,34,60,255)); d.text((x,y-2),t,font=F(s),fill='white',anchor='mm')
MC=lambda k:(lambda im:im.crop(im.getbbox()))(Image.open(R+f'public/assets/approved/characters/{k}.png').convert('RGBA').crop((64,0,128,64)))
AMOS='set__kael__map_my6kjo190'
