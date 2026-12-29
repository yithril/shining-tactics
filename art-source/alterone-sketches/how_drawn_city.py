import sys,math; from kit2 import *
from PIL import ImageChops
W,H=74,84; CX,CY=37,33; m=Map(W,H); m.fill('grass_calm',0,0,W,H)
def tex(n,dark=1):
    im=I(n); t=im.crop((64,10,128,54)) if im.width>64 else im
    o=Image.new('RGBA',(W*T,H*T))
    for y in range(0,H*T,t.height):
        for x in range(0,W*T,t.width): o.paste(t,(x,y))
    return o if dark==1 else Image.eval(o,lambda v:v) .point([int(min(255,v*dark)) for v in range(256)]*3+list(range(256)))
def ell(rx,ry,cx=CX,cy=CY):
    a=Image.new('L',(W*T,H*T)); ImageDraw.Draw(a).ellipse(((cx-rx)*T,(cy-ry)*T,(cx+rx)*T,(cy+ry)*T),fill=255); return a
def rects(*rs):
    a=Image.new('L',(W*T,H*T)); d=ImageDraw.Draw(a)
    for c,r,w,h in rs: d.rounded_rectangle((c*T,r*T,(c+w)*T,(r+h)*T),20,fill=255)
    return a
sub=ImageChops.subtract; add=ImageChops.lighter
cob=tex('cobbles_round')
streets=add(sub(ell(20.5,20),ell(17.6,17.2)),rects((34.5,29,5,55),(15,57,44,2.4),(36,11,2,3)))
streets=add(streets,ell(8,4.6,37,34.5)); streets=add(streets,rects((22,36,30,1.6),(24,43,26,1.4),(21,11,32,1.3),(8,25,8,1.2),(8,32,8,1.2),(8,39,8,1.2),(58,25,8,1.2),(58,32,8,1.2),(58,39,8,1.2)))
m.im.paste(cob,(0,0),streets)
d=lambda: ImageDraw.Draw(m.im)
def ring(rx,ry,n,tk,hi,topdark,gaps,broken=False,facedark=1):
    top=sub(ell(rx,ry),ell(rx-tk,ry-tk))
    if broken: top=sub(top,rects(*broken))
    top=sub(top,rects(*gaps)); face=Image.new('L',top.size)
    for k in range(8,int(hi*T)+1,8): face=add(face,ImageChops.offset(top,0,k))
    face=sub(sub(face,top),rects(*gaps))
    sh=ImageChops.offset(face,18,34).point(lambda v:v*70//255); m.im.paste((8,8,24,255),(0,0),sub(sh,add(face,top)))
    m.im.paste(tex(n,facedark),(0,0),face); m.im.paste(tex(n,topdark),(0,0),top)
    for i in range(int(rx*8)):
        a=2*math.pi*i/int(rx*8); x=(CX+(rx-.12)*math.cos(a))*T; y=(CY+(ry-.12)*math.sin(a))*T
        if 0<=x<W*T and 0<=y<H*T and top.getpixel((int(x*.995+CX*T*.005),int(y*.995+CY*T*.005))): 
            c='#d9c792' if n=='wall_sand' else '#7f8698'; d().rectangle((x-13,y-20,x+13,y+8),fill=c,outline='#2a2230',width=3)
def tower(c,r,w,h,wall='sand',roof=('#3f5f9c','#2f4878')):
    m.shade(c+w,r+1,.4,h+1)
    for y in range(h): m.row('wall_'+wall,c,r+2+y,w)
    a,b,e=(c*T-10,(r+2)*T),((c+w/2)*T,(r-1.2)*T),((c+w)*T+10,(r+2)*T); d().polygon([a,b,e],fill=roof[0],outline='#141a30',width=4); d().polygon([b,e,((c+w/2+.35)*T,(r+2)*T)],fill=roof[1]); m.put(I('window'),c+w/2-.5,r+3)
gate=(34.5,0,5,H)
ring(34,31,'wall_sand',1.0,2,1.12,[(34.5,55,5,15)])
ring(17,15,'wall_dark',.8,1.6,.8,[(34.5,40,5,12)],broken=[(24.5,43,2,6),(20,36,1.5,3.2),(50.3,24,3,2.4),(47.5,42,2.2,5)],facedark=.85)
# rubble where the old wall has fallen
for c,r in((25,46),(26,46.4),(20.4,38.6),(21,39.4),(52,26.5),(48,45.6),(49,45)):
    for _ in range(6):
        x,y,s=(c+rnd.random())*T,(r+rnd.random()*.8)*T,rnd.randint(10,24); d().rounded_rectangle((x,y,x+s,y+s*.7),5,fill=rnd.choice(['#6d7488','#858ca0','#565c70']),outline='#22202c',width=3)
# old gate arch, no longer needed
for x in(34.1,39): 
    for y in(46,47,48): m.row('wall_dark',int(x),y,1)
d().arc((34.5*T,44.4*T,39.6*T,49*T),180,360,fill='#6d7488',width=34)
# castle
m.nine('roof_slate',30,22,14,5)
for y in(27,28,29): m.row('wall_sand',28,y,18)
for t in((27,23,3,5),(44,23,3,5),(33,22,2,6),(39,22,2,6)): tower(*t)
x,y=36*T,28*T; d().pieslice((x-10,y,x+2*T+10,y+4*T),180,360,fill='#24160f',outline='#6b4a2a',width=8)
for q in(35.2,38.3): d().rectangle((q*T,27.3*T,q*T+30,29*T),fill='#a02c38',outline='#f0c44d',width=4)
# church, barracks, old houses
m.house(22,31,7,4,'slate','sand'); d().ellipse((25*T+4,31.8*T,26*T-4,32.7*T),fill='#f0c44d',outline='#7a5418',width=4); tower(22,28,2,5)
m.house(46,31,6,4,'moss','dark')
for q in(47.2,50.2): d().rectangle((q*T,34*T,q*T+28,35.5*T),fill='#2d4578',outline='#e8d8b4',width=4)
m.house(25,38,6,4,'moss','dark'); m.house(44,38,6,4,'wood','dark')
# statue
d().ellipse((36*T-20,34.2*T,38*T+20,36*T),fill='#8d8fa0',outline='#23232f',width=5); d().rectangle((36.6*T,33*T,37.4*T,35.2*T),fill='#777d90',outline='#23232f',width=4); d().ellipse((36.65*T,32.3*T,37.35*T,33.1*T),fill='#e4dcc4',outline='#23232f',width=4)
# homes, the same few houses in different colours
P=[('red','timber'),('red','sand'),('slate','rose'),('teal','sand'),('plum','timber'),('red','red'),('straw','plank')]
spots=[(23,6,5,4),(29,5,5,5),(34.5,5,5,5),(40,5,5,5),(46,6,5,4),(15,13,5,4),(54,13,5,4)]+[(8,r,6,4) for r in(20,27,34)]+[(60,r,6,4) for r in(20,27,34)]+[(9,41,6,4),(12,48,5,4)]
for i,s in enumerate(spots): m.house(int(s[0]),*s[1:],*P[i%7])
# market row
for c,ro,wa,sg in((17,'red','red','hammer'),(21.5,'teal','sand','herb'),(26,'plum','timber','wool'),(30.3,'red','dark','bread')): 
    c=int(c) if c!=21.5 else 21; m.house(c,52,4,4,ro,wa,signs=sg)
for c in(19,24,29): m.put(I('market_cart').resize((110,110),0),c,58.9)
# headquarters
m.house(43,51,11,5,'moss','dark')
for c in(44,46,50,52):
    for dy in(16,34): d().rectangle((c*T+2,56*T+dy,c*T+62,56*T+dy+11),fill='#9b6d40',outline='#2a1a10',width=2)
m.im.paste(cob,(0,0),rects((39,77,17,1.4),(14,77,21,1.4)))
m.house(45,71,8,5,'wood','grey'); m.put(I('barrels'),53,76); m.crack(46.6,76.2); m.crack(51.6,76.2)
m.house(26,72,6,4,'red','timber',signs='mug'); m.house(16,72,7,4,'straw','plank')
for c in(56,59): m.put(I('market_cart').resize((110,110),0),c,75.6)
for c,r in((12,68),(62,70),(10,78),(58,80),(28,80)): m.put(I('apple_tree').resize((116,116),0),c,r)

tower(32,60,2,5); tower(40,60,2,5)
for c,r in((13,11.5),(60,11.5),(12,18),(60,17),(6,30),(67,30),(17,46),(42,48),(53,39),(20,33)): m.put(I('apple_tree').resize((116,116),0),c,r)
for t,x,y in(('Castle',37,25.6),('Church of Light',25.5,33.6),('Royal Guard',49,32.6),('OLD TOWN',37,39),('NEW TOWN',11.5,31.4),('Market row',25.5,54.2),('2: Old barracks',48.5,53.6),('1: Warehouse',49,73.8),('3: Castle wing',42.5,20.9),('Tavern',29,74),('Stables',19.5,74),('Gate',37,62),('Homes',37,7.6),('Old gate',42.6,49.4)): m.label(t,x,y,74)
m.im.convert('RGB').resize((1480,1680),1).save(sys.argv[1]+'/page/city.jpg',quality=88)
