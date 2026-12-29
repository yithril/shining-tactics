import sys; from kit2 import *
D=lambda m:ImageDraw.Draw(m.im); K='#1d100b'
def bunk(m,c,r,q):
    x,y=c*T,r*T; m.put(I(q),c,r,0,2); m.put(I(q),c,r,0,-30)
    for px in(7,53): D(m).rectangle((x+px,y-22,x+px+4,y+62),fill='#5b3520',outline=K)
def table(m,c,r):
    a=Image.new('RGBA',(64,32)); e=ImageDraw.Draw(a)
    for x in(8,52): e.rectangle((x,16,x+3,30),fill='#4a2a1a',outline=K)
    e.rectangle((3,6,60,20),fill='#8a5a34',outline=K); e.line((4,11,59,11),fill='#75492a')
    for x,y in((10,4),(27,9),(44,3)): e.rectangle((x,y,x+5,y+6),fill='#c9ccd6',outline=K); e.point((x+7,y+3),fill=K)
    m.put(a.resize((128,64),0),c,r)
def altar(m,c,r,s=2):
    a=Image.new('RGBA',(64,48)); e=ImageDraw.Draw(a); k='#1a1420'
    e.rectangle((2,38,61,47),fill='#8d90a0',outline=k); e.rectangle((8,16,55,38),fill='#b9bccb',outline=k); e.rectangle((5,12,58,18),fill='#f4f1e6',outline=k); e.polygon([(22,18),(41,18),(41,33),(31,37),(22,33)],fill='#f4f1e6',outline=k); e.ellipse((28,21,35,28),fill='#f0c44d',outline='#8a6420')
    for x in(10,50): e.rectangle((x,4,x+3,12),fill='#fff8df',outline=k); e.rectangle((x+1,0,x+2,3),fill='#ffb52e')
    m.put(a.resize((64*s,48*s),0),c,r)
def banner(m,c,r,col='#a02c38'):
    x,y=c*T+14,r*T+6; D(m).polygon([(x,y),(x+36,y),(x+36,y+62),(x+18,y+50),(x,y+62)],fill=col,outline='#f0c44d'); D(m).ellipse((x+9,y+14,x+27,y+32),fill='#f0c44d',outline=K)
def shell(m,C,W,rows,back,front,doorc,side):
    m.shade(C+W,1.4,.35,rows+.6)
    if back.startswith('wall'): m.row(back,C,1,W)
    else:
        for x in range(C,C+W): m.put(I(back),x,1)
    f=rows; m.row(front,C,f,doorc-C); m.row(front,doorc+2,f,C+W-doorc-2)
    for x in(doorc,doorc+1): m.floor(x,f,1,1)
    for x in(C+1,C+W-2): m.put(I('window'),x,f)
    for x in(C*T-10,(C+W)*T): D(m).rectangle((x,T,x+10,(f+1)*T),fill=side,outline='#1b110c',width=2)
def team(m,ids,cols,rows):
    for i,(c,r) in zip(ids,[(c,r) for r in rows for c in cols]): hero(m,i,c,r)
def marble(m,c,r,w,h):
    e=D(m)
    for y in range(r,r+h):
        for x in range(c,c+w): e.rectangle((x*T,y*T,x*T+63,y*T+63),fill='#cfc7b4' if (x+y)%2 else '#bdb39d',outline='#a89d86')
def stool(m,c,r,own,n): m.put(standin(own,n),c,r)
OWL,FRI='#cfd6ee','#4a3326'
A1=['nyala','kel','aldric','thane','pheodon','tristran','fenn','merril','rook','rodigar','grum']; L1=['truffles','fizzle']
L2=L1+['elara','teodor','imara','sylia','nahuato','jaxwin','almund']; L3=L2+['lucien','alzabree','rikki_tikki','bastion','jabari','kados','puff','seraph','zath']
assert len(set(A1+L3))==29
def block(m,rug,c,r,w=6,h=5):
    m.nine(rug,c,r,w,h); x=c+(w-4)//2; team(m,A1,range(x,x+4),range(r+1,r+4))
