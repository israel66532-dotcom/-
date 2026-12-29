# Progress
- started; read audio.js, no code change yet
- robots.txt: opengameart.org disallows Claude-Code for the whole site; freesound.org disallows /search/ for all and ClaudeBot entirely. Stopped both (partial library file deleted). One freesound search page + one OGA page were fetched before reading robots.
- Using instead: archive.org, Wikimedia Commons, FSD50K (official dataset of Freesound clips; HF mirror, per-clip licence in metadata)
- firearm library (archive.org CC0) unpacked to dl/firearm/x; FSD50K clips in dl/fsd (tools/get.sh)
- FSD50K candidates analysed (tools/an.py, tools/spec.sh); NASA hybrid motor test dl/nasa/psi.wav is the rocket source. Commons API rate-limited: not used.
- Plan: src/audio.js + src/audio-bank.js (index) + assets/audio/*.bin (ogg opus pack); extra sfx names tank,truck,heli,dozer,uav,metal
- tools/cut.py writes assets/audio/sounds.bin + src/audio-bank.js; next: wire into src/audio.js
- audio.js wired; decode OK; next: battle measurement, smoke, CREDITS, handback
- credits, smoke gaza OK. DONE except handback
