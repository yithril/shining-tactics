import json
p='src/data/town_maps.json'; raw=open(p,encoding='utf8',newline='').read(); M=json.loads(raw)
assert raw.rstrip()==json.dumps(M,indent=2,ensure_ascii=False)
C={t['id']:t['code'] for t in json.load(open('src/data/tiles.json',encoding='utf8'))}
m=next(x for x in M if x['id']=='alterone_warehouse')
put={(1,15):'inside_stone',(2,15):'inside_stone',(3,15):'inside_stone',(4,15):'inside_stone',(1,16):'bookcase_plants',(2,16):'bookcase',(4,16):'desk',(1,17):'plant'}
for (c,r),i in put.items():
    row=m['topRows'][r]; assert row[c]=='.',(c,r,row[c]); m['topRows'][r]=row[:c]+C[i]+row[c+1:]
a=next(l for l in m['lounge'] if l.get('heroId')=='aldric'); assert (a['col'],a['row'])==(4,15); a['row']=14
open(p,'w',encoding='utf8',newline='').write(json.dumps(M,indent=2,ensure_ascii=False)+'\n')
