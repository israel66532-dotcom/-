# Speakers: log

What it is: `src/speakers.js` (window, queue, subtitles) + `assets/speakers/*.webm` + `manifest.json`. All people, names, emblems and voices are invented.

## How the clips are made
1. `lines.py` texts, events, names. `voice.py <blue dir> <out>` speaks each line 3 times (BlueTTS v3; every voice is a blend of two speakers). `hear.py` writes down what an open recogniser hears.
2. `rig.py people.py build.py stage.py screens.py` (Blender as a module, Cycles): 14 fine pictures per person (mouth shapes, lids) + the geometry; background and foreground plates.
3. `make.py <work> <repo> sound|render|manifest|all [ids]`: clearest take, sound treatment, -18 LUFS, phoneme times (`align.py`), picture (`anim.py`), manifest.
4. `node tools/speakers/page.mjs <out> check`: test page + browser checks. `contact.jpg`: frames of everybody.

## Log (UTC)
- 23:10 models: Microsoft Rocketbox (MIT) through the Hugging Face mirror; GitHub API was refused for this session.
- 23:30 looks of six people, rooms, Hebrew reading corrected by hand (stress, gender).
- 23:45 module written; name of the prime minister changed (first idea was one letter away from a known businessperson).
- 00:05 recogniser check: words it wrote differently were spelling variants, except the military words for radar and interceptor battery: the lines were reworded.
- 00:15 warping made about 5 times faster (0.12 s per frame); clips VP9 crf 26 to 35, Opus 64k.
- 00:25 to 00:50 critique of frames: neck skin of the anchor and of the president came through the clothes (cut or recoloured), hair masks were read from the wrong head (fixed for the two women), lids too grey (recoloured), enemy too dark (raised), microphones raised into the frame.
- 00:55 all 40 clips, 12.4 MB. Recogniser on the final sound: word error rate 1.0 %, letter error rate 0.2 % (what is left are spelling variants and one "hem/hen"); loudness -18.0 LUFS everywhere, peaks below 0.76. Mouth against loudness: best match at 0 frames of delay (35 clips with a visible mouth).
- 00:58 plays from inside an app.asar in Electron 45.8.2 over file:// ; browser checks in page.mjs.
- 01:00 the close button no longer drops a line that is waiting.

## Known weak points
- The two women have their hair pulled back tightly (the models have no other hair without looking plastic).
- Mouth movement is a little restrained; gestures and hands are not shown.
- The operations screen turns as one picture, its dots included.
- The English line check used a small recogniser; nobody has listened to the voices with human ears yet.

## Change: a new look for the American president
- Silver-grey hair grown on the bald model (42,000 strands combed from a side parting), thicker grey brows, thin dark glasses, slightly darker skin. Same sound, subtitles and manifest; only aid_ok, aid_here, aid_late and truce_2 changed.
- The glasses are carried as a stiff object when the head turns (`rim` in geo.npz).
- 01:16-01:25 six clips for the operation from afar (`op_*`, only `{ m: 'irn' }`): same people and voices; 46 clips, 14.1 MB. op_launcher, op_jet_lost, op_home_low have priority 4 (ignore the 100 s gap), the other three 3. Two readings corrected by hand (`FIX`). For the alignment twelve older lines were voiced again as extra material and not used in any clip. Voice and recogniser models deleted again.

## Round 10: Arabic, longer speeches, voices in the streets, the news channel
- Arabic: `arabic.py` (vowelled text to phonemes for the lips), `voice.py arabic <supertonic-3 dir>`; Supertonic 3 (Open RAIL-M: say that it is machine generated: the label "הדמיה" and the credits do) with blends of its stock voices. Heard back by Whisper large-v3-turbo without a wrong word except spellings. Grammar read twice against the rules (cases, diptotes, jussive); no native speaker has heard it. `!m: irn`: not in the operation from afar.
- Speeches (`SCENE`: pm2, usa2): wide room 1235 x 754, desk or lectern, two flags with the crest, the camera moves in by 30 %.
- Street: `street.py chant|pack` makes `street.bin/json` (14 everyday lines, steps, loop of the demonstration with exact loop points); played by `src/street.js` through `talk*` of `src/audio.js`, placed in the world, only when the camera is near.
- News channel "Migdalor" (invented; plum and amber, lighthouse): `BULLETIN` clips begin with 36 frames of opening (`anim.opening`, sound `make.sting`), carry `head` in the manifest (line under the picture, drawn by the page) and an empty first subtitle. The wall picture (`WALL`, `w_*.png`) is laid into the black screen of the room (`wall.json`: its corners) and moves slowly. The older clips of the presenter use the same room without the opening. Pictures of town, platform, ship and demonstration were taken in the game (`g_*.png`).
- `cues.js`: bulletins wait in `desk` until no alert is running and are dropped when they are old news.

Round 10 finished: 72 clips, 28.7 MB. Page check and the check inside the game (isr, gaza) pass. Nobody has listened by ear yet, and no native speaker of Arabic has read the lines.