def crate(m,c,r,n=1):
    e=D(m)
    for i in range(n):
        x,y=int(c*T)+7,int(r*T)+10-i*36
        e.rectangle((x,y,x+50,y+50),fill='#8d6238',outline=K,width=2); e.rectangle((x+3,y+3,x+47,y+15),fill='#b98a54',outline='#5b3a20',width=2); e.rectangle((x+3,y+18,x+47,y+47),outline='#5b3a20',width=4); e.line((x+6,y+45,x+45,y+21),fill='#5b3a20',width=5)
def web(m,c,r,dx,s=46):
    import math; e=D(m); x,y=c*T,r*T; col=(238,238,246,210); an=[math.radians(q) for q in(4,32,60,86)]
    for q in an: e.line((x,y,x+dx*s*math.cos(q),y+s*math.sin(q)),fill=col,width=2)
    for k in(.4,.7,.95): e.line([(x+dx*s*k*math.cos(q),y+s*k*math.sin(q)) for q in an],fill=col,width=2)
# ---- 1 warehouse
m=Map(22,23); m.fill('grass_calm',0,0,22,23); m.floor(3,2,16,18); shell(m,3,16,20,'inside_plaster','wall_grey',10,'#4a2f1c')
Q=['bed','bed_blue','bed_green']
for i,c in enumerate((3,4,5,6,7,8,13,14,15,16,17,18)): bunk(m,c,2,Q[i%3])
for i,(c,r) in enumerate(((3,5),(4,5),(17,5),(18,5),(3,7),(18,7))): bunk(m,c,r,Q[(i+1)%3])
m.put(I('hearth'),10.5,1)
for c,r in((6,5),(10,4),(14,5),(6,7),(10,7),(14,7)): table(m,c,r)
hero(m,L1[0],8,5); hero(m,L1[1],13,7)
for c,r in((4.4,1.2),(7.6,1.2),(12.4,1.2),(16.6,1.2),(6.6,20.2),(15.4,20.2)): m.crack(c,r)
for c,r in((6,9.4),(14.6,14)): D(m).rectangle((c*T+6,r*T+14,c*T+90,r*T+38),fill='#c79a63',outline='#5b3a20',width=2)
for c,r,n in((3,10,2),(4,10,1),(3,11,1),(3,13,2),(4,13,2),(5,13,1),(18,10,2),(17,11,1),(18,11,1),(18,14,2),(17,14,1)): crate(m,c,r,n)
m.put(I('barrels'),4,11); m.put(I('barrels'),17,10); m.put(I('barrels'),16,14)
block(m,'rug_red',8,10); hero(m,'amos',10.5,17,2)
m.row('counter',4,18,3); m.put(standin(True,OWL),5,17); altar(m,15,17); m.put(standin(False,FRI),14,18)
web(m,3.02,1.2,1); web(m,18.98,1.2,-1); web(m,3.05,12.4,1,38); web(m,18.95,19.0,-1,34)
for t,x,y in(('Aurora',5.5,19.4),('Friar Andrews',15.6,19.4)): m.label(t,x,y)
m.im.convert('RGB').resize((1100,1150),1).save(sys.argv[1]+'/page/stage1.jpg',quality=88)
# ---- 2 barracks
m=Map(24,23); m.fill('cobbles_round',0,0,24,23); m.floor(3,2,18,18); shell(m,3,18,20,'wall_dark','wall_dark',11,'#4a4f5e')
for i,c in enumerate((3,4,5,6,17,18,19,20)): bunk(m,c,2,['bed_blue','bed'][i%2])
m.put(I('hearth'),11,1); m.put(I('dresser'),13,1); table(m,8,4); table(m,14,4); m.put(I('armchair_red'),11,4)
for i,(c,r) in zip(L2,((7,4),(10,4),(13,4),(16,4),(8,5),(9,5),(14,5),(12,3),(19,5))): hero(m,i,c,r)
m.row('wall_dark',3,7,7); m.row('wall_dark',14,7,7)
for c in(6,8,15,17): banner(m,c,7,'#2d4578')
block(m,'rug_red',9,9)
for c,r in((3,9),(3,11),(20,9),(20,11)): m.put(I('tool_rack'),c,r)
m.nine('rug_blue',3,15,5,4); m.put(I('bookcase'),3,14); m.put(I('bookcase_plants'),4,14); m.put(I('desk'),5,17); m.put(standin(True,OWL),5,16); m.put(I('plant'),7,14)
m.nine('rug_green',16,15,5,4); altar(m,18,14.4); m.put(standin(False,FRI),17,16); hero(m,'amos',11.5,16,2)
for t,x,y in(("Aurora's office",5.5,18.6),('Side chapel',18.6,18.6)): m.label(t,x,y,30)
m.im.convert('RGB').resize((1056,1012),1).save(sys.argv[1]+'/page/stage2.jpg',quality=88)
# ---- 3 castle
m=Map(34,28); m.fill('cobbles_round',0,0,34,28); marble(m,2,2,30,23); m.floor(2,2,9,6); m.floor(23,2,9,6); m.floor(2,18,8,7)
shell(m,2,30,25,'wall_sand','wall_sand',16,'#a08654'); marble(m,16,25,2,1)
def hw(c,w,r=8): m.row('wall_sand',c,r,w)
hw(2,4);hw(7,8);hw(19,8);hw(28,4)
hw(2,4,17);hw(7,3,17);hw(24,3,17);hw(28,4,17)
def vw(c,r0,r1): D(m).rectangle((c*T+22,r0*T,c*T+42,r1*T),fill='#d8c48e',outline='#3a2a18',width=3)
for c in(10,23): vw(c,2,8.2); vw(c,9,12); vw(c,14.5,20); vw(c,22.5,25)
for c in(8,13,20,25): banner(m,c,8)
# library
for c,n in((3,'bookcase'),(4,'bookcase'),(6,'bookcase_plants'),(7,'bookcase'),(8,'potion_shelf')): m.put(I(n),c,1)
m.nine('rug_blue',4,4,4,3); m.put(I('desk'),5,5); m.put(I('armchair'),8,6)
# lounge
m.put(I('hearth'),16,1); m.nine('rug_red',13,3,8,4); table(m,14,4); table(m,18,4); m.put(I('armchair_red'),12,3); m.put(I('armchair'),21,3)
# kitchen
for c,n in((25,'oven'),(26,'dresser'),(28,'bread_shelf'),(29,'herb_rack')): m.put(I(n),c,1)
m.row('counter_bread',25,5,3); table(m,29,5); m.put(I('barrels'),31,2)
# war room
m.nine('rug_blue',3,10,6,5); table(m,5,12); m.put(standin(True,OWL),5.5,11); m.put(I('bookcase'),2,9); m.put(I('desk'),8,10)
# chapel
m.nine('rug_green',26,10,5,6); altar(m,26.5,9.6,4); m.put(standin(False,FRI),25,13)
# forge and training
m.put(I('forge'),3,18); m.put(I('anvil'),5,19); m.put(I('tool_rack'),8,18)
for c in(26,28,30): m.put(I('tool_rack'),c,18)
m.put(I('barrels'),31,23)
block(m,'rug_red',13,11,8,5); hero(m,'amos',16.5,18,2)
where=dict(truffles=(26,4),fizzle=(5,4),elara=(21,4),teodor=(4,6),imara=(13,5),sylia=(16,5),nahuato=(7,4),jaxwin=(20,5),almund=(4,20),lucien=(24,14),alzabree=(8,5),rikki_tikki=(27,21),bastion=(30,21),jabari=(29,6),kados=(28,23),puff=(30,4),seraph=(29,14),zath=(7,21))
for i in L3: hero(m,i,*where[i])
for t,x,y in(('Library',6,7.3),('Lounge',17,7.4),('Kitchen',27.5,7.3),("Aurora's war room",6,15.6),('Chapel',28.5,15.6),('Great hall',17,10),('Forge',6,23.6),('Training room',28,20.3)): m.label(t,x,y,34)
m.im.convert('RGB').resize((1360,1120),1).save(sys.argv[1]+'/page/stage3.jpg',quality=88)
