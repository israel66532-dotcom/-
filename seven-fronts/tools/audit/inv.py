# builds INVENTORY.md. class: L library, M library+code, G generated, N code by nature
import json,glob,os,collections
A='/tmp/claude-0/s/259554362446/scratchpad/audit/'
R=[]
def sec(s): R.append(s)
def r(n,where,src,c,sc,note,own=''): R.append((n,where,src,c,sc,note,own))
V='vehicles agent';B='buildings agent';F='effects agent';S='sound agent';W='world agent';O='OPEN'
X='src/models-ext.js, assets/models/'
sec('1. Units (view.js rmodel/spawn/draw)')
for n,a in [('merkava','"Merkava Mk.4", Arlassar'),('d9','"Armoured army bulldozer", renat3846'),('truck','"Ural 4320", Brout'),('rifle','"Polish soldier", buh'),('spike','"Polish soldier", buh'),('commando','"Polish soldier", buh'),('militant','"Polish soldier", buh'),('kornet','"Polish soldier", buh'),('roem','"M109A6 Paladin", Txy2u'),('lahak','"M142 HIMARS", xFORTUNAx'),('ew','P-18 radar (xFORTUNAx) on Ural (Brout)'),('apache','Thomas Koenders'),('f35','andertan'),('f15','AConnorB'),('quad','loundzzz'),('hermes','"MQ-9 Reaper", Tyler V Howell'),('harop','"Harpy Drone", Late Nite Game Studios'),('saar','corvette, xFORTUNAx (replaced the frigate today)'),('abrams','Fri13Day'),('bmp','"BMP-1", buh'),('t72','"T-72M1", BBDAYLC'),('grad','"BM-21 Grad", Basic Hsu'),('shahed','Chenzoss'),('c130','helijah'),('boat','"Patrol Boat I", gogiart; paint and launcher ours')]:
  r(n,X+n+'.bin',a+', CC BY 4.0','L' if n!='boat' else 'M','1-2' if n not in('ew','saar','boat') else '-','credit line missing from public/CREDITS.txt at snapshot' if n in('ew','saar','boat') else '',V)
r('b2',X+'b2.bin','"B-2A Spirit", mgg8, CC0','L','-','',V)
r('technical (gun pickup)','models-eveh.js; new technical.bin in tree','library file connected in the tree today (Zhabotinsky pickup, buh gun, CC BY 4.0)','L','5 before','was a blocky white box with flat blue windows; new version not judged',V)
r('namer (APC)','src/models-veh.js; namer.bin just written','library file written, not connected at snapshot','G','3','Merkava hull + library weapon station',V)
r('recognition panel on units','models-ext-draw.js node "mark"','flat coloured plate','G','3','could be a fabric scan (ambientCG Fabric048, downloaded) on the same plate',O)
r('unit movement, turrets, rotors, recoil','view.js, sim.js','code','N','-','motion, not picture')
sec('2. Munitions in flight')
for n,a in [('missile','AGM-114'),('rocket','Hydra 70'),('interceptor','AIM-120, greyed'),('tomahawk','Kh-55'),('bomb','JDAM'),('ballistic','R-17')]:
  r(n,'models-air.js / models-legacy.js; new '+n+'.bin',a+' by xFORTUNAx, CC BY 4.0, connected in the tree today','L','-','not judged; spares in audit/assets/'+n,V)
