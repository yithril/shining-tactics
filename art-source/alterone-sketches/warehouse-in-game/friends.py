import json
p='src/data/town_maps.json'; raw=open(p,encoding='utf8',newline='').read(); M=json.loads(raw)
assert raw.rstrip()==json.dumps(M,indent=2,ensure_ascii=False)
m=next(x for x in M if x['id']=='alterone_warehouse'); L=m['lounge']
for h,c,r,w in(('tristran',13,10,'home_library'),('jabari',2,13,'home_training'),('grum',3,11,'home_brewery'),('sylia',7,2,'home_kitchen')):
    assert any(l.get('heroId')==h for l in L) and not any(l.get('heroId')==h and l.get('when') for l in L) and not any((l['col'],l['row'])==(c,r) for l in L)
    L.append(dict(col=c,row=r,heroId=h,when=w))
open(p,'w',encoding='utf8',newline='').write(json.dumps(M,indent=2,ensure_ascii=False)+'\n')
