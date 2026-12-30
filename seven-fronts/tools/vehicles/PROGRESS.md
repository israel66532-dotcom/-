# Vehicle-asset agent — progress log (newest at the bottom)

Scratch: /tmp/claude-0/s/259554362446/scratchpad/ext   Repo: /home/user/-/seven-fronts
Owned files: src/view.js, src/models-ext*.js, assets/models/, vehicle section of public/CREDITS.txt

## Decisions so far
- Messages sent (before the first pause): models agent a4f792166f6fda618 told to skip ALL unit/projectile keys (irondome/esam launchers overlap, their procedural ones stay as fallback);
  photoreal agent a03a6f74e5941ae47 asked for `world.makeUnitMat({map, normalMap, ormMap, tint})` textured variant (no vertex colours, no surf detail, keeps dust/fog/haze/sun) and for
  `await part('models', () => loadExtModels(renderer, q, tick))` inside loadAssets. No reply yet. Until they answer: fallback = plain MeshStandardMaterial with the same maps.
- Runtime format: assets/models/<key>.bin (JSON header + quantised LOD meshes + embedded webp), esbuild '.bin': 'binary' loader, no new runtime deps.
- Drawing: InstancedMesh per (model, node, LOD, material); camera grabbed with a probe mesh onBeforeRender (main.js is not mine).
- Textures decoded lazily (createImageBitmap from Blob) with 1x1 placeholders, tier sizes low 256 / med 512 / high+ultra 1024.

## Log
- 04:00 UTC resumed after usage-limit pause; nothing built yet.
- 04:2x Photoreal agent AGREED (their message): `world.makeUnitMat({ map, normalMap, ormMap, tint, transparent, opacity })` -> textured variant when opts.map set (program key 'unittex').
  ALWAYS pass all three maps (1x1 placeholders: albedo white, normal 128,128,255, orm 255,255,0), swap mat.map/normalMap/aoMap/roughnessMap/metalnessMap later, flipY=false, channel 0.
  Until it lands makeUnitMat({map}) returns the untextured unitMat (`.map` undefined) -> use my MeshStandardMaterial fallback when `!mat.map`.
  Loading: src/assets-state.js gets `registerAssetLoader(name, fn)`; in models-ext.js at module level:
  `registerAssetLoader('models', (renderer, quality, ctx) => loadExtModels(renderer, quality, ctx.tick))` (guard: may not exist yet). Result = getAssets().models, dispose() on reload.
  Credits: public/CREDITS.txt section "Vehicles, aircraft, soldiers" is mine to edit.
- Provenance first pass from file internals (before API check):
  REJECT bmp (08, War Thunder names: bone_turret, ex_armor_*, ussr_bmp_1_track_c, *_c materials, no textures),
  REJECT abrams (06, Ninja-Ripper style material names Tex_0023_0_dds, emissive=albedo),
  REJECT b2 (14, node names SK_West_Bomber_B2_LOD0 = Unreal Marketplace "Vigilante" asset re-upload),
  REJECT c130 (13, "(REUPLOAD)" after the original was removed by Sketchfab).
  OK so far: merkava (own work, API checked), d9 (own script-built), f35 (03), f15 (04_f35.glb is really the F-15 by AConnorB), grad, quad/fpv, soldier (buh, own work; Polish insignia must go),
  t72 (own phone photogrammetry scan, lumpy), irondome + shahed (Chenzoss, 119999 tris "base.obj": probably AI-generated, check by looking), apache (WRL conversion, check author).
- Photoreal agent: textured variant LANDED in src/world-unit.js: `world.makeUnitMat({ map, normalMap, ormMap, tint, transparent, opacity, alphaTest, side })` (key 'unittex'), and
  `registerAssetLoader('models', fn)` exists in src/assets-state.js (fn(renderer, quality, ctx) -> { dispose() }, result at getAssets().models).
