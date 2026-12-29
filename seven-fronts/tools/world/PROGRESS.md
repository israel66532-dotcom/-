# SESSION 8 STATE (newest; read this first) - started 2026-12-29 10:00 UTC
- Session 7's shading field (fakeC) was complete. Backups: bak/start (state I took over), bak/relief1 (terraced relief, tgen isr OK).
- Relief step 1 done: world-geo.js elev() regional profile; world-terrain.js setLevel()/pdist(): level cores (px,pz,p0,p1) are small,
  every site has its OWN height (linked by max slope), land leans to them (dh offsets) and is cut/banked round them. r0/r1 keep their old meaning.
- NEW DIRECTION (coordinator, 10:15): real data. (1) relief from SRTM/Copernicus DEM through geoX/geoZ, (2) satellite colour tint
  (Sentinel-2 cloudless 2016 or Landsat), (3) Natural Earth roads/rivers + street grids + many small instanced background houses,
  (4) props from downloaded models: buildProp/PROP_KEYS (buildings agent a591339d72cc4486a), scratchpad/audit/assets (props agent).
  Licences to public/CREDITS.txt section [Map data]; <= ~6 MB. No line round Judea and Samaria, no landmarks, no real bases.
- Buildings agent will ship buildProp names: bg_house_a 6x6 h3.3, _b 7x6, _c 6x7 h5.6, _d 7x7; bg_apt_a 8x7 h8.5, _b 10x7 h10.5, _c 7x7 h12;
  bg_shop_a 8x6, _b 10x7; bg_shed_a 8x6. front +Z, null until shipped, do not clone/merge the geometry.
- Work files: geo/ (downloads). Tools: shade.cjs (H=1 height tint) x0 z0 size px -> out/shade.png; sites.cjs; gshot2.cjs with GAME=<dir>.

# SESSION 7 STATE (newest; read this first)

Date mark: 2026-12-29 05:35 UTC.

## Done and confirmed
- Coordinator APPLIED my list to src/israel.js + src/data.js (commit 22faaef, theirs): fields = ISRAEL.airfields = [[110,150],[152,98],[72,192]],
  yosh.villages = [[153,121.25],[137,175.5]] (third village dropped, not moved), yosh.cells = [[150,145],[160,130],[141.7,159.8]],
  start power (92,132), Eilat (104.7,218). Real smoke on 'isr' = ok (theirs and mine). canPlace('airbase') ok on north+south fields at t=360.
- `node tgen.cjs` (all 8 missions, repo data, no variant): all OK. isr gen 868 ms, walk 90.9 %.
- Generator changes of session 6 that are IN the repo files now: mission.fields support (rect sites, gates, strip roads, fieldN),
  per-house pads at the sim's real positions (world-geo.js houseTargets), union-find pad levels in geo mode, `open` discs
  (enemy pads never foreign), river bows round pads.

## Step 1 DONE (09:40 UTC): airfield patch finished, world.js importable, `node tgen.cjs isr` OK
- world-terrain.js: strip = 3 lanes (centre painted dirK 1 -> white dashes, sides +-2.0 dirK 0.5), link dirK 0.5.
- world-props.js: new props `fmark` (striped edge board, blue taxi light) and `sock` (windsock); PROP_META entries added.
- world-features.js: KO discs for mission.start buildings and outpost buildings; per field: packed-earth fill (mark B), taxi
  tracks (R), rubber/oil stains (G), 12 edge boards + windsock (flag 128).
- In-game shot tool: `node gshot.cjs isr high name:x,z,d[,yaw] ...` (needs ./game from `node build-game.cjs -`), out/g-isr-*.png.
  (fog reveal needs world.update with dt>0: handled in the tool.)
- FINDING from in-game shots: the whole HQ pad (r 35) + towns render as bare trodden earth because roadTex.A (pad weight) = 1
  there -> "single houses on sand". 73 % of home land is on a flat core, 88 % within 4 u (dbg-free.cjs, out/free.png): real
  relief inside the base triangle is impossible without breaking the required pads.
