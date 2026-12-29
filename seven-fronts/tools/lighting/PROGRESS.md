# Photoreal agent: progress note (updated 2026-12-29 ~07:45 UTC)

Brief: leap to a much more real look. Steps 1 pipeline, 2 ground + roads, 3 vegetation, 4 units/buildings surfaces, 5 light, 6 water, + natural fog of war.
Owned files: src/world-ground.js, world-glsl.js, world-detail.js, world-unit.js, world-decor.js, world-post.js, world-env.js, world-sky.js,
src/assets*.js, assets/ (not assets/models, assets/buildings), build.mjs loaders, the loadAssets call in src/main.js, public/CREDITS.txt (my section).
No git commits. Only CC0. Downloads are data (python3 -I, own directories). Final report only through SubagentHandback.

## State
- [x] Step 1 pipeline. assets/g/*.webp (17 ground layers x 3 RGB webp, 11.3 MB) + assets/ground.json.
      tools: photo/tools/ground.py (crunch), manifest.py (-> src/assets-manifest.js + src/assets-meta.js), fetch.py, sheet.py, common.py.
      src/assets.js loadAssets(renderer, quality, onProgress): decodes via createImageBitmap, packs 2 RGBA arrays (A = albedo sRGB + height,
      N = rough, nx, ao, ny), tier sizes low 256 / med 512 / high+ultra 1024. src/assets-state.js: getAssets/setAssets + registerAssetLoader(name, fn)
      (other agents hook loaders: 'models' vehicle agent, 'bld' buildings agent; ctx = { tier, aniso, tick, loadLayers(files, meta, size) }).
      build.mjs loaders: '.webp': 'dataurl', '.bin': 'binary', '.hdr': 'binary'. main.js awaits loadAssets(renderer, cfg.q) before new Game.
- [x] Step 2 first version in the real game: scanned ground (10 slots, stochastic 2-tap anti-tiling, height blend, palette-normalised scans),
      asphalt roads with patches / wheel paths / dusty edges / dashed centre + yellow edge lines, AgX tone mapping, new light rigs + palettes.
      Fallback with no assets: flat mean-colour layers (world still builds). Low tier: W_LOW single tap.
      Viewed: g2-gaza-60/30/road.png OK (ground reads as real soil / sand / field; roads grey with markings).
- [~] Step 2 polish: leb / syr / irq / home / yem / isr all render, glErr 0 (out/c-sheet.png). To do: low + med tiers, fallback, isr sea too cyan / cartoon, yem very red.
- [x] Textured unit material variants (DONE 04:40, tested in harness with option test:1 -> out/t-tex.png; both agents told):
      a) world.makeUnitMat({ map, normalMap, ormMap, tint, transparent, opacity }) -> key 'unittex' (vehicle agent a97decf78401b5d80).
      b) surf >= 32 -> building texture arrays getAssets().bld = { big, small } (each { texA, texN, size, layers, meta:{layers:[{key,metal}]} }),
         surf = 32 + i big, 32 + nBig + j small; `uv` attribute; m.r = opacity (alpha test .5) (buildings agent a4f792166f6fda618).
- [x] Step 3 vegetation, first version IN (05:30): 14 impostor layers (2 pines, 2 cypresses, 3 olives, 2 palms, 5 bushes) in assets/p (3.4 MB),
      baked by photo/bake/bake.cjs (+ bake-entry.js; configs bake/final.json; procedural palm + cypress, composite pines / olive_c from
      scanned saplings) -> python3 -I tools/plants.py (reads bake/plants.json: key, kind, h, flex, tint) -> tools/manifest.py.
      Runtime: world-decor.js impostorKit (camera-facing quads, 4 yaw x 2 elevation views, normals + occlusion, wind, alpha to coverage,
      light-facing quads in the shadow pass); instance matrix carries (height, layer, yaw, R/H). Old geometry path stays as fallback
      (no assets) and for rocks; rocks now wear the scanned 'cliff' layer triplanar (world-unit.js W_ROCKTEX).
      Seen: out/v1-sheet.png, out/v2-sheet.png (leb forest, isr palms, low tier, no-assets fallback all OK).
      Weak: 256 px tiles go soft at the closest zoom; yaw snaps every 90 deg when the camera rotates; no grass tufts yet.
- [x] Step 4 first version IN (06:20): 11 scanned surface layers in assets/s (1.5 MB, tools/surf.py -> assets/surf.json, SURF_FILES in the
      manifest); world-unit.js W_SURF: per surf id a layer projected along the dominant object axis (textureGrad), albedo x scan / mean,
      roughness, bump, AO; ids 0 paint, 2 concrete, 5 fabric, 6 asphalt, 12 stucco, 13 corrugated, 14 tiles, 15 felt, 16 rust, 17 sandbags,
      18 masonry, 19 net. Off on low. Seen: out/s1-sheet.png. To do: close-up check per building type, tune amounts.
- [x] Step 5 light (07:40): FOUND + FIXED a fault in the occlusion pass (world-post.js AO_FRAG: horizon sides swapped) that shaded all open
      ground by ~1/3 at high/ultra and left pale halos round buildings; now AO only shades creases (pow 1.7). Rebalanced after it:
      day exposure 0.9 (was 1.12), dusk 1.5, night 1.0, MINERAL = 0.8 gain on mineral ground palettes (world-env.js), contrast pivot 0.36,
      day contrast 1.3 / sat 1.24, haze density halved. All four tiers now agree in brightness (out/ab6-sheet.png). Buildings agent told.
      Decided NOT to ship an HDRI: the camera never sees the sky and the env map only feeds reflections (specular only, noIBLDiffuse).
      Textured downloaded models (unittex): own AO map also shades the paint (cavity), less dust (out/x2-ext.png).
- [x] Trees re-baked at 512 px a view (08:20): assets/t (9 layers, 2 yaw x 2 elevation in 1024 x 1024, 3.25 MB) + assets/trees.json
      (bake/final-trees.json, bake/trees.json, `python3 -I tools/plants.py trees`); bushes stay in assets/p (5 layers, 4 x 2 tiles of 256, 1.4 MB,
      `python3 -I tools/plants.py`). assets.js loads getAssets().trees (tier.tree 256/512/1024); world-decor.js has one kit per atlas,
      missing quarter turns are shown mirrored (wImpP.w = yaws per row). Seen: out/v3-sheet.png.
- [x] Rivers (08:30): createWater builds wOpenTex (share of water within ~12 u); narrow water = silty green-brown river, no surf.
      Seen: out/r1-sheet.png (Jordan -> Dead Sea, Mediterranean coast).
- [x] Scanned boulders (09:05): rocks (decor type 5) are impostors too: 3 scans (namaqualand_boulder_02/04, rock_07) baked into
      assets/p layers 5-7 (bake/final-rocks.json; plants.py keeps kinds bush + rock), stored nearly grey and coloured by the biome's
      rock colour; `solid` layers get no light-through term. Seen: out/k2-sheet.png.
- [x] Rain puddles (09:15): sky mirror term is now a radiance (x0.48), puddles are dark standing water with a crisp edge instead of
      pale sheets. Seen: out/k3-sheet.png (bottom right = old).
- Real game after all of this: `node real.cjs leb high m6` -> no errors, out/m6_leb_base.png.
- Coordinator committed everything up to here at 05:32 (22faaef). Resumed 09:06 after a pause; all files import, real game `gaza high m7` no errors.
- [x] Night / red sand (05:29): moon 1.3 : sky 0.6 (was 1.05 : 0.8), night contrast 1.18; redsand palette a little less saturated. out/n2-sheet.png.
- [x] Fog of war re-checked (09:15) in day / dusk / night / rain: out/f3-sheet.png, out/f3-gaza.png. No change needed.
- [x] Water takes the sun's shadow map (09:25): WATER_VERT/FRAG include three's shadow chunks, material lights: true, mesh.receiveShadow;
      ships / piers / shore trees shade the water (x0.85); water gets opaque faster with depth (floor shadow no longer shows detached).
      Seen: out/w6-sheet.png (before: out/w5-yem.png).
- Real game after the water change (09:17): `yem high m8` no errors (out/m8_yem_base.png), `gaza low m8l` no errors (out/m8l_gaza_base.png,
      1.6 s/frame in SwiftShader vs 5.2-7.3 s at high). All 8 missions render with glErr 0: out/c4-sheet.png.
- Whole-frame statistics, world only, 1280x720 (harness now counts all passes): high 345 calls / 0.44 M tris (d 60), 501 / 0.57 M (d 94),
      med 254 / 0.25 M, low 124 / 0.15 M, no-assets fallback 293 / 0.61 M. Scan texture memory (RGBA8 + mips): low 22 MB, med 87 MB, high/ultra 349 MB.
- Sizes: assets/g 11.3 + s 1.46 + p 1.89 + t 3.25 MB = 17.4 MB mine; assets/ total 26.75 MB of 70. Bundle with inlined assets: 39.4 MB (unminified).
- Matching before / after: out/before-gaza-{60,30,road}.png vs out/after-gaza-{60,30,road}.png, sheet out/final2-sheet.png.
- World agent told (09:40): rocks are impostors, sea receives shadows, night ratio. Library street props (PROP_KEYS) still empty: not wired.
- STATE: all steps done; final report is the only thing left.
- [x] Step 6 water + fog of war, first version IN (05:50): env water colours made physical (deep .007 .04 .085, shallow .045 .21 .19),
      whitecaps tamed, salt lake look from WU.wLakeP (milky turquoise + salt crust); wFow in world-glsl.js = noise-ragged edge, darken +
      partial desaturation (never-seen land near monochrome). Seen: out/w1-sheet.png, out/w2-sheet.png. Canal material (world agent's) is still cyan.

## Harness
- cd photo/h && node shot.cjs '[{"id":"gaza","name":"x","d":60}]' -> photo/out/x.png (options id,q,w,h,d,yaw,x,z,fog,name,pitch,frames,t,bare,opts,assets,aq,
  test, focus:<decor type>, prop:<prop name>, lake, ao:<0..1>, line:[[kind,pal,dx,dz,yaw]], ext:[[key,dx,dz,yaw]] downloaded models).
- Real game: cd photo/game && node build.cjs && node real.cjs gaza high <prefix> -> photo/out/<prefix>_gaza_{base,fight1,fight2}.png (SwiftShader: minutes).
- SwiftShader frame at 1280x720 high: ~3.2-3.8 s (was 2.2-2.7 s before scans).

## Decisions
- Colour: scans normalised to mean 1, multiplied by palette targets in world-env.js BIOME_LOOK (linear albedo). AgX (three chunk) in world-post.js.
- Light: day sun 4.6 : hemi 0.95; night dim moon 1.05 + lamps; rain overcast. envFor derives hemiGround from palette; lastEnv() for material factories.
- createTerrainMaterial(U, TU, detail, env) (4th arg optional). world-detail.js is a shim over groundTextures().
- Region texture: code uses TU.wRegionTex / wRegionP (R mediterranean, G basalt, B desert, A snow > .5 / salt < .5) as world.js provides.
- Surf ids: 0-8 contract, 9 boulder, 10 flame, 11 rotor, 12 stucco, 13 corrugated, 14 clay tiles, 15 roof felt, 16 rusty steel, 17 sandbags,
  18 masonry, 19 camo net, 20 bare earth; >= 32 building texture layers.

## Messages sent
- vehicle agent + buildings agent: interfaces above (04:05). World agent / coordinator: to tell (loaders in dev/build.cjs, AgX, 4th arg).

## Screenshots
- before: photo/out/before-gaza-60.png, before-gaza-30.png, before-gaza-road.png
- step 2: photo/out/g2-gaza-60.png, g2-gaza-30.png, g2-gaza-road.png; real game: photo/out/m2_gaza_base.png (+ fight1/2)

## JOB 2: night / dusk readability + base lights (coordinator follow-up) — started 09:25 UTC 29 Dec
Brief: units hard to pick out in home / irn / rainy syr, yem dusk separates poorly; base lighting at night (pools, lit windows,
floodlights, headlights if cheap); recheck canal colour in desert missions; before/after of home irn syr yem at play camera with HUD;
med/low no more expensive; do NOT change tone mapper / grade formula / order / how world.env exposes exposure, grade, wet
(fx-view inverts them); scene target stays float; include one night explosion in the final check.

BEFORE shots (pre-edit bundle, verified by grep of the bundle): out/nb_{home,irn,syr}_{base,fight1,fight2}.png, out/m8_yem_*.png

Done so far (all files import in node, harness glErr 0):
- world-env.js: TIMES.*.unit {gain, rim} + lights (day 0, dusk .5, night 1); rain unitGain 1.22 / rim / lights .3 / exposureMul 1.45;
  night az 312 el 44 sunI 1.5 hemiI .6 exposure 1.15; MISSION_TWEAK yem (el 15, sun less orange), home az 318 el 46, irn az 38 el 42 sunI 1.6.
- world-unit.js: W_KEY (variant '' and 'unittex'): light gain wKeyP.x + sky-coloured rim wKeyP.yzw before the lamps line;
  wUnitP.w = env.lights; W_LIT (makeUnitMat({lit:true})): wRoomLight() per world-space room on surf-3 glass and on
  smooth+bluish texels of library textures; emissive wLitC * wUnitP.w * 1.25.
- world-glsl.js: lamp field (attachLampField from createTerrainMaterial; takes over U.wLampTex / wLampP.x = 7.5 * env.lights),
  setBaseLights(list) [entities ok: x z y r team def.civ/neutral, lamps + rot|h, light, lightColor], setMovingLights(flat x z dx dz)
  [off on low tier, 20 Hz cap], modelLamps(nodes) [glow >= .85 clusters], createLampSprites (one instanced additive draw,
  premultiplied, alpha 0), dev hook window.__lights when window.__dev.
- world-decor.js: lamp sprites added to the decor group, heightAt for the field.
- harness: options lights:1 (lit material + base lights; 2 = without model lamps), head:1; line[] buildings are lit too.
  Sheets: out/L2-sheet.png (home irn syr yem leb), out/L4-row1.png, out/L4-row2.png (rows of lit buildings).
Bugs met: NaN brightness when an entity's k (kind string) was read as brightness -> renamed fields, all numbers checked;
  function order in GLSL (wRoomLight after wH3).

TODO: real-game check with a driver that emulates the view wiring (photo/game/real2.cjs), tune exposure / gain there,
  canal recheck (irq), low/med cost statement, messages to coordinator (exact view.js lines), buildings agent (glow convention),
  world agent (lamp uniforms taken over), before/after sheet, night explosion, final handback.

### JOB 2 continued (second agent, from 10:00)
- Real-game driver with the wiring compiled in: game4/build.cjs <out> wire|plain|head (wiring.cjs = exact view.js lines), game4/r.cjs <bundle> <mission> <tier> <prefix> <shots>; tools/read.py measures unit/ground separation.
- W_KEY / W_LIT shader parts only compile when the scene is dark; sand weather no longer changes units (irq is a day mission).
- Night: exposure 1.35, contrast 1.1, sat .94, unit gain 1.8, rim .4/.52/.8, lamp scale 6.6, warmer lamps. Rain unit gain 1.34, dusk 1.2.
- Sheets (left before, right after): out/n2_{home,irn,syr,yem}.png, infantry crops out/inf2.png, night explosion out/n1_home_boom.png
- Map size (720 for isr): wGrid uniform (1/HN, 1/CN, 1/WN, size; set in world.js, 240 fallback in patchMaterial), HS/HN/MAP live bindings; terrain chunks share index lists; lamp field incremental, one texel by day. Seen at 480/720: out/z.png. Map + economy agents told.
- wiring.cjs follows view.js with instanced buildings; view.js changes often: re-check anchors with node build.cjs wired wire.