- API provenance check done for the first 16 (prov/first15.log). Final verdicts:
  OK: merkava (Arlassar), d9 (renat3846, script-built), f35 (andertan), f15 (AConnorB), grad (Basic Hsu), fpv/quad (loundzzz), soldier (buh), t72 scan (pervonharke), truck (Arion Digital),
      irondome + shahed (Chenzoss: AI-generated looking, no game origin) -> judge by looking.
  REJECTED: bmp (uploader "Scout" posts "[War Thunder]" extractions; WT node names), abrams (Quasar: Ninja-Ripper texture names Tex_00xx_0_dds),
      b2 (comment: "This asset is stolen. It is Vigilante.us"; UE names SK_West_Bomber_B2), c130 (REUPLOAD after Sketchfab removal), apache (manilov.ap: bulk upload of 24+ converted legacy .WRL aircraft, authorship doubtful).
  Leads from clean authors: renat3846 (S-300 launchers, repair truck 6x6, FPV, T-84), pervonharke (BMP-2 photogrammetry scan, Ural-375, Humvee), Basic Hsu (Ural 4320 trucks),
      buh (Polish Soldier Low poly + other soldiers), Arion Digital (AH-64 Helicopter).
- Tools written: tools/inspect.mjs, extract_tex.mjs, lib.mjs (soup loader, components), explore.mjs, shot.cjs (+viewer/), prov.py, search.py + search_all.sh (running in background -> search/*.png, *.json), procdims.mjs (procdims.json = target sizes).
- Merkava analysis: single mesh 224k tris, 1964 components; hull shell = comp 154, turret shell = comp 3, barrel = comp 138; turret is yawed +25.0 deg in the source;
  ring centre (0, -1.10) (gun axis x hull centreline); deck y ~2.12; antennas reach y 6.4 (shorten). scale ~0.505 -> 2.99 x 5.06 footprint.

## MILESTONE 1 reached: Merkava works in the real game (turret turns, barrel recoils, fires, wreck) -- dev/s1_gaza_high_d26|48|85.png
- Pipeline (all in ext/tools, per model script in ext/models/<key>.mjs, run `node models/merkava.mjs`):
  lib.mjs (soup/components), classify.mjs (contact growing labels hull/turret/barrel), vis.mjs (software visibility + coverage),
  lodc.mjs (cullNode + buildLods = per-piece triangle budget by screen coverage), lod.mjs (weld/optimize), tex.mjs (sharp: uvMask, inpaint, regrade),
  binw.mjs (writer), pipe.mjs (finish(): cull -> LODs -> webp -> assets/models/<key>.bin + work/<key>/lod{0,1,2}.glb + stats.json).
- Runtime (repo): src/models-ext-parse.js (reader), src/models-ext.js (extModel, loadExtModels store registered as asset loader 'models', lazy texture decode),
  src/models-ext-files.js (manifest: import of each .bin -> EXT_FILES), src/models-ext-draw.js (Batches = InstancedMesh per geometry+material),
  src/view.js REWRITTEN: all units/projectiles/wrecks instanced (procedural too), LOD by pixel radius, frustum cull, camera via probe mesh; buildings+ghost stay plain meshes.
  Per-instance colour = faction tint (home palette -> 1) and burnt wrecks. Double sided material when header.ds.
- Dev: ext/dev/build.cjs (-> ext/dev/out), ext/dev/slice.cjs <mission> <quality> <ours> <foes> <prefix> (screenshots at 3 distances + draw stats).
- Merkava: 858 KB (tris 17054/4180/1093, textures 1024: a 129K n 41K o 175K). Markings painted over (white texels inpainted), regraded to (136,133,104).
- TODO merkava polish: track band proxy for LOD1/2 (links are dropped there), header.vh (health bar height).

## MILESTONE 2: infantry (5 keys) in the real game -- dev/s3_gaza_high_d26.png (firefight), dev/s3m_gaza_high_d26.png (walking)
- tools/rig.mjs (skeleton reader, Pose with world-space turns + two bone reach, linear blend baking), tools/soldier.mjs (stand / walk cycle / firing stance),
  tools/atlas.mjs (multi material -> one picture set; fills unused texels; hooks albedo/orm; swatches), models/soldier.mjs <rifle|commando|spike|militant|kornet>.
- All five from "Polish soldier" by buh (CC BY 4.0, uid fb96a663fc4a4246a57ca85de3228c00): flag patches painted over (red+white texels inpainted at full res),
  uniforms regraded per variant; militant/kornet = no helmet, black hood, dark jacket, tan rig; spike/kornet carry a generated launcher tube (back / shouldered when firing).
- Each .bin: nodes stand, walk0..3, fire; tris per pose ~4100 / 1500 / 650; 512 textures; ~450 KB each. header.lodScale = 2 (view.js: rm.lodK) so LOD0 shows at close zoom.
- pipe.mjs split into finish() and emit(); binw dedupes identical buffers (poses share uv + index data).
- Provenance batch 2 (57 candidates) done: prov/batch2.log, compact prov/batch2.sum. Chosen + downloading to skfb/dl2/<key>/ (log skfb/dl2.log):
  apache Thomas Koenders; abrams Artem Goyko (backup Fri13Day); bmp buh BMP-1; truck Raphael Escamilla, ural Brout; c130 helijah AC-130; b2 mgg8 (CC0), b2b Carlos.Maciel;
  roem Txy2u M109A6; lahak xFORTUNAx HIMARS; hermes Tyler V Howell MQ-9; harop Late Nite Game Studios Harpy; ew xFORTUNAx P-18 radar on Ural (credits Brout);
  saar Duane's Mind frigate / saarb dannzjs Type 22; technical LM3D pickup; boat gogiart; hawk Dominik Bialy; s300 renat3846.
  Rejected in batch 2: Kapu apache ("Originally posted by kenchoo"), hruschak30 b2 (Halo rips in uploads), hilosrun b2 (re-uploads), Savy ships (an "extract" upload), Dave Love Sketch (a "ported" upload),
  usamamodel2013 bmp (unclear), djmatt567 (not a UAV), DIGITAL01/fauzan_3d apache (unclear authorship).

## Aircraft batch 1 (in game: dev/s4_gaza_high_d34.png Apache next to Merkava; dev/s4a_gaza_high_d50.png F-35 + F-15 flying)
- NEW TOOLS: tools/kit.mjs (pick/drop/dedupe/orient/place/splitBy/splitComponents), tools/planar.mjs (own generated paint projected from above + flat swatches),
  tools/manifest.mjs (regenerates src/models-ext-files.js from assets/models/*.bin), pipe.finish: per node LOD targets (node.lods), cullNode now turns
  triangles that are wound the wrong way (seen mostly from behind) and fixes their normals -> models with mixed winding shade right.
- f35  models/f35.mjs  andertan (CC BY) GEOMETRY ONLY: the source textures are third party photographs (one with a photographer watermark) -> not used; paint generated. 263 KB, 9019/2597/693.
- f15  models/f15.mjs  AConnorB (CC BY), author's own baked paint, gear removed. 293 KB, 8005/2384/648.
- apache models/apache.mjs Thomas Koenders (CC BY), nodes hull/rotor/trotor, 593 KB, 12653/3845/1011.
- dev/slice.cjs: new mode track<i> (camera follows our unit i; use dists >= 50 for aircraft at altitude ~26).
- All 20 batch-2 downloads are in skfb/dl2/<key>/<key>.glb with meta.json.

## D9 + T-72 (enemy tank)
- d9.bin 582 KB (12389/3801/994): renat3846 bulldozer, number "21" removed (3D text + albedo + roughness + normal), camouflage levelled to olive-sand. Seen in game (dev/par1_gaza_high_d22.png, dev/s5_gaza_high_d26.png).
- t72.bin 600 KB (16148/4385/1164): BBDAYLC "T-72M1" (CC BY, uid 673f659618b748c4847c659aadcd2aba, own work: WIP uploads of turret/suspension on the same account). Source has NO textures ->
  generated paint with new tools/boxpaint.mjs (charts by facing: top/side/front per node+class, dust low and on top, hollow shading; `reproject` re-maps uv after simplification -> cfg.fixLod hook in pipe.finish).
  Track links (42k tris, 940 pieces) replaced by tools/tracks.mjs `trackBands` (band per side from the convex outline + dark wall between wheel discs; coarse 9-corner version for LOD2 via node.extra = fixed meshes per LOD).
  nodes hull/turret/barrel (barrel parented to turret), home 'syr' sand (146,128,92). Scan from dl/ (pervonharke) rejected as base: lumpy photogrammetry with ground slab.
- new dev/parade.cjs <mission> <quality> <k,k@pal,..> <prefix> [dists] [outdir] [heading] [gap]: row of units on our side with their in-play palette, no fight. Best look so far: dev/par1_gaza_high_d22.png.
- manifest regenerated (11 keys, 5.36 MB), dev build 37.2 MB.

## Abrams, BMP-1, recognition panels (session 3)
- abrams.bin 772 KB (15808/4468/1152): Fri13Day "Abrams M1" (CC BY, uid 34fcc7e772724a1c810652171f1c506d). Markings removed by source-uv boxes in albedo/orm/normal (white cross, worn cross, plate "SI-A", flag, cross emblem), camo levelled to desert sand (176,153,114), wheels repainted, links -> bands. nodes hull/turret/barrel/mark, home 'us'. (other candidate dl2/abrams by Artem Goyko not used.)
- bmp.bin 617 KB (15443/3695/928): buh "BMP-1 (outdated)" (CC BY, uid 9b00c6b1da094bb3802af5ca6a3081bf), 549k source tris, 13 materials baked to one atlas, plain sand (150,133,97), links -> bands. home 'syr'.
- NEW 'mark' node = small recognition panel (one quad, white swatch in a free block of the atlas) placed automatically on a flat open spot (pipe.finish cfg.mark {node,size,zone}); src/view.js colours it with PALS[pal].accent (drawHolder + icons), src/models-ext.js flags nodes named 'mark'. On: abrams (turret rear), bmp, t72 (rear deck). TODO: merkava, d9, later vehicles.
- tools: tracks.mjs trackBands now returns { rest, band(maxPts) } + prism(); pipe node.extra (fixed meshes per LOD), cfg.fixLod, cfg.mark; dev/parade.cjs has a turret-turn argument.
- seen in game: dev/par3_gaza_high_d20.png (T-72 syr/leb, BMP with red/yellow panels, turrets turned and seated).

## Grad, Merkava rebuild, Shahed, quad (session 3, cont.)
- grad.bin 591 KB (15318/4436/986): Basic Hsu BM-21 (CC BY, uid c90559a30e6a414d993a0d3bdf6c5ff8), flat-colour source -> boxPaint by material class; number plates painted over; nodes hull / turret (cradle, pivot z -1.72) / barrel (40 tubes; LOD2 = prism box) / mark (cab roof). Wheels built as own part (`into: 'hull'`) with 9-gon prism stand-ins at LOD2 (tracks.mjs prismsBy). home 'syr'.
- merkava.bin 893 KB (16636/5422/1097): rebuilt: paint brighter (147,144,109), metal cap 70, track links -> bands (pipe.swatch gives a plain dark texel block for author-uv models), mark on turret roof.
- d9.bin: mark on the hood. 
- shahed.bin 114 KB (2596/788/400): Chenzoss (CC BY, uid af8ac3d45ade494fb280c99922513ae2), Iranian flag decals on both fins inpainted (albedo/orm/normal), white -> light sand-grey, 512 px. home 'irn'.
- quad.bin 132 KB (2400/750/333): loundzzz FPV kamikaze drone (CC BY, uid cd3a5d5aef7041d7a324fe1939cd5e54) used for the swarm drone 'quad' (key 'fpv' is not used by the game data), blue battery dulled, lodScale 2.2, 512 px.
- seen in game: dev/par4_gaza_high_d44.png (Merkava, D9, Grad syr + leb, Abrams with accent panels).

## B-2, C-130, truck (session 3, cont.)
- b2.bin 208 KB (6916/2137/879): mgg8 "Northrop B-2A Spirit — 88-0329" (CC0, uid 7d1ecaeba484497ba1064950676a2f7b); landing gear, doors and decal planes dropped; own paint (planar.mjs, dark grey 72,77,84) so no airframe number / insignia. home 'us'. models/b2.mjs
- c130.bin 262 KB (9225/3016/893): helijah "Lockheed AC-130 Hercules" (CC BY, uid 361991c9874d4680931b3e0d23500e43). GEOMETRY ONLY: source livery has US star-and-bar, "UNITED STATES MARINES", numbers and a third party's signature ("Brett Harrison 2010") -> not used; own grey paint with radome, de-icing boots, exhaust streaks. Guns (bofor), cockpit interior, landing gear, aerial wires removed. nodes hull + prop0..prop3. models/c130.mjs
- view.js: nodes whose name starts with 'prop' spin about their own Z (units and fly-bys). kit.triCtx now also gives the triangle's uv.
- truck.bin 423 KB (7211/2950/1101): Brout "Ural 4320" (CC BY, uid f953c51a5dbc4a15949f4dcc0905c4e8); author texture kept (no markings in it), green -> olive-sand per pixel (canvas keeps its colour), wheels own part merged `into` hull with prism stand-ins at LOD2, mark on canvas top. models/truck.mjs
- rejected for the truck: Raphael Escamilla "Military Truck" (dl2/truck) is a staff car / SUV with US star insignia, not a cargo truck.
- dev/fly.cjs: slow fly-bys over the base for looking at aircraft in the real game.
- manifest: 19 models, 8.44 MB.

## lahak (HIMARS), roem (M109), hermes (MQ-9), harop (Harpy) (session 3, cont.)
- boxpaint.mjs: new RE-BAKE mode (`rebake: { tex: await sourceTextures(soup) }`): the model's own pictures are sampled through the old uv into the facing charts -> one compact 1k set for models with many picture sets / auto-unwrapped islands; `maskOf(class)` for later regrading; LOD re-projection as before.
- lahak.bin 770 KB (18238/5161/1142): xFORTUNAx "M142 HIMARS with MGM-140 ATACMS" (CC BY, uid 55ed3212b3194ef798e4d109f923243a; "built from scratch in Blender"). Display missile, stands, aerials dropped; pod raised 16 deg; 9 picture sets re-baked; decamo to olive-sand; wheels `into` hull with prisms at LOD2; nodes hull/turret(+mark on cab roof). models/lahak.mjs
- roem.bin 654 KB (15669/4228/1164): Txy2u "M109A6 Paladin" (CC BY, uid 9c64279e743f4c14acf19000edba3ae2; untextured CAD-style, author's other uploads are CAD models). boxPaint, track bands, hull/turret/barrel split by components (rules in the script), mark on turret rear. models/roem.mjs (LIFT=1 gives a debug build with the parts lifted apart)
- hermes.bin 236 KB (5688/1776/536): Tyler V Howell "MQ-9 Reaper" (CC BY, uid eff549610fee4f20904f7b388a3a0830; "modeled in Maya, textured in Substance"). US roundels, tail codes "HT BN 880", unit badges, tail stripes and the type name painted out of the source pictures (boxes in the script) before re-bake; grey toned down; nodes hull + prop0. models/hermes.mjs
- harop.bin 86 KB (3113/1056/376): Late Nite Game Studios "Harpy Drone" (CC BY, uid 84d8d2dc8ca14d64ac05b19e3c88b385), untextured -> planar paint, 512 px; nodes hull + prop0. models/harop.mjs
- REJECTED: technical — LM3D "TOYOTA DO AFEGANISTÃO (LOW POLY)" (dl2/technical): material names `AnyConv_com__texture_*`, `Merc_Beka_Wew_D`, `toyota_destroy_D`, `wagon_wozek_D` = converted assets from other sources, kitbash of third-party game files -> not used.

## Session 4 (new agent)
- dev/*.cjs screenshot timeout raised to 170 s (machine is shared by many browsers). va = parade of all ground units (dev/va_gaza_high_d26.png looks right).
- ew.bin 469 KB (10428/4119/1317): xFORTUNAx P-18 on Ural (CC BY; truck by Brout CC BY). models/ew.mjs. Guy wires, jacks, ladder, outer aerials dropped, mast shortened; nodes hull/radar.
- saar.bin 257 KB (5771/3116/1177): Duane's Mind frigate (CC BY), beam x1.3, bow gun enlarged, heli repainted grey (no cockpit); nodes hull/turret/barrel/radar. models/saar.mjs. No markings in the source pictures.
- boat.bin 306 KB (9309/2987/900): gogiart Patrol Boat I (CC BY), GEOMETRY ONLY, own paint, dinghy -> generated rocket rack. models/boat.mjs
- NEW RULE from the user via coordinator: EVERY element from a library, incl. missiles, rockets, bombs, interceptors, wrecks; else reuse integrated models as variants; ours only as last resort. List searches made.
- Batch 3 candidates (prov/batch3.log): xFORTUNAx (CC BY, "built from scratch in Blender") has Sa'ar 5 corvette 9f9a41be (better than the frigate -> replaces saar), JDAM, AGM-114, Kh-55, Hydra 70, AIM-120, Scud+R-17. Daniel Zhabotinsky pickup 67beae18 + buh M2 Browning ccf212e1 for the technical.
  boat's generated rocket rack to be replaced by the Grad tube pack (Basic Hsu). namer = Merkava hull + downloaded weapon station.
- tools/userlist.py <username>: all models of an author. dev/parade.cjs: AT=ship|x,z puts the row on the water.
- saar.bin REPLACED by xFORTUNAx "INS Lahav (502) - Sa'ar 5 Corvette" (CC BY), 664 KB (17187/5870/1680), models/saar.mjs (old frigate script: work/saar_frigate_old.mjs, not used any more -> do not credit).
- models/munitions.mjs: missile (AGM-114), rocket (Hydra 70), interceptor (AIM-120 greyed), tomahawk (Kh-55), bomb (JDAM), ballistic (R-17 from the Scud launcher), all xFORTUNAx CC BY, ~60 KB each, 256 px.
- technical.bin (pickup + M2) 697 KB OK. namer: plan = Merkava hull (closed deck) with raised roof + M153 CROWS (krisdianhristov, CC BY, own work, ../skfb/dl2/crows). work/mhull.mjs shows the hull alone.
- view.js: ALL buildings instanced (bmodel, freshLods, models-ext-lod.js), region culling, soot tint (worn), nav.N; uses models.js buildCity when present. dev/city.cjs = 250-building stress test. Reported to economy + buildings agents.
- namer.bin 908 KB (Merkava hull, roof raised + M153 CROWS), boat.bin now with the Grad tube pack.
- AI rule: tools/aicheck.py reads author statements. b2 (mgg8, "Created in Blender with AI assistance") REPLACED by SIpriv "Lowpoly B2 Spirit bomber"; shahed (Chenzoss: not declared, but looks generated: exactly 119,999 triangles) REPLACED by faintastic18 "Shahed 136". Old scripts in work/old. d9 (renat3846) says "built from scratch with a Python script in Blender", no AI statement: kept, reported.
- CREDITS.txt vehicles section written with tools/credits.mjs --write (covers every .bin).
- chute.bin 102 KB (amaraklov "Army Parachute"), replaces the coded dome in view.js; soldiers spread out under their canopies while they drop.
- b2 repainted dark matt grey, larger panels, no side tint (home null).
- models-ext-lod.js: uses three's meshopt_simplifier (clustering only as a fallback) - torn roofs gone at middle distance.
- view.js: civil palette, mark(e,c,a) corner brackets. 720 map: dev/big.cjs (pictures + counts), dev/war.cjs (long play with the scripted commander).
- view.js: night wiring (lit materials home/base/foe, base lamps, headlights), dispose fixed (this.chute was gone), library houses near -> far directly. Long play on 720 (15 min, scripted commander): no errors, view 1-3 ms, 93 batches. Browser runs go through scratchpad/slot.sh.
- left: night picture, headlight strength (world-glsl.js line ~373, 0.6), smoke home/syr/isr/gaza (dev/smoke4.log), final report.
- view.js roofOf(rm): fires and smoke stand on real roof points (checked on hq, factory, city block: dev/burn_*.png). Headlights 0.6 -> 1.05 in world-glsl.js. Final smoke running: dev/smoke5.log; then only the report is left.
- all done; final report sent

## Soldiers that walk (squad.mjs, gait.mjs, bvh.mjs)
- rifle, spike, commando, militant, kornet: one skinned mesh per set of weapons (`set0`…) with five levels of detail and a skeleton of 21 bones in
  `header.rig` (rest, poses stand/kneel/guard/fire, 24 frames of walk and of run with their stride). The game mixes the poses (src/men-rig.js, src/men.js)
  and moves the vertices in the shader; there are no baked walk poses any more.
- Walk and run: 100STYLE motion capture (Mason, Starke, Komura; CC BY 4.0, https://doi.org/10.5281/zenodo.8127870), files Rushed_FW.bvh and Rushed_FR.bvh.
  gait.mjs averages the steps of a clip into one cycle, mirrors it, holds the standing foot to the ground at exactly the walking speed and puts both hands on the rifle.
- squad.mjs is a model script: it lies in the working copy's models/ folder next to hq_soldier.mjs, with the tools beside it in tools/.
- Check: `node test/men.mjs` (feet that slide, men that jump, weights).
