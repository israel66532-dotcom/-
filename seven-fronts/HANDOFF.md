# שבע חזיתות: מעבר לעבודה על המחשב שלך

## מה צריך להתקין (פעם אחת)
1. **Claude Desktop**: https://claude.com/download . נכנסים עם אותו חשבון, ופותחים את הלשונית Code.
2. **Git**: https://git-scm.com/download/win . לוחצים Next עד הסוף.
3. **Node.js, גרסת LTS**: https://nodejs.org . לוחצים Next עד הסוף.
4. מפעילים מחדש את המחשב.

## להוריד את הפרויקט
1. פותחים את התוכנה PowerShell מתפריט התחל.
2. מדביקים את השורות, ואחרי כל אחת Enter:

```
cd $HOME\Documents
git clone -b claude/happy-lamport-lf7d7r https://github.com/israel66532-dotcom/-.git seven-fronts-repo
cd seven-fronts-repo\seven-fronts
npm install
npm start
```

בפעם הראשונה ייפתח חלון כניסה ל-GitHub. אחרי `npm start` המשחק נפתח במסך מלא. F11 יוצא ממסך מלא.

## להמשיך לעבוד עם Claude
1. ב-Claude Desktop, בלשונית Code, בוחרים את התיקייה `Documents\seven-fronts-repo`.
2. כותבים: "קרא את seven-fronts/HANDOFF.md ואת seven-fronts/CONTRACT.md והמשך משם".

---

