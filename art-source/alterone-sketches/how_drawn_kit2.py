import json,random,functools
from PIL import Image,ImageDraw,ImageFont
R='c:/Coding/shining-tactics/public/assets/approved/'
T=64
@functools.lru_cache(None)
def I(n): return Image.open(R+'tiles/house_'+n+'.png').convert('RGBA')
rnd=random.Random(5)
FONT=lambda s:ImageFont.truetype('C:/Windows/Fonts/georgiab.ttf',s)
class Map:
    def __init__(s,w,h): s.w,s.h=w,h; s.im=Image.new('RGBA',(w*T,h*T),'#000')
    def put(s,im,c,r,dx=0,dy=0): s.im.alpha_composite(im,(int(c*T+dx),int(r*T+dy)))
    def fill(s,n,c,r,w,h):
        for y in range(r,r+h):
            for x in range(c,c+w): s.put(I(n),x,y)
    def nine(s,n,c,r,w,h):
        im=I(n); vs=im.width//192
        for y in range(h):
            for x in range(w):
                k=rnd.randrange(vs); i=0 if x==0 else 2 if x==w-1 else 1; j=0 if y==0 else 2 if y==h-1 else 1
                s.put(im.crop((k*192+i*64,j*64,k*192+i*64+64,j*64+64)),c+x,r+y)
    def row(s,n,c,r,w):
        im=I(n); vs=im.width//192
        for x in range(w):
            k=rnd.randrange(vs); i=0 if x==0 else 2 if x==w-1 else 1
            s.put(im.crop((k*192+i*64,0,k*192+i*64+64,64)),c+x,r)
    def floor(s,c,r,w,h):
        im=I('floor_planks')
        for y in range(h):
            for x in range(w): k=rnd.randrange(9); s.put(im.crop((k*64,0,k*64+64,64)),c+x,r+y)
    def shade(s,c,r,w,h,a=80):
        s.im.alpha_composite(Image.new('RGBA',(int(w*T),int(h*T)),(10,10,30,a)),(int(c*T),int(r*T)))
    def house(s,c,r,w,h,roof,wall,door='door',signs=None,windows=True):
        s.shade(c+w,r+.4,.35,h+.4); s.nine('roof_'+roof,c,r,w,h); s.row('wall_'+wall,c,r+h,w); s.put(I('chimney'),c+w-2,r)
        d=c+w//2
        if door: s.put(I(door),d,r+h)
        if windows:
            for x in range(c+1,c+w-1):
                if x!=d and (x-c)%2==1: s.put(I('window'),x,r+h)
        if signs and door: s.put(I('sign_'+signs),d+1,r+h)
    def crack(s,c,r,n=5,dark=(48,34,28,255)):
        d=ImageDraw.Draw(s.im); x,y=c*T,r*T
        for _ in range(n):
            nx,ny=x+rnd.choice([-6,-4,4,6]),y+rnd.randint(5,9); d.line((x,y,nx,ny),fill=dark,width=2)
            if rnd.random()<.6: d.line((nx,ny,nx+rnd.choice([-8,8]),ny+4),fill=dark,width=2)
            x,y=nx,ny
    def label(s,t,x,y,size=26,fill='#ffe9a8',anchor='mm'):
        d=ImageDraw.Draw(s.im); f=FONT(size); b=d.textbbox((x*T,y*T),t,font=f,anchor=anchor)
        d.rounded_rectangle((b[0]-9,b[1]-6,b[2]+9,b[3]+7),6,fill='#17131fe0',outline='#c9a24a',width=2); d.text((x*T,y*T),t,font=f,fill=fill,anchor=anchor)
CH={c['id']:c for c in json.load(open('c:/Coding/shining-tactics/src/data/characters.json',encoding='utf8'))}
def hero(m,i,c,r,row=0):
    im=Image.open(R+'characters/'+CH[i]['assetId']+'.png').convert('RGBA'); f=im.width//3
    p=im.crop((f*(rnd.randrange(3)),row*f,0,0)) if 0 else im.crop((f,row*f,2*f,row*f+f))
    d=ImageDraw.Draw(m.im,'RGBA'); d.ellipse((c*T+14,r*T+50,c*T+50,r*T+62),fill=(0,0,0,90))
    m.put(p,c,r,(64-f)//2,60-f)
def standin(owl,col):
    a=Image.new('RGBA',(32,32)); d=ImageDraw.Draw(a); o='#1a1420'
    if owl:
        d.polygon([(8,3),(12,7),(20,7),(24,3),(25,13),(7,13)],fill=col,outline=o); d.ellipse((6,10,26,30),fill=col,outline=o); d.ellipse((7,4,25,18),fill=col,outline=o)
        for x in(9,17): d.ellipse((x,7,x+6,13),fill='#fff3c4',outline=o); d.rectangle((x+3,9,x+4,11),fill=o)
        d.polygon([(15,12),(18,12),(16,16)],fill='#e0a030')
    else:
        d.polygon([(11,14),(21,14),(25,30),(7,30)],fill=col,outline=o); d.ellipse((10,3,22,16),fill='#e2b48c',outline=o); d.arc((10,3,22,16),180,360,fill='#6b4426',width=3); d.line((8,22,24,22),fill='#f0e2b0',width=2)
    return a.resize((64,64),0)
