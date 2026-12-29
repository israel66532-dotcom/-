# Props agent - progress (newest at the bottom)
- 10:40 start. Work dir scratchpad/props. Parked cars = assets/life/lcars.bin (civil life agent), no own car conversion.
- Plan: own copy of the bext pipeline (props/tools, props/parts.mjs) -> assets/props/{parts.bin,b*.webp} + src/props-data.js (loader 'prp'); runtime src/props-lib.js (decode, compose) + src/props-draw.js (pooled instancing, LOD, clear). Fallback = generated PROPS.
- Hooks: abc3dc AGREED that I edit world-decor.js (props block -> createProps) and world-unit.js (make opts.set -> own uniform object of the same shape as BU; defines and cache key unchanged). Small edits on the current disk files; MAP/HN/HS as live bindings from world-terrain.js; no extra cost on med/low; without data picture as today. TELL abc3dc when the hooks are in.
- world.js decor.update(camera): asked ac34.
- map agent (ac34) agreed: segments wall/fence/bfence/twall/hesco/solar/rail/pipe = 4 u along local X, centred, sx .85-1.15; wire/hwire origin +X length 1, attach height = pole/pylon tops; vehicles +Z, car width < 1.1; flood light +Z; footprints within radii ruin 1.7 wtower 1.2 guard 1 radome 1.8 ghouse 1.5 shed 2.2. Wants (order): busstop bench bin van dumpster ubox cone; also low garden wall 4u x 0.6, street sign / traffic light, market stall. Base yards: twall bfence guard flood hesco cont crate barrel in concrete/olive, clearly military.
- lamp arm: agent said +Z, the code (yaw maths + old model) says +X -> keep +X.
- lcars nodes full size (sedan 1.58 x 3.56) = too wide for kerb parking; asked acf5 (plan factor 0.7).
- acf5: src/life-files.js exports CAR_SCALE (.75, import it), LORRY_SCALE, CAR_PAINTS [[hex, share]], LIFE_FILES (import calls addExtFiles). lwork.bin nodes bus van refuse flat box(container, tint). small boats to follow.
- ac34: world.js calls decor.update(camera) (done). bg_* meshes (createTownBuildings) must be left alone. New on 720: twall/bfence round base yards, flood/guard at gates.
- Design: props-draw.js: library names = pooled InstancedMesh per model x LOD, cell culling; names without library + wind (tuft, reed) = old static region path, verbatim. Factory access through m.userData.wMake (world-unit).
- 2026-12-29: first group in game (props-lib.js, props-draw.js, props-data.js; hooks in world-decor/world-unit via hooks.py). run.sh before|after, pos.mjs = prop positions, install.py = copy dist into repo. Pair: out/first-group.jpg. Rotor shader rule was catching surf>=32, fixed.
- map moves props over time: take spots from pos.mjs, not audit/props.json.
- TODO: ruin contrast, rb_b stray triangle, normals budget, groups 2+3, globe, credits, smoke.

## Second round
- Ruin: collapsed house and shelled stone house; border fence: see-through mesh, posts, coil, no shadow. Port: slewing cranes, containers, hall, lighthouse. Street furniture placed by the map agent (bus stops, benches, bins, vans, stalls, hedges, garden walls).
- Oil tanks, pump jacks, pipes, pylons (wire heights changed in world-props.js hwire), turbines, solar rows, farm houses (kit houses at 0.68), grass and reeds (cards rendered from the Poly Haven grass scan: tools/sprite.cjs, tools/cards.py).
- world-unit.js: wMake({ set:'prp', wind:1 }, 'prop') = W_GRASS (matt, no dust, bends in the wind).
- Globe: NASA Blue Marble world + Middle East + Levant crops in assets/globe (2.0 MB); Israel highlight merged into one area.
- Credits: python3 -I credits-props.py writes [Scenery props]. Smoke low: gaza yem leb syr irq irn ok before the grass, solar, villa and tank changes.
- Still generated: wires, sign, board, water tower, tunnel portal, flare, airfield marker; block, tower, radome are not placed anywhere.
- Second smoke: all 8 theatres ok on low; 12:34