r('fpv drone munition','models-air.js','uses quad library model for units; projectile generated','M','3','reuse quad.bin',V)
r('shells and bullets','fx streaks S_TRACER','light streak only','N','-','real shells are not visible; the streak is an effect')
r('parachute','view.js SphereGeometry cap','generated half sphere','G','-','"Army Parachute" (amaraklov, CC BY) ready in chute/',O)
sec('3. Wrecks and ruins of combat')
r('destroyed vehicle','view.js die/stepWrecks','same library model tinted black, sinks into the ground','M','3','burnt-metal scan on it (wreckmat/) and keep it; civil wrecks from carwreck/',O)
r('destroyed building','view.js die/stepWrecks','building tinted dark, sinks; no rubble left','G','4','leave rubble/ and ruin/ library pieces on the footprint',O)
r('soot on damaged building','view.js worn()','whole building multiplied darker','G','3','smoke-stain decals around openings; scorch/ scans',O)
sec('4. Military buildings')
for n in ['barracks','hq','power','supply','factory']: r(n,'src/models-bext-il.js, assets/buildings','library parts (CREDITS [Buildings and props], CC BY / CC0) assembled by code; flags, stripes, slabs, lamp posts still code','M','2','',B)
for n,sc in [('dronebase','3'),('airbase','3'),('tech','5'),('tower','3'),('irondome','4'),('beam','3'),('sling','4'),('arrow','4')]: r(n,'src/models-bld.js','generated','G',sc,{'irondome':'xFORTUNAx NASAMS / Hawk launchers as donors','arrow':'Chenzoss launcher, Sketchfab 8da85bde','sling':'xFORTUNAx Hawk XXI launcher c9e32f76'}.get(n,''),B)
for n,sc in [('ehq','3'),('ecamp','3'),('eworkshop','3'),('tunnel','3'),('erocket','3'),('edrone','3'),('eballistic','3'),('esam','3'),('etower','3'),('ebunker','3')]: r(n,'src/models-ebld.js, models-ebld2.js','generated, with library surface scans',('G'),sc,'',B)
sec('5. Civil buildings')
for n in ['house0','house1','house2','house3','vill0','vill1','vill2']: r(n,'src/models-bext-civ.js','library bodies and roof parts (buildings agent), garden and yard by code; in the tree today','M','5 before','replaces the red-roofed toy houses, which stay only as a fallback; one private picture of the new ones seen, about 2',B)
r('town background houses (bg_*, 10 kinds)','world-features.js (being written)','kinds named, models not seen','G','-','should reuse the same library houses',B)
r('supply pile','models-legacy.js pile','generated crates on a slab','G','4','crate/ and barrel/ downloads (CC0)',O)
r('civil economy buildings (port, rig, power, desalination, high-tech, industry, farm)','src/models-bext-econ.js (being written)','library parts planned','G','-','not drawn at snapshot','civil life agent')
r('merchant ships (container, cargo, tanker, ferry, fishing)','assets/models/t*.bin','library, CC BY','L','-','not judged; [Civil life] credits due','civil life agent')
sec('6. Scenery props (src/world-props.js PROPS, placed by world-features.js, drawn by world-decor.js)')
P=[('car','parked civilian cars, 39 on 5 maps','5','car/, van/ (Zhabotinsky, Hiltz, Comrade1280)'),('wreck','car wreck, 9','4','carwreck/ (Renafox, Ibrahimli)'),('rubble','rubble heap, 30','4','rubble/ scans + rubbletex/'),('ruin','roofless house, 25','5','ruin/d74a108f, 4e5b3acd, a1959927; bext/raw 0ed14367, f67e798c, c5a76fcf'),('pylon','high-voltage pylon, 23','3','pylon/ 2 models'),('hwire','high-voltage line','2','thin line; keep geometry'),('pole','power pole, 49','2','pole/ (Poly Haven CC0, CGMeller)'),('wire','power line','2','thin line; keep geometry'),('lamp','street lamp, 68','3','lamp/21964142 (KMB3D)'),('flood','floodlight mast, 42','3','lamp head from lamp/; otherwise none found'),('sign','road sign, 5','3','no unbranded Israeli-type sign found'),('board','billboard, not placed now','-','drop'),('bfence','border fence, 126','4','bfence/, fence/ (TampaJoey pack, FrodoUndead)'),('fence','chain-link fence, 50','3','fence/modular_chainlink_fence (CC0)'),('twall','concrete T-wall, not placed now','-','twall/ 2 models'),('wall','dry-stone field wall, 163','4','wall/ 2 models'),('hesco','earth-filled barrier, 60','4','already in repo buildings kit (polbrainstorm)'),('sandbag','sandbags, 182','3','already in repo buildings kit (00amza)'),('block','road block, 3','-','barrier/ (Poly Haven CC0)'),('guard','guard post, 5','4','bext/raw 963071f5, 042f327a'),('tower','watch tower, not placed now','-','as above'),('wtower','water tower, 4','4','wtower/bff3a33d is American in shape: keep the concrete mushroom form with a scanned concrete'),('tank','roof/ground water tank, not placed now','-','bext/raw 1745c92e'),('ghouse','greenhouse, not placed now','-','ghouse/ (weak, see report)'),('shed','farm shed, 1','4','library warehouse parts in repo'),('villa','villa, 1','5','library houses'),('crate','crates, 153','3','crate/ 3 models (CC0)'),('barrel','barrels, 140','3','barrel/barrel_03 (CC0)'),('cont','container, 2','-','library container already in repo'),('whouse','warehouse, 1','4','library warehouse already in repo'),('umbrella','beach umbrella, 37','4','umbrella/ 2 models'),('goal','football goal, 2','3','goal/ (Mc1800p)'),('pumpjack','oil pump, 7','4','pumpjack/ 2 models'),('otank','oil tank, 1','4','otank/ (Duane\'s Mind); bext/raw 63c001e7'),('pipe','pipeline, 26','4','pipe/ (Poly Haven CC0; Modular Pipes)'),('flare','gas flare stack, 1','-','none found; build from pipe/ parts'),('crane','port crane, 2','4','crane/ (Kovalchuk)'),('boat','fishing boat, 10','5','boat/ 3 models'),('lhouse','lighthouse, 1','4','lhouse/ (Lora)'),('portal','tunnel portal, 2','4','portal/'),('vent','ventilation cap, 4','-','vent/ (matousekfoto)'),('mast','radio mast, 4','3','radio tower already in repo buildings kit'),('turbine','wind turbine, 7','3','turbine/ 2 models'),('rail','guard rail, not placed now','-','rail/ 2 models'),('solar','solar panels, not placed now','-','not sourced'),('fmark','border marker, 23','3','small post; low value'),('sock','windsock, 3','3','sock/ (mira9)'),('radome','radar dome, 2','3','only a Red Alert fan model found: rejected'),('tuft','grass tufts, thousands','2','Poly Haven plant scans as sprites would do'),('reed','reeds','2','as above')]
for n,t,sc,nt in P: r(n+' ('+t+')','world-props.js','generated','G',sc,nt,O)
sec('7. Plants and rocks (world-decor.js impostors)')
for n in ['bush a-e','rock a-c','pine x2','cypress x2','olive x3','palm x2']: r(n,'assets/p, assets/t','Poly Haven scans, CC0'+('' if n[0] in'br' else '; trunks/composition by code'),'L' if n[0] in 'br' else 'M','2' if 'cyp' not in n else '3','')
sec('8. Ground, roads, water')
for n in ['rocky_terrain_02 (grass)','aerial_grass_rock','dirt_aerial_03','aerial_beach_01','coast_sand_01','aerial_rocks_02','aerial_asphalt_01','aerial_sand','dry_ground_01','marble_cliff_05','rocky_terrain','dirty_concrete','aerial_ground_rock','withered_grass','snow_field_aerial','farm_soil','rocks_ground_06']: r('ground layer '+n,'world-ground.js, assets/g','Poly Haven, CC0','L','2','')
r('building surface scans (11)','assets/s, surf.json','Poly Haven, CC0','L','2','')
r('land colour of the country map','world.js, assets/map/sat.webp','Sentinel-2 cloudless 2016, EOX, CC BY 4.0','L','-','credited in CREDITS.txt; wording EOX asks for: "Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)"',W)
r('relief, coast, rivers of the country map','world-mapdata.js (new)','elevation tiles + Natural Earth','L','-','source and credit of the elevation tiles to be named by the world agent',W)
r('relief of the other missions','world-terrain.js','noise','G','2','could take real elevation the same way; low need',W)
r('road shape and network','world-terrain.js, world-geo.js','code over scans; Natural Earth roads downloaded','M','2','',W)
r('road markings, patches, cracks','world-ground.js road shader','drawn in shader','G','3','roadlines/, roaddecal/, road/ (ambientCG, Poly Haven, CC0)',O)
r('field parcels, crop rows','world-ground.js','code masks over scans','M','3','')
r('tyre tracks, paths, stains','world-ground.js markTex','code masks','G','3','track/muddy_tracks, roaddecal/TireTracks001 (CC0)',O)
r('sea, river, foam','world-ground.js createWater','shader','N','2','could read a scanned normal map; motion stays code')
r('puddles, wetness, snow cover','world-ground.js','shader','N','2','')
sec('9. Sky, light, weather, picture')
r('sky, clouds, stars, reflections','world-sky.js','shader','G','2','Poly Haven HDRI (CC0) for reflections; the sky itself is hardly in view',O)
for n,w in [('sun, shadows, ambient light','world-env.js'),('night lamps and light pools','world-glsl.js'),('fog of war, haze','world-ground.js / world-post.js'),('rain, dust, snow in air','world-env.js'),('tone mapping, bloom, AO','world-post.js'),('noise textures','world-noise.js')]: r(n,w,'code','N','-','')
sec('10. Effects (fx*.js; library sequences now being wired by the effects agent)')
for n,s,c,sc in [('explosions s/m/l','fx-books.js ex0-ex2: simulated sequences, CC0','L','4 before'),('fire','fl0, fl1, CC0','L','4 before'),('smoke, burning columns','sm0, sm1, cl0, CC0','L','4 before'),('muzzle flash','mz0, CC0','L','3 before'),('dirt and dust bursts','dt0, CC0','L','3 before'),('scorch mark','sc0 mixed with code noise','M','3'),('missile and rocket trails','trail.webp strip on code ribbon','M','5 before'),('tracers','fx-streaks.js, code','G','3'),('sparks, fragments of light','fx-streaks.js, code','N','2'),('flying debris chunks','fx chunkGeometry, code','G','-'),('blast ring, heat glow','fx-decals.js, code','N','-'),('crater in the ground','none: only a flat scorch','G','3'),('laser beam','fx.js, code','N','-'),('intercept burst and flash','library sequence + code light','M','3'),('ship wake, splashes','fx.js, code','G','-'),('jet exhaust, rotor dust','fx.js, code','G','-'),('flares','fx-particles.js, code','G','-')]:
  r(n,'src/fx*.js',s,c,sc,{'flying debris chunks':'rubble/0d654a6e, 284ab0ce pieces','crater in the ground':'crater/ pack, crater/moon_meteor_01','scorch mark':'scorch/burned_ground_01 scan also ready'}.get(n,''),F if n not in('flying debris chunks','crater in the ground') else O)
