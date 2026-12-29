import json
p='src/data/town_maps.json'; M=json.load(open(p,encoding='utf8')); m=next(x for x in M if x['id']=='alterone_warehouse')
for h,a,b in(('truffles',(10,2),(11,2)),('rikki_tikki',(14,5),(13,5))):
    s=next(l for l in m['lounge'] if l.get('heroId')==h and 'when' not in l); assert (s['col'],s['row'])==a; s['col'],s['row']=b
open(p,'w',encoding='utf8',newline='').write(json.dumps(M,indent=2,ensure_ascii=False)+'\n')
