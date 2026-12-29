import json
def sub(p,*prs):
    t=open(p,encoding='utf8',newline='').read(); crlf='\r\n' in t; t=t.replace('\r\n','\n')
    for a,b in prs: assert t.count(a)==1,(p,a,t.count(a)); t=t.replace(a,b)
    open(p,'w',encoding='utf8',newline='').write(t.replace('\n','\r\n') if crlf else t)
sub('src/schemas/gameSchemas.ts',
("  /** HQ: where everyone else spends their time. A place can belong to one hero. */","  /** HQ: where everyone else spends their time. A place can belong to one hero, and only be theirs once a story moment has happened. */"),
("row: z.number().int().nonnegative(), heroId: z.string().optional() })).optional(),","row: z.number().int().nonnegative(), heroId: z.string().optional(), when: z.string().optional() })).optional(),"))
sub('src/engine/townEngine.ts',
("  lounge?: Array<Square & { heroId?: string }>;\n}","  lounge?: RestingPlace[];\n}\n\nexport type RestingPlace = Square & { heroId?: string; when?: string };"),
("    portals: map.portals.map((p) => ({ ...p, locked: !isOpen(p.unlockFlag, story.flags) })),\n","    portals: map.portals.map((p) => ({ ...p, locked: !isOpen(p.unlockFlag, story.flags) })),\n    lounge: map.lounge?.filter((s) => !s.when || story.flags.includes(s.when)),\n"),
("export function nearestFreeSquare(","""/** Where everyone who is not in the Force spends their time. A corner made during the story beats their first place, and stays empty without them. */
export function restingPlaces(lounge: readonly RestingPlace[], heroIds: readonly string[]): Map<string, Square> {
  const own = new Map<string, RestingPlace>();
  for (const id of heroIds) {
    const spots = lounge.filter((s) => s.heroId === id);
    const spot = spots.find((s) => s.when) ?? spots[0];
    if (spot) own.set(id, spot);
  }
  const taken = new Set(own.values());
  const shared = lounge.filter((s) => !s.when && !taken.has(s));
  const rest = shared.length ? shared : lounge;
  let next = 0;
  return new Map(heroIds.flatMap((id) => {
    const spot = own.get(id) ?? rest[next++ % rest.length];
    return spot ? [[id, { col: spot.col, row: spot.row }] as const] : [];
  }));
}

export function nearestFreeSquare("""))
sub('src/engine/uses.ts',("      needFlag(t.showsWhen, `${m.name}, ${t.name}`);","      needFlag(t.showsWhen, `${m.name}, ${t.name}`);"))
sub('src/game/HqHallScene.ts',
("""    // Heroes with a place of their own go there. The rest share what is left, and nobody is left out when it is full.
    const lounge: ReadonlyArray<{ col: number; row: number; heroId?: string }> = this.hall.lounge?.length ? this.hall.lounge : LOUNGE_SLOTS;
    const own = new Map(reserves.flatMap((c) => { const spot = lounge.find((s) => s.heroId === c.id); return spot ? [[c.id, spot] as const] : []; }));
    const taken = new Set(own.values());
    const shared = lounge.filter((s) => !taken.has(s));
    let next = 0;
    for (const cand of reserves) {
      const slot = own.get(cand.id) ?? (shared.length ? shared[next++ % shared.length] : lounge[next++ % lounge.length]);
      this.spawnMember(cand, slot.col, slot.row, false);
    }
""","""    const places = restingPlaces(this.hall.lounge?.length ? this.hall.lounge : LOUNGE_SLOTS, reserves.map((c) => c.id));
    for (const cand of reserves) {
      const spot = places.get(cand.id)!;
      this.spawnMember(cand, spot.col, spot.row, false);
    }
"""),
("  nearestFreeSquare,\n","  nearestFreeSquare,\n  restingPlaces,\n"),
("""    const badge = this.add.graphics();
    badge.fillStyle(isActive ? 0xffe875 : 0x7af0ff, 1);
    badge.fillRect(-2, -20, 4, 2);

""",""),
("this.cfg.lookFor(candidate.id), [badge]);","this.cfg.lookFor(candidate.id));"),
("    if (fallen) badge.destroy();\n",""),
("    const taken = [...this.placed.values()].map(","    const taken = [...this.placed.values(), { col: this.playerCol, row: this.playerRow }].map("))
# spots
p='src/data/town_maps.json'; raw=open(p,encoding='utf8',newline='').read(); M=json.loads(raw)
assert raw.rstrip()==json.dumps(M,indent=2,ensure_ascii=False)
m=next(x for x in M if x['id']=='alterone_warehouse')
new={'thane':((7,7),(2,10),'home_brewery'),'aldric':((6,6),(4,14),'home_training'),'nyala':((10,5),(14,9),'home_library'),'truffles':((10,2),(8,1),'home_kitchen'),'kel':((9,5),(12,16),'home_plants'),'rikki_tikki':((14,5),(14,13),'home_practice')}
for h,(a,b,w) in new.items():
    s=next(l for l in m['lounge'] if l.get('heroId')==h and 'when' not in l); s['col'],s['row']=a
    m['lounge'].append(dict(col=b[0],row=b[1],heroId=h,when=w))
allp=[(l['col'],l['row']) for l in m['lounge']]; assert len(set(allp))==len(allp)
open(p,'w',encoding='utf8',newline='').write(json.dumps(M,indent=2,ensure_ascii=False)+'\n')