sec('11. Sounds (src/audio.js; recordings packed today in src/audio-bank.js, not yet connected at snapshot)')
for n in 'rifle|machine gun|autocannon|cannon|artillery|missile launch|rocket launch|interceptor launch|intercept|laser|bomb|collapse|explosion small|explosion medium|explosion large|jet|drone|thunder|siren'.split('|'): r(n,'audio.js','synthesis; '+('recording packed, not connected' if n not in('machine gun ','laser','siren') else 'no recording packed'),'G','not judged','',S)
for n in 'building start|building ready|placing|click|hover|error|select|move|attack|cash|alert|rank|victory|defeat'.split('|'): r('interface: '+n,'audio.js','synthesis','G','not judged',('recording packed, not connected' if n in('building start','building ready','placing','click','select','move','attack','cash') else 'no recording packed'),S)
for n in 'wind|night|sea|rain|birds'.split('|'): r('ambience: '+n,'audio.js','synthesis; recording packed, not connected','G','not judged','',S)
r('music and its 8 percussion voices','audio.js','original score played by synthesis','G','not judged','sampled instruments or CC0 tracks possible',S)
r('spoken messages','main.js say()','browser speech voice','N','-','')
r('mixing, distance, stereo position','audio.js','code','N','-','')
sec('12. Interface')
r('fonts Rubik, Karantina','@fontsource','OFL 1.1','L','1','')
r('command symbols (8)','ui.js SYM','hand-drawn SVG','G','3','icons/game-icons (CC BY 3.0), 28 symbols ready',O)
r('cursors','main.js CUR/CURS','hand-drawn SVG','G','2','crosshair, halt, shield from the same set',O)
r('unit and building pictures on cards','view.js renderIcons','rendered from the game models','N','3','improve by themselves with the models')
r('panels, bars, buttons','style.css','flat colour and gradients','G','3','ui/ (6 metal/fabric scans, CC0)',O)
r('minimap picture','world-terrain.js renderMinimap','drawn from the terrain','N','3','follows the terrain')
r('minimap dots, view frame','ui.js','code','N','-','')
r('selection rings, order and range markers, placement ghost','view.js ring/line/rect/quad','code','N','2','interface marks, not objects')
r('health bars, rank marks','main.js overlay','code','N','2','')
r('application icon','public/icon.png','drawn','G','-','')
r('loading and boot screen','style.css, index.html','gradient','G','3','worldmap/ image as background',O)
r('layout, tooltips, news panel','ui.js, news.js','code','N','-','')
sec('13. Campaign screen and menu')
r('globe borders','globe.js, world-atlas countries-50m','Natural Earth, public domain','L','2','')
r('globe land, relief and sea colour','globe.js shader','noise','G','4','worldmap/bluemarble (NASA, public domain), 8192x4096 + Middle East 8192x6242',O)
r('globe atmosphere, stars','globe.js','shader','N','2','')
r('front markers and labels','globe.js, main.js','code','N','-','')
cnt=collections.Counter();own=collections.Counter()
o=['# Inventory of visible and audible elements','',
'Snapshot 29 Dec 2026, 10:32 UTC, of the working tree while other agents were writing to it. "At snapshot" means the source on disk then.',
'','Class: **L** library, **M** library material plus generated parts, **G** generated by code, **N** code by nature.',
'Score: how artificial it looks at play distance in screenshots, 1 real to 5 toy; "-" not seen or not applicable; "before" = the version replaced by library sequences in the tree, new version not judged. Counts of props are the total placed over the eight missions, before the new country map.','','@@TOT@@','']
for x in R:
  if isinstance(x,str): o+=['','## '+x,'','| Element | Where | Source | Class | Score | Library option or note | Handled by |','|---|---|---|---|---|---|---|']; cur=x; continue
  cnt[(x[3])]+=1; cnt[(cur.split(' ')[0],x[3])]+=1
  if x[3] in'GM' and x[6]: own[x[6]]+=1
  o.append('| '+' | '.join(str(y).replace('|','/') for y in x)+' |')
