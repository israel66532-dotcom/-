# Combat effects — progress note

State: FINISHED (second pass, after the switch of the game's view transform to AgX). Report delivered with SubagentHandback.

## Files (all mine, nothing else touched, no commit by me)
/home/user/-/seven-fronts/src/fx.js, fx-core.js, fx-particles.js, fx-streaks.js, fx-ribbons.js, fx-decals.js, fx-debris.js, fx-beams.js,
and new: fx-view.js (the view transform the effects are seen through).

## Second pass (29 Dec, 09:00-09:30 UTC): effects retuned for AgX + the per-time grades
- Finding: under AgX a bright saturated red/orange comes out salmon/peach, and the night grade (sat 0.88) removes more colour:
  the old ACES-tuned fire ramp gave pastel "cream" fireballs at night.
- fx-view.js: numeric inverse of exposure -> AgX -> saturation -> contrast -> lift/gain. Fire is defined as SCREEN colours per
  temperature (17 keys, monotone cubic) and converted into a 128-texel half-float table of scene-linear colours for the grade
  in use (negative blue at night: legal in the float target). fireRamp(T) in GLSL is now a lookup of that table.
- Grade source: fx.config.view if set, else world.env (exposure, grade) if the world publishes it, else guessed from the haze colour.
- Coloured emitters (tracers, glows, flares, beams, ground pulses, light pools): fxEmit() = chroma expansion (1.0 day .. 1.5 night)
  and 1/exposure; flash lights are also scaled by 1/exposure.
- Sparks x2.4 (the table is screen-referred, sparks are a pixel wide), trail afterglow fades in amber instead of cooling through red
  (pink over pale smoke), ember keys slightly warmer, dust/clods darkened when world.env.wet > 0 (rain).
- Checked in the REAL pipeline (run2.cjs: real createWorld + loadAssets + world.render, game camera): explosions day, dusk, rain,
  sand, night; firefight day and night; single interception night, day, dusk; night salvo (high and ultra); tiers low/med/ultra at night.
  0 console/shader errors everywhere.
- Functional re-checks: Node import ok; s_stress (4 tiers) update avg 0.04-0.12 ms, max 0.4-1.1 ms; s_dispose (textures 17 -> 14, the
  ramp texture is freed, same program counts as before); s_fuzz / s_fuzz2 0 errors, 0 non-finite; view fuzz (malformed grades) 0 bad.

## Harness
- run2.cjs + harness2.js: integration harness (real world, awaits loadAssets). Scenarios g_expl.js, g_int.js, g_dome.js, g_battle.js, g_env.js.
- run.cjs + harness.js: old stand-alone harness (ACES + UnrealBloom). Functional tests only now (s_stress, s_dispose, s_fuzz*):
  its picture is no longer representative, the fire table targets the game's AgX pipeline.
- tone/: python model of the view transform (agx.py, inv.py, calib.py) and tone/ramp.mjs (table check for all five grades).

## Final images (real pipeline, AgX): out/final_*.png ; the ACES-era ones are in out/aces_era/

## Third pass (29 Dec, from 10:15): library material (Unity Labs CC0 flipbooks)
- All packs (flipbooks AND frame sequences) are in scratchpad/flip/dl; sequences unpacked in flip/q/<Name>/{exr,tga}. flip/tools/rd.py reads
  the uncompressed .exr sequences (the 4-channel sheet .exr files have a broken header; use sequences). Sequences: 100 frames (explosions), 240/480 loops.
- Rejected: cgheven.com (says CC0 but its licence page forbids redistribution), OpenGameArt muzzle flashes (toon/pixel). Kenney particle pack: CC0, in flip/kn.
- Plan: src/fx-books.js (loader via registerAssetLoader 'fx', texture array one layer per frame: heat / shade / density + half-res normal+flow),
  new particle type P_BOOK (10+book) in fx-particles.js, old procedural puffs stay as the fallback when the assets are missing.
- DONE (10:4x): assets/fx/*.webp packed (2.3 MB) by flip/tools/pack.py (python3 -I pack.py tools flip pk); src/fx-books.js (loader, meta from gen.py),
  src/fx-library.js (the library versions of explode/intercept/muzzle/impact/smoke/fire/dust), shader branch FX_BOOKS in fx-particles.js,
  FX_STRIP in fx-ribbons.js, FX_SCORCH in fx-decals.js. Previous fx sources: fx/bak3. Before/after builds: fx/bld.cjs <src> <out>, fx/old/src = before.
- Smoke test home,gaza ok with the new build (fx/new.log). Next: tuning (rings, laser width, trails, night), functional re-checks, credits.
- Tuned pass 2: trails, laser, dust, ex2 start frame; smoke home,gaza ok (new + old builds), stress/dispose/fuzz ok with and without library; credits written. Left: low/med check, g_expl recheck, report.
- Trail strip stretched (vPer 30): smoke home,gaza ok; pictures out/cmp_home.jpg, out/cmp_gaza.jpg. Reporting.
- ROUND 2: 1 fires/water close up in game, 2 longer thinner smoke, 3 trails fade+motor flame, 4 720 map size+cull, ultra render, smoke, report
- R2 code in: height field by world.size, seen() cull, Trail wrapper, uCrowd, S_FLAME motor, columns, longer smoke. Tools: game.cjs + scenes.cjs. Next: look at pictures
- R2: explosion smoke denser, crowd softened; next isr big, ultra, yem water, day salvo, smoke
- R2: ultra ok, isr 720 ok, stress/fuzz/dispose ok, home smoke ok; rerunning gaza smoke; then report
- RULE: every browser run through scratchpad/slot.sh (slot.sh timeout 280 node ...)
- R2 done, final smoke home,gaza ok, cull verified; reporting (out/r2_*.jpg)
