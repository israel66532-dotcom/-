# Module contract — Seven Fronts (שבע חזיתות)

An ORIGINAL modern-day RTS (base building, economy, unit production, air defence). Not a clone:
no names, art, characters, music, UI or maps from any existing game. No real people. No real
organisation logos or official emblems. Stylised, no blood.
Stack: three.js 0.18x ES modules, bundled by esbuild (`npm run build`), run in Electron / browser, offline:
no network fetches at run time, no downloaded assets. Everything is procedural.
Units: 1 world unit ~ 1.5 m but stylised. +Y up, **vehicles and aircraft face +Z**. Origin = ground centre.

## src/models.js
`export function buildModel(key, pal) -> { nodes: [{ name, pos:[x,y,z], geo: THREE.BufferGeometry }], muzzle:[x,y,z], height:number, walk?: [geoA, geoB] }`
* `pal = { main, dark, light, accent }` hex numbers (faction paint). Cached by the caller; must be deterministic.
* First node is always `hull` at pos 0 (static body). Further node names, only where the thing has them; each
  node's geometry is modelled around its own pivot, `pos` is that pivot relative to the hull origin:
  `turret` (yaws around Y, gun points +Z), `rotor` (spins around Y), `trotor` (tail rotor, spins around X), `radar` (spins slowly around Y).
* `muzzle` is relative to the turret pivot if there is a turret, else to the hull. `height` = top, for health bars.
* Geometry: ONE merged non-indexed BufferGeometry per node, attributes exactly `position`, `normal`, `color` (vec3 float, LINEAR
  working-space colour — convert via THREE.Color(hex)), `glow` (float, 0 normally; 0.5-3 for lit windows, engines, lamps, screens). No uv. Flat shaded.
  Bake a little fake ambient occlusion in the colour (darker near the ground / undersides).
* Budget: infantry <700 tris, vehicles 600-2500, aircraft 500-2000, buildings 800-5000.
* No materials, no meshes, no canvas: geometry only (must also run in plain node).
* `export const MODEL_KEYS = [...]` and `export const DECOR = { key: (seedInt)=>geo }`.

Keys and approximate footprint (width x length, height):
Israeli: `d9` armoured bulldozer 2.8x4.4, `truck` supply truck 1.8x4.2 , `rifle` / `spike` (launcher on shoulder) / `commando` (single soldier, ~1.5 tall, chunky readable
proportions, `walk` = two stride frames, hull = standing), `namer` heavy APC w/ remote turret 2.7x5, `merkava` Mk4 (wedge turret, rear chain-ball curtain, APS panels) 2.8x5.4,
`roem` wheeled 155mm howitzer long barrel 2.2x6, `lahak` tracked rocket launcher (turret= pod) 2.2x5, `ew` electronic-warfare truck with antennas+radar 2x4.5,
`f35`, `f15` (twin tail, big) ~6 span 7 long, `apache` heli w/ longbow mast (rotor, trotor) 6 long, `hermes` long-wing UAV 7 span, `harop` loitering munition delta 2.4 span, `quad` one small quadcopter 0.9, `saar` corvette 4.5x16 (turret= bow gun, radar),
US: `abrams` tank 2.8x5.6, `c130` 4-prop transport 16 span, `uh60` transport helicopter 8.6 long (hull, rotor, trotor), `b2` flying wing 16 span, `tomahawk` cruise missile 2.4 long.
Enemy: `militant` / `kornet` (tube ATGM) (soldier with `walk`), `technical` pickup w/ HMG turret 1.9x4, `bmp` 2.4x4.8, `t72` 2.7x5.2, `grad` 6x6 truck w/ rocket tubes turret 2x5.4, `boat` fast attack boat 1.8x5, `shahed` delta-wing drone 2.6 span, `fpv` 0.8.
Projectiles: `missile` 1.2 long, `rocket` 1.6 long, `interceptor` slim 1.8, `ballistic` 5 long, `bomb` 1.2. All point +Z, centred on origin.
Buildings, footprint (x by z), Israeli: `hq` 12x12 (command post, comms masts, helipad mark, radar), `power` 8x8, `supply` 10x10 (warehouse + loading yard with crates), `barracks` 10x8, `factory` 12x10 (big doors at +Z),
`airbase` 24x16 (control tower on the -Z edge, hangars there; tarmac with 4 parking pads centred at x=-9,-3,3,9, z=3), `dronebase` 10x8, `tech` 10x10 (modern glass ops centre, domes, screens),
`irondome` 6x6 (tilted box launcher as `turret`, radar truck), `sling` 6x6, `arrow` 8x8 (vertical canisters, big flat radar), `beam` 4x4 (laser turret with lens), `tower` 4x4 (remote weapon station: turret).
Enemy: `ehq` 12x12 fortified compound, `ecamp` 10x8, `eworkshop` 12x10, `tunnel` 4x4 shaft entrance under camo net, `erocket` 6x6 ground rocket battery (turret), `edrone` 8x8 rail launchers with drones,
`eballistic` 8x8 large TEL with raised missile, `esam` 6x6 SAM battery (turret, radar), `etower` 4x4 sandbag MG nest (turret), `ebunker` 14x14 hardened underground facility entrance built into rock.
Neutral: `house0`..`house3` ~6x6 modern Israeli homes (white, red-tile roofs or flat with solar boilers), `vill0`..`vill2` ~6x6 Middle Eastern village houses (sandstone, flat roof, water tanks), `pile` 5x5 supply crates pile.
DECOR keys (no palette): `pine`, `cypress`, `olive`, `palm`, `bush`, `rock` — ~1-4 units, 60-250 tris, same attributes.