- PLAN for step 2 (relief): (a) pad LOOK weight separate from the geometric pad weight (trodden only at cores), (b) natural
  hills in the free areas + no mesa artefacts + smaller boulders, (c) implied relief on flat cores via the shading normal map
  (heights stay flat), (d) report the hard limit to the coordinator.

## Step 2 DONE (relief) at 10:25 UTC - `node tgen.cjs isr` OK (gen ~1.0-1.3 s, walk 92.4 %), REAL SMOKE isr ok
   (`ok isr {"t":192,"ents":207,"earned":2400,"inter":86,"ended":null,"miss":[],"nan":0}`, private build of the repo state)
- Final tuning after in-game shots: talus slope near sites k = 0.37 + 0.15*gnoise (gentle, walkable, grassy: the Galilee block is
  now a low green rise with the patrol road on its crest); world-geo.js `amp()` warps the plane (8 u @39, 3 u @15) so massifs
  have spurs/bays; sand no longer suppressed by sites in geo mode (`sand = geo.sand * (1 - smoothstep(.05,.85,M))`): the hard
  straight sand/stone edge along the Egypt border and the airfield rectangle is gone (dunes are still levelled on pads by padW).
- build-game.cjs has `SNAP=1` (other agents' files from HEAD, mine from the working tree) for when someone's file is half-edited.
- Hard limit (tell the coordinator in the final report): 73 % of home land is a required level core (HQ r35, bases r23, towns
  r11-15, houses, fields), so real hills only exist in the Galilee strip, Golan, western Negev, far south and the frame;
  inside, relief = light (normal map) + ground cover. Real hills inside would need smaller pads (HQ ~24, towns = house pads).
- Shots: out/g-isr-all.png, g-isr-hq.png, g-isr-galil.png, g-isr-negev.png, g-isr-golan.png, g-isr-north.png.

## (history) Step 2 notes - state at 09:45 UTC, all in src/world-terrain.js, `node tgen.cjs isr` OK (gen ~1.05 s, walk 91.2 %)
- DONE a) look vs geometry: `padLook` (trodden-earth weight, only at cores: player 10..18, base 7..15, foe, pile) goes to roadTex.A
  and is exported as T.padLook; geometric T.padW unchanged. `townF` (farm keep-out, old semantics) vs `townC` (small look weight).
  In-game: country now green north -> mixed centre -> tan south instead of one bare plate.
- DONE b) shading-only relief: compose keeps `vC` (relief with no sites); after the pads `fakeC` (coarse) = tanh-compressed
  (vC - hC) + ridged/fbm swells; `bakeNormals(H, Fs, cap = 0.26)` adds its gradient soft-limited by tanh; vegC -= 0.2*fake
  (hollows greener), McLook = max(Mc, .55*smoothstep(.55,1.7,fake)) (stonier crests). Heights/nav/shadows untouched.
  Measured (dbg-fake.cjs / dbg-shade.cjs): shading slope on level cores median .078, p90 .159, max .257; (1-ny) max .041 -> 0
  cells over the scree threshold .05.
- DONE c) talus rule (geo): after pads, chamfer distance from level cores (sPad > .98); within 17 u the ground may climb only
  with slope k = (0.56 + 0.26 noise) * (1 + 2.6 smoothstep(7,17,d)); kills the cliff walls round pads. Site suppression radius cut
  to r0 + 4 (houses/gates + 3) so hills come up to the pads. Galilee block went from 9.2 to 5.5 high but is still a flat-topped
  block (see out/crop-mid.png) -> next: look in game, then shape it as a ridge or lower it.
- DONE d) boulders on the country map: blocking 0.72..1.12 (was 1.25..2.15), slope rocks 0.4..1.15 (pow 2.2), backdrop 0.35..1.05.
- Tools: dbg-crop.cjs x0 z0 size [mission] ["x,z;x,z"] -> out/crop.ppm (hillshade + site rings, 6 px/u); dbg-fake.cjs; dbg-shade.cjs.
- NEXT in step 2: rebuild (`node build-game.cjs -`), gshot all/hq/north/negev/golan, judge; fix Galilee block + pad rims in
  Lebanon/Syria if still cookie-cutter; real smoke test; then step 3 (town dressing).

