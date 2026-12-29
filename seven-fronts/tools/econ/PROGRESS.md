# Economy, large map
- nav.js / sim.js: size from mission.size (tested: 240 unchanged).
- Large map 720 is in israel.js / data.js / cities.js behind `globalThis.__isrBig = 1` (set before the modules load). Default is still 240.
- plan.mjs draws the layout and checks overlaps (plan.svg, svg.cjs -> plan.png).
- NEXT: sim places cities + econ sites; econ.js; alerts; balance; switch.
- sim places cities (addT, any angle), econ.js written (sectors, ships, raids, choices, alerts), 240 theatres verified identical to the base run (base-*.txt).
- Step cost: BLANK field list in sim.js (same object shape), units-only grid, cached city fog. CPU ~0.9 ms/step at 720 with ~460 entities.
- run.mjs: `node run.mjs diff seed minutes bot|novice|idle [real]`, env V=1 prints events, env P='{"inc":..}' overrides mission fields. Now tuning length.