## src/audio.js — see the agent brief. ## src/globe.js — see the agent brief.

## src/world.js  (terrain, water, sky, weather, light, post-processing)
Map is 240x240 world units, x east 0..240, z south 0..240; nav cell = 2 units (N=120, index = cz*120+cx). Camera: perspective, looks down 45-60 deg from 25-100 units
away, free yaw; it is owned by the caller. Input `mission` = an entry of MISSIONS in src/data.js (biome, seed, hills, sea, time, weather, player, towns, vill, piles, foes, ships, boats, edge).
`export function createWorld(renderer, mission, quality)` quality 'low'|'med'|'high'|'ultra' ->
{ scene, sun, heightAt(x,z), waterY, normalAt?, land: Uint8Array(N*N) 1=walkable, sea: Uint8Array(N*N) 1=navigable water, unitMat: shared material for every buildModel geometry
  (vertex colours + `glow` attribute, fog-of-war aware, also works on InstancedMesh; envmap/roughness look), makeUnitMat(opts) variants (e.g. {transparent, opacity, tint, emissive}) ,
  setFog(Uint8Array N*N: 0 hidden,1 explored,2 visible) (temporal smoothing inside update), minimap: canvas 240x240 of the terrain without fog,
  update(dt, camera, focusVec3, time), render(camera), resize(w,h), addDecor? internal, clearDecor(x,z,r) removes trees under a new building, lightning flashes in rain, dispose() }
Determinism: same mission -> same terrain, seeded RNG only. All foes/towns/piles/player pads flat, reachable by land from the player (roads guarantee it); ships/boats points are connected sea.
Beyond the map edge the terrain continues ~100 units and dissolves in haze (never a visible hard edge from any camera yaw).

## src/fx.js  (all combat effects)
`export function createFx(scene, world, quality)` -> object; all positions are world coords; colours tuned for ACES + bloom:
 explosion(x,y,z,size, kind) kind 'ground'|'air'|'nuke-less big' : size 0.5 bullet hit .. 1 grenade .. 2 shell .. 4 vehicle .. 8 building .. 14 bunker-buster (flash, fireball, sparks, dirt, shockwave ring, lingering smoke, scorch decal when on ground)
 intercept(x,y,z) bright high-altitude interception burst with streaking fragments ; muzzle(x,y,z,yaw,scale) ; tracer(ax,ay,az,bx,by,bz,colorHex,heavy) ; impact(x,y,z,'dirt'|'metal'|'water',k) k on water only: .6 bullet, 1.7 rocket, 2.6 shell, 4.5 missile, 6 boat of explosives
 laser(ax,ay,az,bx,by,bz) call every frame while on ; smokePuff(x,y,z,size,darkness,life,rise) ; fire(x,y,z,size) call repeatedly for burning things ; dust(x,y,z,size,colorHex?) ; 
 helicopters (src/fx-heli.js): wash(x,y,z,radius,strength,vx,vz) wind of a rotor, y = ground or water ; chain(x,y,z,yaw,i,X,Y,Z,vel) one 30 mm round and where it strikes ; hellfire(x,y,z,yaw,vx,vz) a missile leaves its rail ; blades(x,y,z,vx,vz) the rotor breaks on the ground
 trail(kind) -> { add(x,y,z), end() } kinds 'interceptor' (long luminous white-orange, lingering smoke), 'missile','rocket','ballistic','drone'(faint),'cruise','jet' (thin contrail/afterburner) ; smooth ribbon or dense sprites, no gaps at 100 units/s
 debris(x,y,z,n,colorHex,power) tumbling chunks ; ring(x,y,z,r,colorHex,life) ground pulse e.g. order marker / EW pulse ; on water (fx-sea.js): foam, spray, steam, path (light of a fire at night); wakes are a mesh of the view (wakes.js) ; paraFlash etc. optional ; shake() -> current camera shake amount (decays)
 update(dt, camera) ; dispose().  Fixed pools, zero per-frame allocation, 8000+ particles on 'ultra', <3 ms CPU per frame in a heavy battle. Constant number of dynamic lights.

