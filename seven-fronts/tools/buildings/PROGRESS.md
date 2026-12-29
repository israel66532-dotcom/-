# models v2 (second pass) — progress

Working dir: /tmp/claude-0/s/259554362446/scratchpad/models2/  (src/ = staging copy of the new modules)
- `node check.mjs` = contract checks vs v1 baseline (baseline.json); `./deploy.sh` = checks + copy src/models-*.js and models.js into the repo (entry last).
- `node shoot.cjs s/<key:pal,...>/<view>/<cols>/<cw>/<ch>/<name>` sheets, `c/<layout>/<W>/<H>/<name>/<json cam>` scenes -> out/*.png (uses the game's own surface shader from src/world-unit.js).
- Unconverted keys fall back to src/models-legacy.js (v1 code + zero `surf` attribute). `V2_KEYS` export lists converted keys.
- Files: models-core.js (builder G, primitives, AO bake), models-kit.js (palette materials, tracks, wheels, guns, fittings),
  models-veh.js (IL/US vehicles), models-inf.js (infantry).

## Status
- [x] core lib + harness + check/deploy scripts
- [x] merkava, namer, d9            (deployed)
- [x] infantry: rifle, spike, commando, militant, kornet (deployed)
- [x] hq, factory, irondome, barracks, power, supply (deployed; kit in models-bkit.js, builders in models-bld.js)
- [x] aircraft: f35, f15, apache, hermes, harop, quad, c130, b2 + enemy shahed, fpv (deployed; models-air.js)
- [x] enemy units: t72, bmp (models-eveh.js), technical, grad (models-wveh.js, wheeled kit), boat (models-sea.js) (deployed 29 Dec)
- [x] enemy buildings: ehq, ecamp, eworkshop, tunnel, etower (models-ebld.js), erocket, edrone, eballistic, esam, ebunker (models-ebld2.js) (deployed 29 Dec; 39/66 keys v2, total generation 1.33 s)
- [ ] the rest: truck, roem, lahak, ew, abrams, saar, projectiles (tomahawk, missile, rocket, interceptor, ballistic, bomb),
      airbase, dronebase, tech, sling, arrow, beam, tower, house0-3, vill0-2, pile, DECOR (pine, cypress, olive, palm, bush, rock)

## Notes
- Namer body is built in a scaled block (x0.955, z0.9) to keep the 2.7x5 footprint.
- Budgets enforced in models.js budgetOf(); AO refinement stops at budget-40.
- Generation time so far: ~30 ms per vehicle warm, ~100 ms for the very first model (JIT).
- Fixed in core: _prism (ext/prof/profz) side faces were inside-out; fixed 28 Dec (affects vehicles' lower tub only slightly).
- Aircraft bake with { ground: null, dust: null }. F-15 camouflage is per-vertex (soft edges).
- 29 Dec direction change (coordinator): REALISTIC not stylised; scanned materials are mapped by surf (triplanar) by another agent.
  => muted colours, team colour only as small panels/flags/markings (done: kit/bkit acc muted, building stripes -> cladD, doors grey),
  true proportions, correct surf everywhere. DECOR is SKIPPED (photoreal agent owns vegetation/rocks; legacy DECOR stays exported).
- Order now: enemy buildings (models-ebld.js) -> truck, roem, lahak, ew (models-wveh.js) -> abrams (veh) -> saar (sea) -> projectiles
  -> airbase, dronebase, tech, sling, arrow, beam, tower -> house0-3, vill0-2, pile -> final audit + report via SubagentHandback.
- Surf ids (agreed with the photoreal agent, 29 Dec): 0-8 as in CONTRACT; 12 stucco, 13 corrugated sheet, 14 clay tiles, 15 roof felt, 16 rusty steel,
  17 sandbags, 18 masonry, 19 camo net, 20 bare earth (EARTH constant in models-ebld.js). check.mjs enforces ids and constant surf per triangle.
  The harness uses a frozen copy of the game unit shader (unitglsl.frozen.js; LIVE_GLSL=1 to use the repo's) and previews 12-20 with the nearest old id.
- Enemy launchers: muzzle points kept exactly; launch elevation chosen so tubes/missiles clear their turntables (erocket 36 deg, esam 30 deg).
- bkit camoNet rewritten (scalloped edges, uneven poles, three-tone blotches, guy lines); ebld berm() is a trapezoid bank (surface), not a pipe.

## 29 Dec, new direction (coordinator): buildings + props from free libraries (CC BY / CC0)
- I own: src/models*.js (not models-ext*), new src/models-bext*.js, assets/buildings/, building section of public/CREDITS.txt.
  Vehicles / aircraft / soldiers / projectiles: agent a97decf78401b5d80 (external models in src/models-ext*.js + src/view.js); my procedural ones stay as fallback, untouched.
- Repo state when this started: all 39 v2 keys deployed, src/models.js importable (deploy.sh passed after the enemy buildings).
- Plan: parts library (downloaded models -> quantised geometry .bin + webp texture layers in assets/buildings/), buildings composed at runtime
  in src/models-bext*.js from parts + procedural slab/pad; procedural building = automatic fallback when parts are not loaded.
  Textured triangles: `uv` attribute + surf = 32 + layer (texture array layer); proposal sent to photoreal agent a03a6f74e5941ae47 (unitMat branch + loader group). Waiting for answer.
- Work dir for this phase: /tmp/claude-0/s/259554362446/scratchpad/bext/ (tools/, raw/<uid>/ downloads each in its own dir, parts/, out/).
- Sources: Sketchfab API (CC BY / CC0, downloadable, one request at a time), Poly Haven (CC0), ambientCG (CC0). Provenance log: bext/provenance.json.
- Status: [x] converter  [x] runtime composer  [x] barracks slice in the real game (DEPLOYED 29 Dec 04:56 UTC)  [ ] more parts  [ ] other buildings  [ ] props  [x] credits tool

## Library pipeline (how to resume) — all paths under /tmp/claude-0/s/259554362446/scratchpad/
1. Source: `cd bext && python3 -I tools/search.py <queries.txt>` (results in search/<slug>.json, sheets with tools/sheet.py),
   `python3 -I tools/detail.py <uid>` (writes prov/<uid>.json = provenance record, REQUIRED for credits), `python3 -I tools/fetch.py <uid>` (raw/<uid>/model.glb).
   Reject: game rips, re-uploads, logos/emblems, landmarks, religious buildings. Downloads are data only.
2. Spec the part in `bext/parts.mjs` (id, src, credit uid, cls big|small, res, tris, tris1, xf, drop, fitAfter, grade, mats{...fix/grade}).
   `node tools/build.mjs --only <id> --comps` lists components; `node tools/nrmcheck.mjs raw/<uid>/model.glb` checks normals.
3. `bext/tools/stage.sh [--extra id,id | --all]` builds ONLY parts whose quoted id appears in models2/src/models-bext-*.js (plus extras) and stages
   parts.bin + layer webps + generated models-bext-data.js into models2/.
4. Compose in `models2/src/models-bext-<group>.js`: `BX.<key> = pal => ({ nodes:[['hull',[0,0,0],g]], muzzle, height, bake })` with `g.part(id, pos, rot, scale, {tint, ao, cast, lod, flat})`
   on top of procedural slab/details from models-bkit.js. Props for the world: `PROPS.<name> = (g, o) => {...}` (exported through models.js buildProp/PROP_KEYS).
5. Look: `node bx.mjs <key>` (stats), `node shoot.cjs "s/<key>:il,part.<id>/close/2/900/700/<name>"` (harness, emulates the W_BLD shader branch),
   then the REAL game: `gs/stage.sh` (private copy of the repo + staged models; `REPOONLY=1` = repo as is) and
   `cd gs && node shot.cjs <mission> <quality> <name> <key[:team],...> [dists] [yawDeg]` -> gs/out/<name>_<key>_<dist>.png.
6. Deploy: `models2/deploy.sh` (checks in 3 modes: plain / --bext / --bext --preview; bundle test; assets -> data module -> modules -> models.js last; verifies repo),
   then `node bext/tools/credits.mjs` (rewrites only the [Buildings and props] section of public/CREDITS.txt from index.json + prov/).
- Runtime facts: data module is loaded with `require` in try/catch (bundlers only); plain node = procedural fallback. Two variants: preview (vertex colours, before
  textures) and textured (surf 32+layer, uv), upgraded IN PLACE when the 'bld' asset loader finishes. LOD0 on high/ultra, LOD1 otherwise.
- Bug found and fixed 29 Dec: tools/gltf.mjs applied the adjugate instead of the cofactor matrix to normals (rotated/scaled nodes got wrong normals ->
  parts looked dark and blue in game). nrmcheck.mjs verifies; geo.mjs now warns when >2% of triangles oppose their normals.
- Shipping now (4 models, 1 big + 3 small layers, 1.2 MB): tent_a, hesco, sandbags, crates. Converted but not shipped yet: tent_b, gtower, wtower, container.
- Texture budget: big layers 1024 (use res 512 cells to share), small 512 (res 256 cells); big + small <= 64 layers; total size limit 45 MB.

## Building status (library versions)
- [x] barracks (two frame tents, gabions, sandbags, stores, flag)  — deployed 29 Dec 04:56
- [x] hq (11.3k tris; 3 site cabins (2 stacked + stair), red/white lattice mast, T-wall yard, gabions, boom gate, generator, light tower; radar node kept) — deployed 29 Dec 05:26
- [ ] power, supply, factory, airbase, dronebase, tech, tower, irondome, sling, arrow, beam
- [ ] ehq, ecamp, eworkshop, tunnel, erocket, edrone, eballistic, esam, etower, ebunker
- [ ] house0-3, vill0-2, pile
- [ ] props (PROPS / buildProp) for the world agent

## 29 Dec 05:30 — batch A parts (all converted, see bext/parts.mjs "batch A")
- Flat-colour library models need NO texture layer: mats: { name: { surf: <procedural id>, color: 0xRRGGBB } } (cabin, shed, twall, cbar, cbar_s, genset_m, flood, pylon).
- New build options: crop [x0,y0,z0,x1,y1,z1], boxAfter [x,y,z], dropIn { material: pred } (components inside one material), mats.keep (pane protected from pruning),
  simp { strict, err } (error-bounded, no pruning), xf.box. Simplifier now carries the material as an attribute (no collapses across materials).
- Ready, not yet used: genset, transformer, tank_r, pylon, forklift, pallet, tyres, barrels, shed, hall, container, cbar, cbar_s (for power / supply / factory).
- All 42 downloads of work/dl1.txt are in bext/raw/<uid>/ (provenance in prov/). Review notes: accepted/rejected list is in the conversation summary; rejected ones are simply never spec'd.
- Tools added: tools/nodes.mjs, mats.mjs, matcomps.mjs, dumpimg.mjs, texsheet.py (inspection only).

## 29 Dec 10:05 — new session (takes over)
- Found: power, supply, factory (models-bext-il.js) are ALREADY DEPLOYED (05:32; b1/b2/s4 layers = hall, container, genset, transformer, tank, forklift ...).
- Houses (models-bext-civ.js): house0 = h_pt1, house3 = h_cas, vill0 = h_ar4, vill1 = h_ar1, vill2 = h_des (library bodies, baked by tools/bake.mjs + bakes.mjs);
  house1 (modern villa) and house2 (apartment block) = own procedural models. Parts h_pt2, h_ar2 converted, unused.
- gs/go.sh <gamedir> = asset build + private game; gs/town.sh <gamedir> <mission> <name> <keys> dists yaws spacing cols = group shot (log/, out/). gRepo = repo build ("before").

## 29 Dec 10:30 - houses live (library only)
- Rule now: every element from a library, code only places it. house0=h_cy (drone scan), house1=h_med, house2=h_gr (storeys cut), house3=h_cas, vill0=h_ar4, vill1=h_ar1, vill2=h_des. Deployed 10:25, smoke gaza+isr ok. Earlier notes about own procedural houses are obsolete (hold/civ_own_houses.js).
- New parts: heater, dish_r, ac, gwall, gpost, dump. bake.mjs: `cut` (take storeys out), `shellBox` (box shell for rough walls). build.mjs: `tris2` = far level for buildCity(key, far).
- Civil life agent: bext/parts-econ.mjs, bakes-econ.mjs, models2/src/models-bext-econ.js; I stage and deploy for them.
- Next: city kinds cstone capt0 capt1 capt2 cshop cschool coffice cwork (sizes: 6x6 7x7 8x7 8x8 8x6 10x8 8x8 8x6), then group 2 (hold/models-bext-il2.js -> library first), enemy, pile, street props.
- Rejected sources: bext/work/rej.txt

## 11:55 — city kinds, army launchers, enemy set, ruins, night windows
- src/models-bext-civ.js: houses, villages, city kinds (live). src/models-bext-il2.js: irondome sling arrow tech (live 11:33), airbase tower beam dronebase (staged). src/models-bext-foe.js: all ten enemy sites (staged). src/models-bext-ruin.js: ruin_* kinds and ruinOf (staged); view.js hook = bext/work/viewpatch.py (applied to private builds by gs/stage.sh, not yet to the repo).
- Bakes: bext/bakes-mil.mjs, parts: bext/parts-mil.mjs. Red stars/flags of the donors are neutralised at bake time (`nored`).
- Night: tools/bake.mjs WINS marks window panes (material name or colour) as roughness 0, bluish: world-unit.js lights such texels. WINPIC=1 writes baked/<id>.win.png to check.
- tools/build.mjs rejects a light level that loses > 22% of a side (coffice had lost its glass at quality med).
- buildCity answers only for house*/vill*/city kinds (irondome had lost its turret, live 11:23-11:33).
- deploy.sh swaps geometry, textures and index in one step. All browser runs through scratchpad/slot.sh; harness pictures: scratchpad/look.sh <seconds> <shoot args>.
- Left: view/tune the staged sets, deploy + credits + smoke, base/home/enemy comparison incl. greyscale, night check (home, isr), pile, street props, final report.

## 12:58 — second round live
- Light level removed for all bodies with a far shell (it tore the texture seams at quality med: c_blk, c_gr, c_clin, h_cy, h_mac, h_vil). Side windows of c_bal/c_bal2 now marked as panes; heater tubes no longer count as glass.
- Ruins: models-bext-ruin.js composes broken walls (r_garage, r_city, r_box, r_mag) with scanned heaps (rub_a); ruinOf returns sx, sy, sz; hook in view.js: ruin(), stepWrecks(), add() (bext/work/viewpatch.py + viewpatch2.py).
- bg_* background houses: models-bext-town.js. Tall block capt3 and house2 have heaters, tanks, air units on the roof.
- Light proposal, NOT applied: bext/work/nightpatch.py for src/world-unit.js.

## Round two (towers, side colours, building sites): deployed
Towers ctowerr/g/t/b/k/h, painted army and enemy sites (models-bext-paint.js), far shells, building site `site`, plant smoke, bg_kiosk/bg_cafe/bg_villa.
A part ships only when its id is quoted in a models-bext source. `<id>_f` in the index is taken as the far shell in assemble().
Measure: gs/meas.cjs <dist> low (calls, triangles, texture memory).
