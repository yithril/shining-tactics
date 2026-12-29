import json,random
from PIL import Image,ImageDraw
def load(p):
    raw=open(p,encoding='utf8',newline='').read(); v=json.loads(raw)
    crlf='\r\n' in raw
    def save(v):
        s=json.dumps(v,indent=2,ensure_ascii=False)+'\n'; open(p,'w',encoding='utf8',newline='').write(s.replace('\n','\r\n') if crlf else s)
    same=raw.replace('\r\n','\n').rstrip()==json.dumps(v,indent=2,ensure_ascii=False); print(p,'same format',same); assert same
    return v,save
# picture
r=random.Random(5); a=Image.new('RGB',(64,64),'#3d4560'); d=ImageDraw.Draw(a)
cols=['#8a95b3','#7f8aa9','#929dba','#8590ae']
def block(x,y,w,h):
    c=r.choice(cols)
    for ox in(0,-64):
        d.rectangle((x+ox,y,x+ox+w-2,y+h-2),fill=c); d.line((x+ox,y,x+ox+w-2,y),fill='#b0bad2',width=2); d.line((x+ox,y+h-2,x+ox+w-2,y+h-2),fill='#66708f',width=2)
for i,y in enumerate((12,26,40)):
    off=0 if i%2 else 16
    for k in range(2): block(off+k*32,y,32,14)
for y0,y1,c in((0,11,'#c3cadb'),(54,63,'#a3adc6')):
    d.rectangle((0,y0,63,y1),fill=c); d.line((0,y0,63,y0),fill='#1e2233',width=2); d.line((0,y0+2,63,y0+2),fill='#e2e6f0',width=2); d.line((0,y1,63,y1),fill='#1e2233',width=2); d.line((31,y0+3,31,y1-2),fill='#76809c',width=1)
a.save('public/assets/approved/tiles/hq_chapel_stone.png')
T,st=load('src/data/tiles.json'); M,sm=load('src/data/town_maps.json'); A,sa=load('public/assets/approved/manifest.json')
wood=next(t for t in T if t['id']=='inside_wood')
if not any(t['id']=='inside_stone' for t in T):
    used={t['code'] for t in T}; code=next(chr(i) for i in range(0x100,0x250) if chr(i) not in used and chr(i).isalpha())
    T.append({**wood,'id':'inside_stone','name':'Inside wall, stone','code':code,'palette':{'base':'#8590ae','accent':'#66708f','highlight':'#c3cadb'},'assetId':'hq_chapel_stone'})
    src=next(x for x in A if x['id']=='house_inside_wood'); A.append({**src,'id':'hq_chapel_stone','file':'/assets/approved/tiles/hq_chapel_stone.png','prompt':'stone wall inside a building'}); st(T); sa(A)
code=next(t['code'] for t in T if t['id']=='inside_stone')
m=next(x for x in M if x['id']=='alterone_warehouse'); n=sum(x.count(wood['code']) for x in m['topRows']); assert n==4,n
m['topRows']=[x.replace(wood['code'],code) for x in m['topRows']]; sm(M)