## Surface upgrade (models v2 + unitMat)
buildModel / DECOR geometry gains a 5th attribute `surf` (float, constant per part): 0 painted armour, 1 bare metal, 2 concrete/plaster, 3 glass, 4 rubber/tracks, 5 fabric/canvas/skin, 6 asphalt/ground slab,
7 foliage, 8 bark/wood. Normals are now authored: smooth across curved surfaces, hard at real edges, with small bevels that catch light. world.js `unitMat` reads `surf` (missing attribute = 0) and derives
roughness, metalness and object-space procedural detail from it in the shader (no uv): fine grain, panel lines, dust near the ground, edge wear, streaks, concrete mottling, glass reflection from the environment map.
Detail must be anchored in OBJECT space of each mesh so that it does not swim when units move or turrets turn.

## Photoreal direction (overrides "stylised")
The look is realistic: scanned CC0 materials, physically plausible light, natural muted colour, no toy saturation. All third-party assets are CC0 (Poly Haven / ambientCG), listed in `public/CREDITS.txt`.
Ownership: photoreal agent = src/world-ground.js, world-glsl.js, world-detail.js, world-unit.js, world-decor.js, world-post.js, world-env.js, world-sky.js, new src/assets*.js and assets/.
World agent = src/world.js, world-terrain.js, world-props.js, world-noise.js. Models agent = src/models*.js. Effects agent = src/fx*.js. Need a change in someone else's file: message the owner (agent ids are given in the briefs), do not edit it.
Assets must work from file:// (Electron) with no network: WebGL refuses file:// images, so textures are bundled by esbuild (binary / dataurl loader) and decoded with createImageBitmap from a Blob. Total added size at most 70 MB.
`export async function loadAssets(renderer, quality, onProgress)` in src/assets.js is awaited once by main.js before the first createWorld; createWorld itself stays synchronous.

## Scanned / authored vehicle models (CC Attribution)
Vehicles, aircraft, drones and soldiers come from downloaded CC BY models where a good, clean one exists; src/models.js stays as fallback. Buildings and props also come from libraries (CC BY / CC0): the buildings agent owns src/models*.js (except models-ext*), src/models-bext*.js and assets/buildings/. The vehicle-asset agent owns src/view.js, src/models-ext*.js and assets/models/.
Every used model is credited (title, author, source URL, licence, "modified") in `public/CREDITS.txt` and in the in-game credits screen. Anything that looks extracted from a commercial game, or a re-upload of someone else's work, is not used.

## Civil economy, news and civil life (binding for the three agents and for me)
Idea: the home front carries the front line. The country works, trades and ships; every siren, every hit on a city and every blocked sea lane costs money.
Ownership: economy agent = src/econ.js, src/sim.js, src/data.js, src/israel.js, test/. News agent = src/news.js, src/news.css, src/ui.js, src/style.css, src/main.js.
Civil life agent = src/life.js, src/models-bext-econ.js, civil files in assets/models/ and assets/life/.

Sites: `mission.econ = [{ k, n, x, z }]`, k is a BLDS key with `econ: true` (team 0, not commandable, not sellable, can be hit and rebuilt):
cport (port), crig (gas rig, in the sea), cpower (coastal power station), cdesal (desalination), chitech, cindustry, cfarm, cmarket, cminerals (Dead Sea works), cairport.
Sea lanes: `mission.lanes = [{ to: siteIndex, pts: [[x, z], ...] }]`, from the map edge to a port, water all the way.
Trade ships are ordinary ents (team 0, kind 'ship', `def.trade: true`, never controllable): keys tcontainer, tcargo, ttanker, tfishing, tferry.

`sim.econ` (plain data, read by news.js, ui.js, life.js; only the sim writes it):
  { perMin, sectors: [{ k, n, perMin, full, state }], sites: [{ e, k, n, share, state }], work, sheltered, hour, ledger: [{ t, n, amt }] }
  state: 'open' | 'shelter' | 'hit' | 'closed' | 'blocked'; share 0..1; work = share of people at work 0..1; hour 0..24 (one game day lasts about 6 minutes, light does not change).
`sim.alerts = [{ id, area, x, z, eta, until }]`: one per city or region under fire now; eta = seconds to impact.
Events through sim.on: ('alert', a), ('allclear', a), ('trade', ship, amount), ('site', site, state), ('news', { kind, title, text, x, z, prio }).
kinds: alert, war, econ, sea, home, sport-like colour items; prio 3 = breaking. The sim emits facts, news.js writes the wording.

news.js: `createNews(root, game)` -> { event(name, ...args), update(dt), dispose() }.
life.js: `createLife(scene, world, sim, quality)` -> { update(dt, cam), dispose() }: commuters, buses, trucks, farm machines, small craft; instanced, never blocks units or picks clicks.
Everything must also work in missions without `econ` (older theatres): then sim.econ is null and nothing of this shows, except alerts and news.