# Notes for the assistant that continues
- Reply to the user in Hebrew, short and plain. Architecture and all binding user decisions: `CONTRACT.md`.
- `npm run build` builds to `dist`; `node test/sim.mjs [levels] [seed] [missions]` plays headless; `node test/econ.mjs` and `node test/econ.mjs real` test the economy; `node test/governor.mjs` the adaptive resolution; `node test/smoke.cjs dist isr` opens a theatre in a browser (needs Playwright, not in package.json).
- `npm run dist:win` packs the Windows installer (needs makensis on the path: https://nsis.sourceforge.io).
- `tools/` holds the work logs (`PROGRESS.md` per area) and the asset conversion scripts. Their paths point to the cloud machine and must be adapted. The raw downloads are not in the repository; every source is in `public/CREDITS.txt`.
- Assets: only CC0, public domain or CC BY, credited, and none declared as AI-made by its author. No real people, logos, blood, recreated landmarks or real base layouts; civilians are never targets; the alert is our own design, not the official one.
- First thing to do on a machine with a graphics card: measure frame rate on isr at each quality level (settings, show FPS), by day and by night, and tune.

## State after version 0.9.5 (29 December)
- Released: installer 0.9.5 and the browser version, both from the same build (quality low is the real product: the user's PC has Intel UHD 730 graphics, 16 GB RAM).
- Checked on that build, low: smoke of all 8 theatres, zones, rules, econ and governor tests, four battles in a row (texture memory 206 to 249 MB in battle, 348 MB back in the menu, no growth).
- Worst views on low: Tel Aviv 404k triangles, headquarters 415k, Gaza front 474k (limit 500k).
- Never checked: frame rate on a real graphics chip, the installer on real Windows, medium and high quality after the last changes, isr at night, sound by ear.
- Known leftovers: the northern base falls after 7 to 10 minutes without reinforcement; irq on hard is slightly easy; ship lanes touch the shore in a few points; `View.side()` (side marker ring) is unused.
- Installer: the root `package.json` says 1.0.0; the packed version number was set to 0.9.5 at packing time.

## State after version 0.9.7 (29 December)
- Release path: pack, then `node tools/updates/publish.mjs <app.asar> <version> <updates folder> "note" ...`; players update from the menu button.
- The canvas always has full resolution. The governor first drops ambient occlusion and MSAA (`lean`), then the size of the 3D pass (floor 75%), and the frame is sharpened.
- Camera is about 15 degrees flatter when far. Streets are empty in wartime (`KERB_CARS` in `src/world-features.js`, counts in `src/life.js`); cars stand only in car parks.
- Barrages: all launchers fire together, every 5 minutes on small maps, `period: 640` s on isr. Air defence ranges were raised, and `reach: 1.5` multiplies them on isr. `slip` in `src/sim.js`: 8% of rockets and drones and 14% of ballistic missiles get through.
- Enemy sites stand further apart (relaxed by script, kept in their country and outside the zones). Buildings have a fifth less health, `bhp: 5` on isr.
- Destroyed homes cost the player: 250 for an own house, 1,000 and 90 s delay of US help for a neutral one.
- Balance on hard with the scripted commander: 8 to 11 of 12 on most maps, 7 of 12 on home.
- Still never checked: frame rate on a real graphics chip, real Windows, sound by ear.

## State after version 0.9.8 (30 December)
- Everyone starts on ultra (`cfg.v = 98` in `src/main.js`); on a 1x screen the scene is drawn at 1.25 times the screen. The governor gives that up first, then the rest (floor 64%).
- The big map runs through day and night, a rainy spell and a dusty hot spell: `src/world-day.js` (keys and fronts in absolute hours), `World.setHour(h, day)`. `src/world-env.js` also holds the tint of shadows and lights per theatre.
- Speakers: `src/speakers.js` (window, queue), `src/cues.js` (which moment says what), clips and manifest in `assets/speakers`, made with `tools/speakers`. All people are invented; keep the small "הדמיה" label and the credits, the voice licence asks for it.
- Opening film: `assets/film/opening.webm`, played by `src/film.js` on entry, from the menu and after 90 s of an idle title screen. Made in the engine itself with `tools/film` (`PROGRESS.md` there).
- Decided for 0.12.0: finish everything except the opening film, release with the present film, then tell the user that only the opening film is left; the user decides on it then.
- Films inside the battle: `src/cine.js` (player: when, layer, light, restoring), `src/cine-shots.js` (the shots of the raid on Iran), `src/cine-props.js` (clouds, runway, lamps, boom, rocks). A raid is drawn from a shadow of the simulation; the real one is not stepped or written to. Setting "סרטוני מבצע" (`cfg.cine`: full, short, off). The closing shot before the result table is `finale()`. Test: `node test/cine.cjs <dist>`. A video of the raid: `tools/film/raid.cjs` (pictures and sound list), then `tools/film/raidcut.py`.
- Iran (`irn`) is an operation from afar: `src/op.js` (rules), `src/op-ui.js` (panel, map marks), test `test/op.mjs`. No base and no tanks there.
- American aid is a choice: `aid` money, or `aidm` interceptors by airlift. National stock for Arrow and David's Sling, four levels of home-front activity, early warning before far barrages: `src/econ.js`.
- Waves come on the small maps too, large attacks after ten minutes, a second act in Gaza (`act2` in `src/sim.js`); `test/fun.mjs` checks them.
- Still never checked: frame rate on a real graphics chip, real Windows, sound by ear.
## The Iran operation (`irn`)
No base and no economy. A mission with an `op` block in `src/data.js` is run by `src/op.js` (rules, packages `PACK`, difficulty `LV`, no DOM and no three.js) and shown by `src/op-ui.js` (cards, gauges, rings, texts over the field). `sim.js`, `ui.js` and `main.js` only branch on `sim.op`. Units moved by op.js itself carry `ctl` ('air', 'tel', 'still', 'low'); a team with `hid` cannot be aimed at. `node test/op.mjs [levels] [seeds] [v] [seconds between orders]` plays it on the true terrain; aim: normal always won, hard about 7 of 12.

## State after version 0.9.9 (30 December)
- The hint in the operation is an order that can be given now: `Op.next()` in `src/op.js` also fills `todo` (package or team order, target), which pulses on the field, the minimap and the card. `test/op-hint.mjs` plays by the hints alone and must win on easy and normal.
- Rows that are redrawn while numbers tick (economy panel) react to the press, not to the click (`press` in `src/ui.js`).
- Iran's side colour is raspberry: purple turned into our blue under the night grade.
- `HAS_FILM` (`build.mjs`) hides the film button in a build without the film.
- Released from one build: the update inside the game, the full installer (three data parts beside it, `tools/updates/installer-split.nsi`) and the browser version (`tools/updates/web-split.mjs <dist> <out>` keeps every file under 20 MB).
- Checked on it: smoke of all 8 theatres on low, update from 0.9.6 to 0.9.9 in Electron, download from the real address, installing and removing under Wine, the film played and skipped in Electron.
- Never checked: frame rate on a real graphics chip, the installer on real Windows, voices and film sound by ear.
- Known leftovers: calm moments on isr are 7 to 8% of a battle on normal (wanted 20%); a slow beginner loses syr and irq on normal; instructions address the player in the masculine.

## State after version 0.10.0 (30 December)
New files: `src/borders.js`, `src/losses.js`, `src/sea.js`, `src/sealights.js`, `src/headlamps.js`, `src/men.js`, `src/men-rig.js`, `src/street.js`, `src/archive.js`, `src/score.js`, `src/world-towns.js`, `src/world-border.js`, `src/world-land.js`, `src/life-air.js`. Tests: `borders`, `divide`, `crush`, `sea`, `men`, `music`.
The binding decisions are in CONTRACT.md, "Round 0.10.0". Never checked: a real graphics card's frame rate, real Windows, sound and voices by a human ear, the Arabic by a native speaker.

## State after version 0.10.5 (31 December)
New files: `src/models-bext-sign.js` (signs and flags on army buildings), `src/myclips.js` (the player's own clips, stored in the browser store of his computer only, never shipped). `sim.aims` marks strikes, `flares` and `stepWrecks` in `view.js`. CONTRACT.md, "Round 0.10.5". Balance normal, 4 seeds on 5 maps: 13 of 20.
Look is judged from play height (camera distance 46 to 90), never from close up.

## Fronts and saved battles (0.10.5)
The release stopped once in the sea test (yem: warships lying in each other). The hard stop for grounded ships in `separate()` is gone; `keepOff` in `sea.js` pushes them off the quay gently instead.

## State after version 0.11.0
Sixteen new units (`eitan` is left out until squads can be carried), the raid film in Iran and the closing shot of a battle are in. The launcher crew and the T-62 have a paint of their own (`OWN` in `src/view.js`). The car bomb does 413. Iran's side colour is dark red. Iran on hard: about half of the scripted games are won.

## 0.11.1
Road charges (`src/charges.js`, `test/charges.mjs`) and no empty button in the title menu. A battle saved in 0.11.0 is not offered.

## Open after 0.12.0 (written down when the work stopped)
- Opening film: still the old one; the user decides. Staged in `tools/film` (21 shots, music `goliath`).
- To look at: a full battle by day and by night from d 46-90 with all joined; a fall inside a full battle and at night; low quality of the new effects; launches at night; Yemen (darker ground); brown discs on the Judea and Samaria map from d 90.
- Balance: the bot loses all 12 hard battles (10 of 12 before) and wins 16 of 18 normal ones, measured before the last two repairs; the big map was not measured (6 seeds of `test/sim.mjs normal N isr`).
- Smoke repair (`src/fx-veil.js`): the share of the picture it covers was not measured again.
- Weak: gun crews hardly move while waiting; olive terraces hardly read; a building lost in one hit stands for some tenths of a second; the enemy in Gaza is close to the ground in brightness; 1.42M triangles in one base view (limit 1.4M).
- Not built: `eitan` with carried squads, choice of US help before a battle, a better D9 model, study items 8, 9, 11-19 (selection marks).
- Never checked: real Windows graphics and frame rate, sound by ear, Arabic by a native speaker. The browser version is still 0.11.0.
- `test/society.mjs`, trade escort against diversion: the result hangs on the moment of counting (a load of 405 more or less). The bound was widened to one load; the real balance of the two answers over a whole battle is still to be measured.