## Open items (in this order)
1. RELIEF: union-find makes ONE giant pad group at h 1.86 (HQ, towns, piles, Lebanon+Gaza foes, cells, outposts, fields, houses):
   92 % of home land is below 2.2 -> country reads flat. Rework without moving any coordinate.
2. Airfield look: packed-earth fill (mark B), tyre tracks (R), stains (G), corner markers 'fmark', windsock 'sock' (flag 128), minimap hint.
3. Town dressing (coordinator request): cities read as single houses among bare sand -> denser NON-BLOCKING dressing round each city:
   small streets, low walls, gardens, parked cars.
4. Screenshots in the real game (private build in ./game via build-game.cjs; in-game shot of the approach to the HQ).
5. Re-check the other seven theatres in the browser (glErr 0, console clean, dispose, tiers), determinism (thash), timings.
6. Message the photoreal agent a03a6f74e5941ae47 (region2Tex, fields, strip roads dirK, canal tint check).
7. Final report via SubagentHandback (very last step).

## Tools added in session 6/7 (all in this folder)
- build-game.cjs '<variant json or {}>' -> ./game (whole game, variant injected in memory); smoke: cd repo && NODE_PATH=/opt/node-tools/node_modules node test/smoke.cjs <this folder>/game isr
- smoke-dbg.cjs (HOUSES=1), smoke-out.cjs (outposts + field canPlace), dbg-sites.cjs, dbg-old.cjs <srcdir> <tag> (relief shares + images),
  lay-power.cjs, lay-view2.cjs, tgen.cjs [mission] (VARIANT=file optional)