## Larger map and real cities (user request, binding)
- Map size becomes per mission: `mission.size` (default 240), always a multiple of 120; 'isr' goes to 720 x 720, nine times the area (480 was drawn to scale and the cities overlapped). Cell size stays 2, so nav is size/2 cells a side.
  Every module reads it: sim.size and sim.nav.N, world.size, never a literal 240, 120 or 14400. `cellOf` and fog arrays depend on it. Older theatres stay at 240 and must look and play as before.
- Order: 1) every module supports `mission.size` while all missions are still 240; 2) each owner reports ready to the economy agent; 3) the economy agent switches 'isr' to 720, with all coordinates, in one step.
- Unit, building and road sizes do not grow: the added space is for bases, streets and manoeuvre.
- Cities on 'isr': about 30 buildings in a large city (Tel Aviv, Jerusalem, Haifa, Be'er Sheva), about 25 in the others, along real streets. Streets are at least 6 units wide and passable for tanks; every city has two or more ways through.
  City layout is one deterministic function, `cityPlan(mission, i)` in src/cities.js (economy agent), returning { streets: [{ pts, w }], lots: [{ k, x, z, rot }] }. The sim places the buildings from it, the world paves the same streets, traffic uses them.
  City buildings are sim entities (`def.civ`): they block movement, can be hit, and count for the city's health. The view must draw them instanced: 250 of them must not mean 250 draw calls.
- Around the headquarters and the two other bases: a free, level building area of about 70 x 70 each, airfield included.
- Camera: maximum height and pan speed grow with the map; the minimap shows all of it.
- Scale plan for 720 (starting point, a tidy grid; the real cities should look grown, not stamped): /tmp/claude-0/s/259554362446/scratchpad/sketch/big2.mjs, picture israel-big.jpg beside it.
  City centres [x, z], size about 98 x 52: Kiryat Shmona 455,140; Haifa 352,214 (rot 15); Tel Aviv 306,316 (rot 25); Ariel 408,316; Jerusalem 430,404; Ashkelon 222,436 (rot 46); Kiryat Arba 388,484; Be'er Sheva 262,528; Eilat 316,660.
  Bases, 70 x 70: north 434,244; headquarters 352,386; south 352,582. Known flaws: headquarters touches Tel Aviv's corner, Haifa's northern corner is in the sea, Kiryat Shmona touches the border.
- Budget at 720: nav 360 x 360; start-up at most twice today's; world GPU memory at most 1.5 times today's on each tier.

## Telling buildings apart (user request, binding)
At normal play height, by day and by night, a player must know at a glance which of three groups a building belongs to:
- IDF bases: olive, sand and grey concrete, flat roofs, antennas and equipment, on a paved or gravel yard with a perimeter (fence, blast walls), a team-blue mark on the roof, cool white floodlights at night. No gardens, no tiled roofs.
- Homes and civil buildings: light plaster and stone, tiled roofs or solar heaters, gardens, trees, private cars, warm windows at night. No team colour, no military props.
- Enemy buildings: their own darker look, with the enemy's team colour.
The interface repeats it: different minimap marks (shape as well as colour), and a hover label with the name and kind. Civil buildings never look like something the player can command.
Models that their authors declare as AI-made are not used (user decision): replace the ones already in, and list them in public/CREDITS.txt no longer.

## Front and home front, sides' colours, skyline and sea (user request of 29 December, binding; overrides earlier text where they differ)
Reference for the look: /tmp/claude-0/s/259554362446/scratchpad/ref/coast-city.jpg (a video still the user sent: an aerial view of a coastal metropolis; a reference for mood only, nothing in it is copied and none of its buildings is recreated).

1. Front and home front are apart. No ground war and no tanks inside residential areas.
   - Every city has a home-front zone: its streets and buildings plus a green belt of at least 12 units. `sim.zones = [{ n, poly:[[x,z],...] }]`, from one function in src/cities.js.
   - Ground units of BOTH sides cannot enter a zone, and nothing military can be built in it. Orders into a zone go to its edge. Roads around the cities carry the army (wide enough for a column); no unit may ever be shut in.
   - Enemy ground forces attack bases, outposts and fronts, never a city. Cities are threatened only from the air (rockets, missiles, drones), which air defence stops. Civil traffic stays in the zones and on the roads between them.
   - Bases stand clearly away from cities, towards the fronts, with open land between (aim for 25 units or more). Enemy sites and armed cells stand in open land, not beside homes.
   - Placement of a building in a zone shows the zone's edge and a short Hebrew reason ("אזור מגורים: אין בנייה צבאית").
2. Sides' colours, clear at a glance on soldiers, vehicles, aircraft, ships and buildings, by day and night:
   | side | key | colour |
   |---|---|---|
   | Israel | il | strong blue #1e6bff |
   | USA | us | white with navy #dfe8ff / #1b2f6b |
   | Gaza | gaza | green #18a83f |
   | Lebanon | leb | yellow #f5c400 |
   | Syria | syr | red #d9232e |
   | cells in the hills | cells | orange #ff7a1a |
   | Iraq | irq | magenta #c03bb0 |
   | Yemen | yem | lime #a6dc00 (its own since 31 December: orange belongs to the cells) |
   | Iran | irn | purple #7b3fe0 |
   Plain colours only: no emblem of any organisation. The palette belongs to the entity (`e.pal`, set by the sim from its front), not to the mission, so on 'isr' each front has its own colour.
   Carried by real paint, not by a glow over everything: about a quarter to a third of what is seen from above (turret top, hull panels, helmet and vest, wing and tail bands, roof fields, flags, gate, wall stripes) in the full colour; the rest keeps its real material. Civil things never carry a side's colour.
   Interface: minimap marks, health bars, selection ring and names use the same table (one export, SIDES in src/data.js).
3. Skyline: Tel Aviv gets a real high-rise district near the shore: 9 to 12 towers of at least 5 different generic designs (round pale tower, dark glass slabs, a tapering one, curved balconies), among dense blocks; Haifa and Jerusalem fewer. Generic buildings only, no recreated landmark. Wide sandy beach with breakwaters, promenade, umbrellas and bathers.
4. Light and view: sunlit, clean and bright, clear edges, readable from play height; no murk. Zooming in lowers the camera towards the horizon so that skyline, sea and haze show; zooming out returns to the view from above.
5. Sea: turquoise over shallow sand, deep blue offshore, readable swell, breaking waves and foam lines at the beach, wet sand, sun glitter and sky reflection, wakes behind ships. Unexplored sea is a light haze, not a black stain.

Owners: zones, layout, rules, SIDES, e.pal = economy agent. Terrain, streets, beach, breakwaters, green belts, base yards = map agent. Sea, light, haze, camera, fog of war look = light agent (including the camera in src/main.js for this task). Towers and building paint = buildings agent. Paint on vehicles, soldiers, aircraft, ships, rings and bars in src/view.js = vehicles agent. Minimap and texts = Claude in the main session.

## The user's computer (target machine, binding)
Windows 64-bit, Intel Core i5-13400T, 16 GB RAM, integrated Intel UHD Graphics 730 (no graphics card; it shares system memory).
- The game must run well HERE first: aim for 30 frames a second or more on 'isr' in a large battle at a 1920x1080 window, with the render scale the governor picks. Everything heavier is optional.
- So the low tier is the real product: sea, light, side colours, towers and people must look good on low, not only on high. High and ultra are for other machines.
- Budgets on low for a normal play view, shadows included: at most about 250 draw calls and 500,000 triangles, few full-screen passes, short fragment shaders, small shadow map updated only when needed, no reads back from the GPU. World textures at most about 350 MB.
- On first start the quality is chosen from the graphics chip: integrated Intel chips start on low.

## What the user's sample video teaches (29 December; a recording of a classic RTS that the user sent as an example of clarity; principles only, no asset, map, icon, sound or layout is taken)
Frames: /tmp/claude-0/s/259554362446/scratchpad/ref/v/c.png
- Calm ground: large quiet areas of grass or soil with soft patches. Buildings, units and roads are the only busy things. Outside cities ours is too noisy: fewer stones, tufts and blotches on bases, army roads and battlefields, lower contrast in the ground texture.
- Every army building stands alone on its own light slab, with a clear silhouette and space around it, bright side-coloured edges on roof and walls, a flag, and one living detail (chimney smoke, turning radar).
- Units are read by silhouette and colour first; detail comes second. Shadows are soft and never hide a unit.
- Construction is visible: scaffolding first, then the building, with the percentage written on it.
- Destination marks, rally lines and fire trails are thin, bright and short-lived.

## Command panel (user request of 29 December, binding: arrangement, quality and ornament like the sample video, in our own design)
- Arrangement, bottom of the screen, full width: minimap at the left; build and command buttons in the middle; portrait and state of the selection at the right; the budget in a plate at the middle of the panel's upper edge; power as a gauge along that edge; rank and powers in raised tabs at the upper right corner of the panel. Hebrew text runs right to left inside each part. The mirrored arrangement stays as an option in the settings.
- Quality: one solid, crafted metal console instead of flat dark boxes: bevels, rivets, engraved lines, worn edges, inset dark glass behind the map and the portrait, lamps that light up (attack, low power, new power). Buttons are pictures of the thing in its setting, with frame, hover, pressed, locked, queued and cooling-down states. No flat rectangles floating over the picture: goals, menu and speed buttons belong to the same family.
- Ornament: our own: gunmetal and olive steel with brass, a crest of seven arrows for the seven fronts, a fine engraved pattern. Nothing from the sample is redrawn: not its frame shape, crest, icons, fonts or colours.
- The same family for main menu, theatre choice, settings, powers window, news, alert and end screen.
- Readable at 1366x768 to 2560x1440, smallest text 13 px, and cheap: images and CSS only, no blur filters, no constant repaint.
Owner: interface agent (src/ui.js, src/style.css, src/news.css, the interface parts of src/main.js, assets/ui).

## Round "sample video" (user's decisions of 29 December, evening; binding; they override older sections where they differ)
Way of working: one collected list, then ONE SAMPLE (one building, three vehicles, one squad of soldiers) as a picture, the user's approval, and only then the change everywhere, one build, one test version.
The user reports that 0.9.5 runs smoothly on their computer (i5-13400T, 16 GB, Intel UHD 730) and wants much higher quality. FPS number and quality level in use are not known yet, so: raise quality where it is seen most (units, army buildings, ground under them), keep the low tier under 700k triangles and 300 draw calls, texture memory in battle under 600 MB, and keep the automatic resolution as the safety net.
27 sight: our units and army buildings see about twice as far as in 0.9.5; whoever shoots at us becomes visible at once, and a unit that is hit returns fire.
Yes: 1 army buildings 1.5 to 2 times larger (headquarters about 5 tanks long, about a third of the picture's width), base areas grow with them. 2 soldiers 1.5 times larger and further apart. 3 vehicles 1.2 times. 4 opening camera lower and closer, walls and gates visible. 5 opening view turned 45 degrees, two walls of each building visible. 6 side colour as thin bands, edges and flags, never as a patch over a whole roof or deck; the body keeps its natural colour. 7 every vehicle type its own silhouette, the telling part exaggerated (Merkava gun and turret, Namer troop box, Roem long barrel). 8 a shade per family: armour dark olive, artillery sand, engineers yellow. 9 soldiers: oversized weapon and own pose per type. 10 every building one large familiar body with one landmark, few yard items. 11 dark calm ground under bases (greener; darker sand in Gaza and the Negev). 12 enemy buildings in another architecture (improvised, block walls, sheet metal, no religious buildings). 13 building site: fence, crane, frame, welding sparks, dozer working beside it. 14 one constant movement per building (smoke, turning radar, gate). 15 marks above buildings: wrench while repaired, lightning and darkening without power. 17 larger, clear hits. 18 a clear trail for every missile. 19 lasting burn marks. 21 one large picture per button. 22 the whole button grey until it can be built. 24 infantry captures enemy sites and facilities (never homes).
Build buttons are CLEAN: no price, no numbers, no key letters on them; name, price and key stand in the tooltip only.
No: 16 radar off without power, 20 constant pressure between waves, 23 build buttons only with a dozer selected, 25 railway, 26 supply helicopters.

## Round 0.10.0 (user's decisions of 30 December; binding; they override older sections where they differ)
- Ground: no pale ground on any map; soldiers and vehicles must stand out. About half the trees; roads are asphalt and readable.
- Army and civil life never mix: bases and towns are separate, fenced or edged, and recognisable at a glance, also on the minimap.
- A border fence with gates; ground forces of every side pass only through gates. Each side's land has a very light tint (ours blue).
- Towns are full (at least three quarters of the plots built), with clearly visible cars and people, a beach, and people who enter a protected space on alert. Civilians are never targets and are never run over.
- Any vehicle that drives over an enemy soldier kills him.
- Small maps are 360 a side. Read positions only from the mission and `borders()`; nothing may assume 240.
- Income is 20 % lower. An attack visibly lowers income: `sim.loss`, event `econhit`, red sum at the place, red strip under the money.
- Sea battles: gas platforms and merchant ships are attacked and must be escorted.
- A civil airport by Tel Aviv: slow, calm take-offs and landings in routine only.
- Soldiers walk from recorded motion (`src/men.js`), feet do not slide; no hand-made walking poses.
- Headlamps on all vehicles at night.
- Speakers: some in Arabic with a translation. Leaders inside a battle are invented people. The news channel is the invented "מגדלור".
- Real people appear only in the title menu's archive: authentic, unaltered clips with date and source, each speaker alone. Never a made-up voice or face of a real person, never a real clip inside a battle, never a real channel's logo or presenters.
- Difficulty: normal is where a person starts. The plain bot of `test/sim.mjs` should win about 55 to 75 % of it, a planning bot 90 % or more.

## Round 0.10.1 (30 December)
- **Never more than 16 textures in a fragment shader** (Windows, Direct3D 11). The software renderer here allows 32 and hides the mistake: up to 0.10.0 the ground had 19 to 20, did not link on the player's computer and was missing altogether, so he saw white. `node test/units.cjs <dist> <quality> <maps>` must pass before every release. New data maps of the ground go into the layers of `wZoneA` or `wRoadA`.
- If a driver refuses the ground all the same, `plainGround` is drawn: dark land with its roads.
- Enemy buildings keep the strength of 0.9.7 (about 20 % below 0.9.6, as the user asked). Balance a map with other means than `bhp`.
- Minimap: who is under attack blinks white, a red ring grows slowly round the place, with the alert sound.
- A power that becomes available is offered in a banner for eight seconds; a click uses it.
- One bulldozer to a site, the nearest free one; the idle ones stay where they are unless a site has nobody. He works 1.7 times as fast as `t` says (`CREW`).
- Work goes by samples: one small piece, the user corrects, only what he approved is rolled out.

## Round 0.10.2 (30 December)
- Vehicles have a place of their own, also while driving: rather a jam than two in one place. Own vehicles: `traffic()`, `giveWay()`, `separate()` in `src/sim.js`; civil cars: `src/life.js`, only forwards, a car enters a crossing only when there is room behind it. `node test/traffic.mjs`.
- Enemies who are hit from afar come at once for whoever shot, with those near them (`rouse`), also through a gate; they also notice from further away. What they merely see beyond the fence they leave alone: nobody runs over a border because he was just made.
- Dead soldiers stay (`src/fallen.js`): fall at once, lie, take on the colour of the dust and sink slowly into the ground, about 24 seconds. No blood, no wounds, and no skeletons: the user found them too frightening.
- From far, units keep their detail: finer picture and more light and dark from 45 units of distance (`models-ext-draw.js`), men up to 30 % and vehicles up to 8 % larger (`grow`), finer models (`lodOf`).

## Round 0.10.4: effects (31 December, approved by the user from a picture)
Reference: pictures and timings of the user's other session; only principles and times, nothing copied. Everything is picture only, the rules are unchanged.
- Tanks die in two ways (at once, or two seconds of burning first); the turret is thrown up, falls beside the hull and stays. Light vehicles jump and roll. Two small explosions follow. The wreck sinks after 12 s.
- Helicopters spin faster and faster while sinking, lose the rotor after 1.5 s, crash, and blow up 1.5 s later.
- Soldiers beside a burst are thrown; bodies lie 7 s and sink for 6 s.
- Buildings have three states (60%, 30%); each step is a burst, then 2 smoke spots and 1 fire, then 5 and 3.
- Guided missiles: a warm light line that goes out from its old end, a bright point at the head. Tank guns and explosions light the ground longer.

## Round 0.10.5: seen from above (31 December, approved by the user from pictures; binding, overrides older sections)
- Everything is judged from the height of play (`d` 46 to 90), never from a close-up: sizes, contrast, tracers, marks.
- Vehicles are bright and clean with light tops, dark sides and dark recesses, the side's colour full; only below 60% health they get stained, below 30% black (`PUNCH` in `src/models-ext-draw.js`, `scorched` in `src/view.js`).
- Ground is full in colour on every map, never pale (`NAT` in `src/world-ground.js`).
- Default camera 46, start 66. Army buildings up to 1.3 times larger, each with a sign and flag for its function (`src/models-bext-sign.js`); on a site the finished building stands transparent from the first moment, with its picture, name and percentage above.
- Every round fired has a tracer that is wide enough to be seen from above; a squad fires from several men.
- The game pauses by itself when its window loses focus.
- Archive: 21 authentic clips, one speaker in the picture, unaltered, with date and place, only in the menu. Clips the player adds from the own computer (`src/myclips.js`) stay there, are marked as archive and appear in battle only in quiet moments. No footage of a broadcaster is shipped.
- Enemies locked nose to nose in a gate squeeze past each other, and a unit on its way through a gate does not give its order up (`separate`, `follow` in `src/sim.js`).
- Approved for later rounds: 17 new units in steps, suicide attackers of armed organisations against the army only, every front fights in its own way, few and detectable road charges, Syria keeps tanks, choice of US help, barrages on small maps stay at 5 minutes.

### 0.10.5, effects that answer "who, where, what"
- A building gives way on one side, leans, then drops faster and faster behind a wall of dust along its foot (`stepWrecks` in `view.js`); larger ones take longer. Rubble stays.
- Missiles of one salvo leave alternately to the left and the right (`e.fan` in `shoot`) and close on the target. Soldiers' missiles fan less.
- A tank shell leaves a thin line for under a second (trail kind `shell`); rifles never do. Gun smoke is dark behind the flash.
- An air strike or a drop marks its place on the ground from the order until it arrives (`sim.aims`, drawn in `main.js`): orange and ever faster for strikes, calm blue for transport.
- Aircraft of both sides throw out flares when an anti-air missile comes near (`flares` in `view.js`). Picture only, no effect on the hit.
- Marks of battle last: more burn marks and tracks on low and medium.

## 0.10.5, every front fights in its own way; a battle can be left and taken up again
- `src/tactics.js`: one profile per front (`FRONTS`), told to the player in the mission text. Gaza: shafts beside army buildings, never near homes, open about 30 s, not counted in the goals. Lebanon: missile teams fall back after two shots. Syria: shells first, tanks lead, soldiers follow. Iraq: two directions at once. Yemen: drones before the ground force.
- `src/save.js`: the whole simulation as plain data, kept in IndexedDB on the player's computer. Written every 90 s and on pause, only at a quiet moment (no jobs, no planes in the air). A save of another version is not offered. New state in the simulation must be plain data; a class of its own must hang on `sim` once.
- Tests: `test/tactics.mjs`, `test/save.mjs`, `test/save.cjs <dist>`.

## Round 0.11: new units (31 December; binding)
Numbers in `src/data.js`; models in `assets/models/<key>.bin`, squads baked by `tools/vehicles/squad.mjs`; tests in `test/newunits.mjs`.
- `rpg` (enemy) and `matador` (Israel): men with launchers, strong against vehicles and buildings up close, weak against infantry.
- `engineer` (Israel): enters enemy positions twice as fast, fills tunnel shafts in 10 s, blows other enemy buildings with charges, mends damaged army buildings nearby for money. No road charges yet.
- Suicide attackers (`suicide` in a unit without `alt`; `charge`, `prey`, `gapTo`, `detonate`, `mayCharge` in `src/sim.js`): against the army only. Never a civilian, economic, trade or neutral target, and the blast does not touch them. They do not enter residential zones. A dry message and a blinking triangle on the minimap when first seen. Killed or crushed before contact: no explosion. Few at a time (`max`, `gap`, `from`). No blood, slogans, flags or symbols.
- A squad may have fewer than six men and its own poses (`rig.men`, `rig.rest`, `rig.act`, `rig.carry` in the model header).
- Vehicles baked by `tools/vehicles/newveh.mjs`: `jeep` (Israel, `spy`: uncovers hidden enemies within 14), `t62` and `shilka` (Syria, Iraq), `carbomb` (Iraq only, one at a time, from minute 8). A car bomb stopped in time burns out without a blast.
- `pkm`, `mortar`, `moto` (`raider`: one shot, away, comes back, supply trucks first), `fpvteam` (weapon type `drone`: 22 health, shot down by anyone near, jammed by `ew`; no alarm and no interceptor for it), `esniper` (`stealth`: drawn and shot at only when `sim.sees` says so: from 9 near anyone, 14 near a jeep, or after a shot). Use `sees(e)` for units, `see(x, z)` for places.
- `negev` (`w.setup`, `w.slow`), `medic` (`medic`: health a second; carriers and medics do not add up; no weapon, stays behind those who fight).
- `puma` (Israel; `tools/vehicles/puma.mjs`, the carrier with a plough; `fix`): mends vehicles within 10 by 2.5% a second while it stands. Road charges come later.

## 0.11.0, films inside the battle
`src/cine.js` plays, `src/cine-shots.js` holds the shots, `src/cine-props.js` the scenery. A film never steps or changes the real simulation, never starts in an alarm, is skipped by any key and can be switched off in the settings. Test: `test/cine.cjs`.

## Road charges
`src/charges.js`, on the ways into Gaza and Lebanon (2, 4 or 6 by level; both fronts on the large map). Only vehicles of our army set one off, 324 to a tank, never civil traffic. Never within 17 of a gate, 14 of a residential zone, 16 of a home, plant or neutral village, and never on our side of the fence. `def.finds` sees them, `def.clears: [radius, seconds]` takes them away; a known one is marked (`nav.risk`) and drivers go round it. Enemy vehicles know where they lie. Test: `test/charges.mjs`.

## Questions from the home front (src/society.js, src/card-ui.js, src/life-scenes.js)
- Only on the country map (`sim.econ`). State: one plain object, `econ.soc`; end times, never `sim.later`; its own random row, never `s.rnd()` before an answer. A battle without answers is identical to one without cards (test/society.mjs).
- An unanswered card is postponed: no effect, no reproach. At most four a battle, 360 s apart, none in the first four minutes, none under an alert, an early warning or a large attack; an open one folds and its clock stands still.
- Every answer is a position that people really hold, in its own words, with a gain and a price on the button. No party, person, organisation or newspaper by name, no holy place, no hostages. Nobody is hurt at a demonstration, and no answer breaks one up.
- The meter "חוסן העורף" moves only by answers, changes the income from people at work by 6% at most and can never lose a battle.
- `econ.rally` is a demonstration in the rules, `econ.demo` the crowd that is seen (`city`: 1 Haifa, 2 Tel Aviv, 3 Jerusalem). The call "מרי אזרחי" and its recorded clips belong to Kaplan alone.
- Pictures: `soc.scenes = [{ id, k, x, z, c, t0, until }]`, read by src/life-scenes.js. Buses stop on the road; nobody of these scenes enters a base.