T=sum(cnt[k] for k in 'LMGN'); t=['## Totals','',f'{T} elements: **{cnt["L"]} library, {cnt["M"]} mixed, {cnt["G"]} generated, {cnt["N"]} code by nature.**','','| Group | L | M | G | N |','|---|---|---|---|---|']
for x in R:
  if isinstance(x,str): g=x.split(' ')[0]; t.append(f'| {x.split(" (")[0]} | '+' | '.join(str(cnt[(g,c)]) for c in 'LMGN')+' |')
t+=['','Generated or mixed, by who handles it: '+', '.join(f'{k} {v}' for k,v in own.most_common())+'.']
s='\n'.join(o).replace('@@TOT@@','\n'.join(t))
s+='\n\n## Downloaded material (audit/assets)\n\n| Path | Title | Author | Licence | Triangles | Textures | Verdict |\n|---|---|---|---|---|---|---|\n'
ver=json.load(open(A+'tools/verdict.json')) if os.path.exists(A+'tools/verdict.json') else {}
for f in sorted(glob.glob(A+'assets/*/*/provenance.json')):
  p=json.load(open(f)); k=os.path.relpath(os.path.dirname(f),A+'assets'); q=lambda v:str(v if v not in(None,[],{}) else '-').replace('|','/').replace('\n',' ')
  a=p.get('author') or p.get('authors'); a=', '.join(a) if isinstance(a,(dict,list)) else a
  tx=p.get('textures'); tx=len(tx) if isinstance(tx,(list,dict)) else tx
  s+=f"| {k} | {q(p.get('title') or p.get('name'))} | {q(a)} | {q(p.get('licence') or p.get('license'))} | {q(p.get('triangles'))} | {q(tx)} | {ver.get(k,'ready')} |\n"
open(A+'INVENTORY.md','w').write(s); print('\n'.join(t))
