import json,re
p='public/assets/approved/audio/manifest.json'; a=json.load(open(p,encoding='utf8'))
for n in('Warehouse','Barracks','Castle'):
    i=n.lower()+'_hq_theme'
    if not any(t['id']==i for t in a): a.append(dict(id=i,name=n+' HQ Theme',file=f'/assets/approved/audio/{i}.mp3',role='hq',loopStartMs=0,loopEndMs=0,weight=1))
open(p,'w',encoding='utf8',newline='\n').write(json.dumps(a,indent=2,ensure_ascii=False)+'\n')
p='src/data/town_maps.json'; t=open(p,encoding='utf8',newline='').read()
new,k=re.subn(r'("id": "alterone_warehouse",)(\r?\n\s*)',r'\1\2"bgmTrackId": "warehouse_hq_theme",\2',t)
assert k==1,k; json.loads(new); open(p,'w',encoding='utf8',newline='').write(new)
