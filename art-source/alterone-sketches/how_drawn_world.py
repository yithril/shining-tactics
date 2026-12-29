import sys,math,random; from PIL import Image,ImageDraw,ImageFont
r=random.Random(11); w,h=320,190; im=Image.new('RGB',(w,h)); px=im.load()
ph=[(r.uniform(0,6.28),r.uniform(.6,1)) for _ in range(9)]
def edge(a): return 1+sum(math.sin(a*(k+2)+p)*q*.11/(1+k*.35) for k,(p,q) in enumerate(ph))
def land(x,y): dx,dy=(x-160)/118,(y-90)/70; return edge(math.atan2(dy,dx))-math.hypot(dx,dy)
seeds=[(160,90),(80,70),(95,125),(155,40),(235,60),(225,125),(165,145)]; cols=['#c9b26a','#7fae62','#8fa85a','#a7b9a2','#b9925e','#6f9d7e','#9fb064']
C=lambda s:tuple(int(s[i:i+2],16) for i in(1,3,5))
def near(x,y): x2=x+3*math.sin(y/7);y2=y+3*math.sin(x/9); return min(range(7),key=lambda i:math.hypot(x2-seeds[i][0],y2-seeds[i][1])*(1 if i else .95))
for y in range(h):
    for x in range(w):
        l=land(x,y)
        if l<0: c=C('#3f7fb0') if l>-.05 else C('#2f6496') if l>-.12 else C('#285685'); c=C('#5b9cc8') if l<-.12 and (x+y*7)%41<3 and y%6==0 else c
        elif l<.025: c=C('#e4d3a0')
        else:
            n=near(x,y); c=C(cols[n]); 
            if near(x+1,y)!=n or near(x,y+1)!=n: c=C('#6b4a34') if (x+y)%4<2 else c
            elif r.random()<.05: c=tuple(int(v*.9) for v in c)
        px[x,y]=c
d=ImageDraw.Draw(im); k='#2a1c1c'
def tree(x,y): d.polygon([(x,y-7),(x-4,y),(x+4,y)],fill='#2f6b3c',outline=k)
def mount(x,y): d.polygon([(x,y-10),(x-8,y),(x+8,y)],fill='#8a8792',outline=k); d.polygon([(x,y-10),(x-3,y-6),(x+3,y-6)],fill='#fff')
for x,y in((92,58),(100,62),(86,63),(112,132),(104,138),(200,112),(206,118),(182,136)): tree(x,y)
for x,y in((148,34),(160,30),(172,35),(246,52),(257,57)): mount(x,y)
def house(x,y,ro): d.rectangle((x-6,y-5,x+6,y+3),fill='#ecdcb4',outline=k); d.polygon([(x-8,y-5),(x,y-12),(x+8,y-5)],fill=ro,outline=k); d.rectangle((x-1,y-1,x+1,y+3),fill=k)
def castle(x,y):
    d.ellipse((x-20,y-4,x+20,y+10),fill='#b9a06a',outline=k); d.rectangle((x-13,y-10,x+13,y+5),fill='#e4cf98',outline=k)
    for q in(-13,0,13): d.rectangle((x+q-3,y-17,x+q+3,y+5),fill='#eddcae',outline=k); d.polygon([(x+q-5,y-17),(x+q,y-26),(x+q+5,y-17)],fill='#3f5f9c',outline=k)
    d.rectangle((x-1,y,x+1,y+5),fill=k)
P={'Alterone':(160,92),'Mouse village':(74,84),'Frozen Bridge':(156,56),'Mermaid Cove':(226,122)}
for a,b in(('Mouse village','Alterone'),('Alterone','Frozen Bridge'),('Alterone','Mermaid Cove')):
    (x0,y0),(x1,y1)=P[a],P[b]; n=int(math.hypot(x1-x0,y1-y0)/6)
    for i in range(1,n): t=i/n; X=x0+(x1-x0)*t; Y=y0+(y1-y0)*t+5*math.sin(t*3.14); d.rectangle((X,Y,X+2,Y+1),fill='#fff3c8')
castle(*P['Alterone']); house(*P['Mouse village'],'#b0523a'); x,y=P['Frozen Bridge']; d.arc((x-10,y-8,x+10,y+8),180,360,fill=k,width=4); d.arc((x-9,y-7,x+9,y+7),180,360,fill='#cfe6f5',width=2); x,y=P['Mermaid Cove']; d.ellipse((x-9,y-8,x+9,y+4),fill='#77706c',outline=k); d.ellipse((x-4,y-4,x+4,y+4),fill='#1c2338')
for x,y in((236,78),(98,122)): d.ellipse((x-6,y-6,x+6,y+6),fill='#5c5560',outline=k)
im=im.resize((w*4,h*4),0); d=ImageDraw.Draw(im); F=lambda s:ImageFont.truetype('C:/Windows/Fonts/georgiab.ttf',s)
def lab(t,x,y,s,bg='#17131f',fg='#ffe9a8'):
    b=d.textbbox((x*4,y*4),t,font=F(s),anchor='mm'); d.rounded_rectangle((b[0]-10,b[1]-6,b[2]+10,b[3]+8),7,fill=bg,outline='#c9a24a',width=2); d.text((x*4,y*4),t,font=F(s),fill=fg,anchor='mm')
for x,y in((236,78),(98,122)): d.text((x*4,y*4),'?',font=F(34),fill='#d8d2dc',anchor='mm')
for n,(x,y) in P.items(): lab(n,x,y+(17 if n=='Alterone' else 11),28 if n=='Alterone' else 22,*(('#f0c44d','#241a10') if n=='Mermaid Cove' else ()))
x,y=P['Mermaid Cove']; d.ellipse((x*4-62,y*4-58,x*4+62,y*4+38),outline='#fff',width=5); 
for s in(-1,1): d.polygon([(x*4+s*92,y*4-10),(x*4+s*70,y*4-26),(x*4+s*70,y*4+6)],fill='#fff',outline='#241a10')
# Amos, big, where you are
A=Image.open('c:/Coding/shining-tactics/public/assets/approved/characters/set__kael__map_my6kjo190.png').convert('RGBA'); f=A.width//3; a=A.crop((f,0,2*f,f)).resize((128,128),0); x,y=P['Alterone']; im.paste(a,(x*4-214,y*4-116),a); lab('You are here',x-37,y+13,20)
d.rounded_rectangle((330,694,950,744),10,fill='#17131f',outline='#c9a24a',width=2); d.text((640,719),'Arrow keys: choose a place      Enter or click: go',font=F(22),fill='#fff',anchor='mm')
im.save(sys.argv[1]+'/world_sketch.png')
