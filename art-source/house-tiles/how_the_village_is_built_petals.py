_bloom={}
for _k in('l5jq1','m8p12','n6xc3','ohbl4'):
    z=np.array(Image.open(TD+f'grass_with_some_wildflowers__{_k}.png').convert('RGB')).astype(int); m=(z[...,0]>z[...,1]+15)|(z.min(2)>170)
    for p in blobs(m):
        if 4<=len(p)<=26 and all(1<y<62 and 1<x<62 for y,x in p):
            c=np.mean([z[y,x] for y,x in p],0); kd='w' if c.min()>165 else 'y' if c[1]>c[2]+40 else 'p'; _bloom.setdefault(kd,[]).append([(y-p[0][0],x-p[0][1],tuple(z[y,x])) for y,x in p])
def _daisy(c1,c2,mid):
    c1,c2,mid,k=[tuple(int(v) for v in hx(q)) for q in(c1,c2,mid,'#1f5c32')]; A=['.kkkk.','k1111k','k11m1k','k1mm2k','k1222k','.kkkk.']; M={'k':k,'1':c1,'2':c2,'m':mid}
    return [(y,x,M[ch]) for y,row in enumerate(A) for x,ch in enumerate(row) if ch!='.']
_big=dict(w=_daisy('#f4f7ff','#a8b4cc','#f0c44d'),y=_daisy('#ffe875','#f0c44d','#c4512d'),p=_daisy('#ff7eb6','#c25a72','#ffe875'))
_tf=[p for p in bl if len(p)>14]; _q=random.Random(8)
def petals(kinds):
    a=np.zeros((64,576,4),np.uint8)
    for k in range(9):
        pos=sorted(((_q.uniform(4,52),_q.uniform(6,52)) for _ in range(_q.randint(8,12))),key=lambda p:p[1])
        def st(items,x,y):
            for dy,dx,c in items:
                v,u=int(y+dy),int(x+dx)
                if 0<=v<64 and 0<=u<64: a[v,k*64+u]=(*[int(e) for e in c],255)
        for x,y in pos:
            if _q.random()<.7: p=_q.choice(_tf); st([(v-p[0][0],u-p[0][1],g[v,u]) for v,u in p],x-3,y+2)
        for x,y in pos: kd=_q.choice(kinds); st(_big[kd] if _q.random()<.6 else _q.choice(_bloom[kd]),x,y)
    return a