- backups of my files before the airfield work: out/*.before-fields.js

# SESSION 6 STATE (newest first; read this before anything else)

## Where things stand (airfields + layout list for the coordinator)
- Generator support for `mission.fields` is WRITTEN (my files only; all importable, `node tgen.cjs isr` runs, 850 ms):
  - world-geo.js: `houseTargets(mission)` (exported) = where the sim really puts every town/village house (ring, slide off fields,
    fit search against HQ/piles/earlier houses on ideal ground); `isHome` knows kinds house/field/gate; `away()`/`needOf()` make the
    frontier lines bow round rectangles and houses; home discs: field = 3 discs r12.5, house r7.7.
  - world-terrain.js: sites may be rectangles (`hx`,`hz`; helper `sdist`, `sext`, `sgap`, `sWt`); per field a 'field' site (r0 3, r1 9
    from the 26x18 rectangle) + a 'gate' site 4 u outside the side nearest its base (not on a known building: HQ, `start`, outposts)
    with an access road from the base (MST node `from: base`); every house target is a small 'house' pad in geo mode (r0 4.7);
    `fieldN` nav mask (rect + 3): A* cost Infinity, no free decor; farm zone and wadis fade out on fields; two 'strip' roads
    (type 2, hw 2.25, dirK 0.6 = keeps the repair-patch direction but switches the road paint off in the photoreal shader) form the
    airstrip, plus a 'link' road gate -> strip; `T.fields` [{x,z,hx,hz,h,gate}], `T.fieldN`, `T.houses` exported.
  - world-features.js: keep-out discs come from `G.houses`; `ok()` rejects the field rectangles (+1.2) unless flag 128; rect-aware
    site distance; roadside props / field tracks / fence gaps skip `rd.strip` roads.
  - STILL TO DO there: KO discs for `mission.start` buildings; packed-earth marks + corner markers + windsock on the fields; minimap
    hint; move the Negev highlands blob off the south field; enemy pads not flat (see tgen issues); check all 7 other missions.
- Layout proposal (variant A, saved in out/variant-A.json), verified `BAD: none` with emu2 on IDEAL and on GENERATED terrain:
  fields [[110,150],[152,98],[72,192]] (HQ first, north, south);
  villages: (157,94.2) -> (62,170.5) [western Negev; no clean slot is left in Samaria once the north airfield exists],
            (154.8,120) -> (153,121.25), (113.4,159.8) -> (137,175.5);
  cells: (145,102.3) -> (150,145), (152.6,109.1) -> (160,130), (141.7,159.8) unchanged;
  Eilat (103.6,220.1) -> (104.8,218); piles and the three bases unchanged;
  start power ['power',122,138] -> (138,140) (inside Jerusalem's ring; (128,124) was WRONG: it took the smoke spiral's first spot).
- REAL smoke test findings (private build with the variant injected at bundle time: `node build-game.cjs "$(cat out/variant-A.json)"`
  then `cd /home/user/-/seven-fronts && NODE_PATH=/opt/node-tools/node_modules node test/smoke.cjs <world>/game isr`):
  - airbase is placed on fields[0] at once.
  - with the start power at (128,124) the test FAILED on 'tower': first power went to spiral i4 (92,124), the barracks to i21
    (137,130) where the guards of the cell at (160,130) shot the 10%-hp site dead before a dozer came -> tower stays locked
    (req barracks). One of the two D9s also dies early: idle dozers within 24 u auto-repair the start irondome at (89,151), which
    the Gaza kornet guard keeps hitting (coordinator's balance, not terrain). Tools: smoke-dbg.cjs (per-building spiral index and
    refusal reasons), smoke-dbg2.cjs (barracks/dozer trace), smoke-dbg3.cjs (first 36 s), lay-power.cjs (start power search).
  - rerun with the start power at (138,140) was started (results below when known).

## Tools added in session 6 (scratchpad/world)
- variant-inject.cjs `applyVariant(m, ch)`; build-game.cjs '<variant json>' [outdir] (repo untouched; data.js patched in memory).
- lay-view2.cjs / lay-opt.cjs / dbg-opt2.cjs / lay-town.cjs / lay-spot.cjs / lay-power.cjs (see headers); GEN=1 uses generated land.
- out/*.before-fields.js = copies of my five generator files before the airfield work.

## Notes from the photoreal agent (a03a6f74e5941ae47), newest
- BIOME_LOOK mineral colours x0.8; exposure day 0.9; decor types 0-4 are scanned billboards when atlases are loaded (my meshes are
  the fallback); rocks keep my geometry; water tells rivers from sea itself; fog formula new (same uniforms).
- LOW PRIORITY REQUEST: the canal material in world.js uses env.water.shallow x (0.55,0.6,0.55); env.water.shallow is now darker
  [0.045,0.21,0.19] -> look at the canal in a desert mission and retint if wrong.
- Its ground shader draws roads with FIXED half-widths (asphalt 2.25, dirt 1.5) whatever my `hw` says; road paint needs
  length(roadDir) > .55 (hence dirK 0.6 on the airstrip).

# SESSION 5 STATE (older)

## Coordinator decision (airbase): reserved airfield per base
- `mission.fields = [[x, z], ...]`: HQ FIRST, then north, south. Centre of a clear 26x18 rectangle (x along 26), axis-aligned.
  sim.setup (coordinator, already in their working copy): civil houses whose target is within |dx|<17 && |dz|<13 of a field centre slide
  round their town in +-0.3 rad steps. test/smoke.cjs places the airbase at fields[0] and keeps other buildings |dx|<19 && |dz|<15 away.
- MY JOB: (a) send the coordinator: fields; old -> new coordinates for piles, villages, cells, bases (bases <= ~8), cities <= ~4
  (Eilat 3-4 north ok); tunnel/village and Eilat fixes; mind the mission's `start` list (pre-placed power/irondomes) too.
  Each field centre must pass canPlace (within 40+r of its base building, >= 18 from piles, seen, flat, footprint free) and leave
  room for the first 8 buildings. Verify with the REAL sim (private build with data patched in memory), then send the list.
  (b) terrain: fields flat, walkable, no props/trees, faint worn-asphalt / packed-earth airfield look (generator reads mission.fields).
- Airbase 24x16 and pile exclusion stay. Judea and Samaria: no internal line.

## Done in session 5 (all in MY files only: world.js, world-terrain.js, world-geo.js, world-features.js)
- world-geo.js: blobs/craters re-laid for the real 'isr' mission (moved cities/bases), `foreign()` false inside pocket discs,
  townR max 15, extra front discs only when the mission has no foes within 22 of the front point.
- world-terrain.js: geo road widths 1.85 / 1.3 / patrol 1.1; farm parcels smaller in geo; `T.regionTex` (R mediterranean, G basalt,
  B desert, A 128 neutral / >128 snow / <128 salt) + `T.region2Tex` (R red sandstone, G terraces, B sand, A 255) replace biomeTex;
  sparse non-blocking free-standing trees on settled ground (treeK thins them inside bases / foe pads); geo minimap tweaks.
- world.js: uploads them as `TU.wRegionTex` + `TU.wRegionP.x = 1` (the names the photoreal ground shader reads) and `TU.wRegion2Tex`.
- world-features.js placeGeo: towns = blocks at the mid-angles BETWEEN the sim's houses (ring 12.5; second row 18.5-22), nothing
  blocking inside the HQ keep-out; villages = villa/shed at mid-angles; pylons no longer block.
- tgen.cjs: geo block rewritten for the real mission (emulates sim.setup, the smoke-test build list, outposts).
- Scratch tools: emu.cjs (emulation of sim.setup / canPlace / fog / smoke spiral; NOTE its addB spiral drifts cumulatively, the
  current sim does not: use emu2.cjs once written), dbg-*.cjs, build-game.cjs (full game build into ./game; then
  `cd /home/user/-/seven-fronts && node test/smoke.cjs /tmp/claude-0/s/259554362446/scratchpad/world/game isr`).

## Findings sent to the coordinator
- Layout, not terrain, blocked the airbase (13 civil houses + 2 piles inside the HQ's r34; N base boxed in by Haifa, 3 piles, a
  village; S base free only to the west around (74,190) where my Negev highlands stood -> MOVE THE HIGHLANDS).
- Cell tunnel (152.6,109.1) collides with a house of village (154.8,120); Eilat's south house targets the gulf.

## Still to do (in this order)
1. emu2.cjs + layout search -> fields + point moves; generator support for mission.fields; private build with patched data; real smoke
   test; send the list to the coordinator (SendMessage to "main").
2. Relief must never block a field or the build room: Negev highlands off x 58..90, z 180..200; Galilee ridge, Carmel hill, NE Negev.
3. Message the photoreal agent (a03a6f74e5941ae47): wRegionTex layout confirmed + wRegion2Tex, narrower roads, parcels, fields look.
4. Browser screenshots of the real 'isr' mission (shot.cjs), critical review, fixes.
5. Re-verify the 7 original missions (tgen all, thash determinism), dispose, tiers; final PNGs; final report via SubagentHandback.

# World agent progress (newest first)

## SESSION 4 STATE (scope narrowed; Land of Israel map in progress)
Ownership now: world agent = src/world.js, world-terrain.js, world-props.js, world-noise.js (+ generator helpers I created:
world-features.js = prop/feature placement, world-geo.js = country-map geography). Photoreal agent (a03a6f74e5941ae47) owns
world-ground/glsl/detail/unit/decor/post/env/sky + assets*. I have NO open edits in their files. Last things I changed there before
the hand-over: world-env.js got BIOME_LOOK.isr + envFor() maps mission.geo -> biome 'isr'; world-decor.js draws T.props (InstancedMesh
per prop/variant, PSTRIDE 13); world-unit.js has the prop hooks (surf 10 flame, 11 rotor, HUG, night-only glow < 0, lamp pools);
world-glsl.js declares wLamps; world-ground.js adds lamp pools in TERRAIN_AFTER.

### Data the ground shader can use for the country map (all produced by world-terrain.js, uploaded by world.js)
- (RENAMED in session 5: T.regionTex / T.region2Tex, uniforms wRegionTex / wRegionP / wRegion2Tex; the text below is the old layout)
- T.biomeTex  Uint8 RGBA 225x225 on the coarse grid (same mapping as the zone textures: uv = W_UVC(xz), world -104..344):
    R aridity   0 = Mediterranean green .. 255 = hyper-arid (Negev / Arava / Judean desert)
    G basalt    Golan / eastern Galilee volcanic plateau (dark soil and rock)
    B red       Nubian sandstone + granite of the far south (Eilat mountains, Timna-like cliffs)
    A           128 neutral; > 128 snow (Hermon summit, (A-128)/127); < 128 salt crust (Dead Sea shore, (128-A)/128)
  uniforms: U.wBiomeTex (sampler2D, linear, clamp), U.wBiomeP.x = 1 when the map has one (0 otherwise; a 1x1 neutral texture is bound)
- zone textures as before (zone: farm / forest / sand / town weights; zone2; roadTex R = road distance, G = type: asphalt/dirt/patrol)
- mark texture (641x641 RGBA8 over the playable map + margin): R tyre tracks, G stains / basalt scatter, B worn paths,
  A pale debris; on the country map A is ALSO the salt flats around the Dead Sea
- beach: zone "sand" weight + T.geo.beachW(body, z) (Mediterranean 5 -> 12 units north -> south, Red Sea 5, Kinneret 2.2, Dead Sea 0 = salt)
- water: ONE plane at y = 0 for the Mediterranean, the Red Sea gulf, the Kinneret, the Dead Sea and the Jordan channel.
  WU.wLakeP = (Dead Sea centre x, z, radius 24, 1) so the water shader can tint the Dead Sea (milky turquoise, no waves, salt rim)
- T.geo (world-geo.js) helpers, all in map units: coastRaw(x,z) signed shore distance (+ land) and geo.body (0 Med, 1 Red Sea,
  2 Kinneret, 3 Dead Sea), riverD(x,z), country(x,z) 0 home / 1 lebanon / 2 syria / 3 jordan / 4 egypt / 5 gaza pocket,
  foreign(x,z), biome4(x,z) -> [aridity, basalt, red, snow(+) / salt(-)], flavour(x,z) 'green'|'basalt'|'coast'|'steppe'|'desert',
  fences {lebanon, syria, gaza} and quiet {egypt, arava} polylines (flat [x,z,...], 4 u steps), borderD(x,z)
- T.foreignN Uint8 120x120: 1 = Jordan / Egypt (scenery only, never walkable); T.riverD Float32 distance field to the Jordan
- biome id for the look tables: 'isr' (mission.geo set). envFor(mission) already maps it.

### Country map status
- generator runs (node tgen.cjs isr / isr2: synthetic missions, data.js has no geo mission yet); ~1.0 s in node
- open: lake vs pad, relief inside the country, front pads for 4 buildings, Eilat, HQ pad flatness at the coast, browser shots

## (older notes)

Files owned: src/world.js, src/world-*.js  (nothing else touched; no commit, no npm install)

## State  (update after every increment)
- [x] src/world-noise.js    seeded noise + heap
- [x] src/world-env.js      light rigs / palettes per time, weather, biome
- [x] src/world-terrain.js  CPU generator: relief, erosion, pads, roads, wadis, nav (land/sea), decor placement,
                            baked sun shadow volume, normal/AO map, zone maps, minimap pixels.  ~0.8-1.2 s in node here.
- [x] src/world-glsl.js     shared GLSL (terrain shadow, cloud shadow, FoW, haze), material patcher, noise texture, fullscreen helper
- [x] src/world-ground.js   terrain chunks + ground shader (parcels, roads, rock, beach), sea shader
- [x] src/world-unit.js     unitMat: glow + surf-driven roughness/metalness/object-space detail, decor/rock variants, wind depth material
- [x] src/world-decor.js    instanced trees/bushes/rocks from models.js DECOR (+fallback), regions, clearDecor swap-remove
- [x] src/world-sky.js      sky dome + PMREM env map
- [x] src/world-post.js     HDR MSAA target, GTAO-style AO, dual-filter bloom, ACES + grade + vignette, FXAA (low)
- [x] src/world.js          createWorld: FULL CONTRACT API in place, first frame renders (gaza/high) with no shader errors  <-- MILESTONE 1
- [x] INCREMENT 2 done: generator heavy passes split into small top-level functions (Chromium first run 3.4 s -> 0.8 s, output
      hash-identical, node == chromium); src/world-detail.js = GPU-generated 8-layer tiling detail arrays (albedo+height, slope+AO);
      ground shader = 8 height-blended splat layers + furrow normals + wet spec/puddles; sea v2 (glitter, whitecaps);
      foliage normals softened on CPU (world-decor softenFoliage); AO banding fixed; light rigs brightened (dusk/night/rain).
      createWorld(renderer, mission, quality, debugOpts) 4th arg overrides tier fields (harness uses {detailTex:256}).
- [x] INCREMENT 3 done + rendering (t4-*.png, glErr 0): src/world-props.js (kit + 42 prop models), src/world-features.js (featureSites ->
      extra pads+roads; planFeatures height edits: craters, irq canal, yem port quay/piers/mole, irn portal berms; placeFeatures: props,
      blockers code 4 in blockedByDecor, resv cells, markTex R/G/B/A, lampTex 321^2; finishFeatures drops props on re-opened cells).
      world-decor renders T.props (InstancedMesh per variant x 120 u region, span/hug/wind metas), world-unit: W_PROP rotor/flame,
      negative glow = night-only light (wUnitP.w), HUG hook; world-glsl wLamps(); world.js: lampTex, canal ribbon, clearDecor radius.
      tgen: all 7 OK. thash reference NOT yet re-saved (run `node thash.cjs save` once the generator is stable).
- [ ] NEXT (coordinator top priority): mission with `geo: ISRAEL` (src/israel.js), id 'isr' -> whole country on one map (see message
      in the transcript: coast from ISRAEL.coast, Kinneret, Jordan, Dead Sea, regions N->S, borders with fences, pads for bases/cities/
      fronts, minimap must read as the map of Israel; check connectivity in tgen). Also: roads too dark in gaza, bushes read as green
      boulders (check scale/colour), town pad disc too dark/uniform.
- [old] INCREMENT 3 plan: world-props.js (geometry kit + ~25 prop models, instanced via world-decor) + world-features.js (theatre
      layouts, terrain targets, mark/lamp textures, nav blocking with counts, reserved cells) -- see plan below
- [ ] verify all 7 missions x tiers, nav checks in browser, determinism (node thash.cjs cmp [chromium]), dispose
- [ ] refinement (each step must leave world.js importable):
      detail texture arrays for the ground, tuned light/grade per mission, water polish, weather particles (rain streaks, sand veils),
      grass tufts, theatre props (see "Client quality bar"), night glows, tier tuning

## Client quality bar (coordinator message, must be covered in the final report)
Battlefields must feel lived-in, commercial-RTS level; ORIGINAL designs only (no recreation of any existing game's maps/props/look).
- each theatre recognisable: gaza border fence + greenhouses/fields; leb terraces, stone walls, olive groves; syr basalt + tracks;
  irq palms, canals, oil infrastructure; yem rocky coast + port; home Israeli town + fields; irn mountains + hardened site
- instanced props: road markings/shoulders, kerbs, power lines, street lamps, parked cars, water tanks, low walls, fences, crates,
  billboards (no real brands), rubble
- ground that tells a story: tyre tracks, worn paths to pads, field patterns, erosion, stains, colour variation at 3 scales
- subtle life: swaying vegetation, moving water, drifting dust, cloud shadows, distant smoke, lit windows at night
- readability first; props must not block nav unless marked in land/sea; clearDecor must remove props under buildings
- instanced, within budget, scaled by tier

## Facts learned from the other modules (do not break)
- main.js: renderer antialias:false, pixelRatio = min(dpr, {low:.75,med:1,high:1.25,ultra:2}); camera fov 38, near 1, far 700,
  pos = focus + (sin(yaw)cos(p)d, sin(p)d, cos(yaw)cos(p)d), p = .78 + min(1,(d-24)/70)*.24, d 24..94.
  world.update(paused?0:dt, cam, focusVec3, t); world.render(cam); world.setFog(sim.vis) at start + on 'fog' events; world.resize(W,H).
- sim.js: Nav keeps a COPY of world.land/sea for pathing but nav.base.land IS world.land (same array). Houses ring r=11..14 (towns),
  9..12 (vill). canPlace: all footprint cells walkable + corner height spread <= 2.6. clearDecor(x,z,def.r+2.5) on every building.
- view.js: world.unitMat, makeUnitMat({tint}), makeUnitMat({transparent,opacity,tint}); Mesh per model node, castShadow+receiveShadow.
- fx.js reads world.sun (DirectionalLight; dir = position - target), HemisphereLights in scene, scene.fog (FogExp2), world.waterY, heightAt.
- three r188: PCFSoftShadowMap gone; shadow maps are depth textures with hardware compare; ENVMAP_TYPE_PMREM; render targets are
  linear + untonemapped (so FoW/haze run in HDR linear, tone mapping happens in world-post).

## Harness (scratchpad/world)
- node tgen.cjs [id] [det]      CPU generator checks (reachability, flat pads, sea points) + debug PPM/PNG in out/
- node shot.cjs '<json shots>'  esbuild + playwright (SwiftShader): PNG per shot in out/. shot = {id,q,d,yaw,x,z,fog,name,w,h}

## Increment 3 plan (props / theatre identity)
- props: instance record stride 12 [x,y,z,yaw,sx,sy,sz,pitch,r,g,b,flags(rank*? no: rank in [0,1), +2 if blocking)]; materials 'prop' / 'prophug'
  (vertex y follows the height texture); negative `glow` = lights that are on only at dusk/night (wUnitP.w)
- generator hooks: planFeatures (terrain targets dH / tW,tH before detailPass), placeFeatures (after zones, before decor; `reserved` cells;
  blockedByDecor code 4 is never auto-unblocked), markTex (R tyre-track distance field, G stains, B worn paths, A debris), lampTex (rgb light pools)
- theatres: gaza border fence+patrol road+greenhouses+rubble | leb field walls, masts | syr turbines, anti-tank ditch, wrecks |
  irq canal+palms+oil field+flare | yem port, piers, cranes, lighthouse | home lamps, pitch, water tower, umbrellas | irn portals, pylons, floodlights
- node thash.cjs save  must be re-run after intended generator changes (reference hash); node tgen.cjs = nav/pad/sea checks

# SESSION 9 STATE (newest)
- Real data in: src/world-mapdata.js (ELEV 689x689, TINT 345x345, over -52..292 in 240-map units), assets/map/sat.webp; bake: world/geo/bake.py. Credits in public/CREDITS.txt [Map data].
- Map size: setMapSize(mission.size) in world-terrain.js; > 300: HS 1, CS 4, minimap 1 px per 2 u. Older theatres stay at .5 / 2. K = size/240 in world-geo.js.
- 720 layout loads with globalThis.__isrBig = 1 (BIG=1 for tgen/shade; gshotB.cjs in game; big.cjs = checks of lots, streets, areas, ports, lanes).
- cityPlan streets are paved first, roads run into them; lots = 'house' sites with rot; city ground = fitted plane; mission.areas = level gravel yards with fence, gates, floodlights.
- Roads now go round piles and houses in all theatres (fix for the pile/hut on the road in leb).

## SESSION 10 STATE
- 720 is the default (no __isrBig). src/world-streets.js (new): trimStreets, fillBlocks (parks/car parks/gardens), paintStreets -> one canvas map of all cities, read in tintGround (world.js). Street texels are taken out of roadTex (type 0).
- Bases are road ends (inArea/endN in the generator), nothing civil within 6 u of a base (CIVIL set in emit).
- Browser runs only through ../slot.sh (shootq.sh does it). FAR=2500 in gshotB lifts the camera far plane for the overview.
- Open: smoke all, GPU memory/low cost, overview picture, airfields/borders at 720, final report.
- DONE in session 10: border fences on a graded strip (gradeFence), snow on Hermon from the region map (world-ground.js), salt lake radius by map size, all eight smoke ok on gameD, econ test ok before the snow change. Final report sent. Open: see the report's defects.
