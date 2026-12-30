# Opening film: work log
- `shots.js` the 19 shots in cutting order (length in bars of the score, 104 beats a minute; hour of the day; actors, cues, camera). `stage.js` takes the battle over from the game loop: exact time steps, actors on staged paths (`F.pup`), real weapons (`F.fire`, `F.icpt`, `F.threat`), fog of war off, enemy AI off, seeded random numbers.
- `render.cjs` films shots into `<work>/<shot>/NNNNN.jpg` (2.39:1), resumable picture by picture; `--at 0.5,2` makes stills; `--lab <dir>` keeps one browser open and takes `<shot> <seconds>` lines from `<dir>/cmd` (fast staging). `sound.json` keeps every sound the battle asked for, with its time and place.
- `music.cjs` renders the synthesised score of 0.9.9 (`score.js`) offline and unpacks the sound bank; `cards.cjs` the title cards; `cut.py` cuts, mixes and encodes. `make.sh previz|final <dist> <work>` runs all of it.
- Length 45.45 s (1091 pictures). Score: "Watch" (7 bars), "Siege" (8), the last 2 of "Advance", "Watch" for the title.
- When models, ranges or the map change, look at the stills again: `node render.cjs --shot all --at 0.3,1.2 ...`. Places are absolute map coordinates; `F.prune` takes trees out of the way.
- `src/film.js` is the player and the attract mode.
## Log
- 29 Dec: tools, all shots staged at low quality, previz.
- 30 Dec: machine shared, so no moving previz: 4 to 9 stills a shot at 480 wide, and an animatic (stills held in the real cut, real sound, cards). Two shots added for Iran, on the map `irn`: refuelling at night, strike in the mountains; no ground forces there. Beats taken from inter, drones, laser, sea. Player tested in Electron 45 from app.asar: played to the end, key, click, missing file, attract.
- Not seen yet: motion at 24 pictures a second in the finished light. Before the final render take stills again with the new build.
- Speed: about 16 s for a 1920x804 ultra picture (inter, 3 pictures, busy machine); about 5 hours for all, battle probably more.
- 30 Dec, final: 19 shots at `--w 1600 --q ultra` (ultra draws 1.25 times larger, so the pictures are 2000x837), cut at 1920x1080, 45.45 s, 19.4 MB. About 7 to 19 s a picture with two processes on 4 cores. Title from picture 66 on at `--w 640` (it is blurred behind the letters), cross-faded over 12 pictures.
- New: shot fields `foe: 1` (enemies stay; everywhere else on the country map they are removed), `hide` (props by name: bathers, umbrellas, lamp discs), `cloud`, `moon`; `render.cjs --part 0-57` shares one shot between two processes.
- Known: a dark mark lies in the water near (134, 372); the dawn camera starts behind it.
- 30 Dec, new music: 'Goliath' by Scott Buckley instead of the synthesised score (`goliath.py`: which bars lie under which shots). The picture was not touched: `resound.py` subtracted the old score from the finished sound and laid the new piece under the effects.
