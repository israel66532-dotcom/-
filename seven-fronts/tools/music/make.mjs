// make.mjs <dir with the downloaded mp3 files> [name...]: cuts the score out of the originals into assets/music/*.webm.
// Every piece: cut, short fades, one constant gain to -18 LUFS (EBU R128), true peak held under -1.5 dB, Opus 88 kbit/s stereo.
// Sources, authors and licences: public/CREDITS.txt [Music]. Long cross-fades are made by the game (src/score.js).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
const T = {  // name: [file, from, to, fade in, fade out, extra filter]
  menu: ['sb_legionnaire2022', .9, 184, .02, 2],
  calm_1: ['PassageOfTime', 0, 141, .5, 5],
  calm_2: ['sb_signaltonoise', 0, 199, .5, 5],
  calm_3: ['sb_sanctuary', 0, 245, .5, 4],
  tense_1: ['sb_intervention_nomelody', 1.9, 239, .1, 5],
  tense_2: ['sb_emergent', 0, 206, .1, 5],
  battle_1: ['Juggernaut', 32.1, 217, .08, 4],
  battle_2: ['sb_terminus', 57.36, 254, .08, 5],
  battle_3: ['Simulacra', 51.9, 231.4, .08, 1],
  victory: ['VictorLux', 173.8, 201.6, .05, .5],
  defeat: ['sb_monomyth_9_thefall', .8, 47, .02, 5, "volume='pow(10,(9*min(max((t-4)/7,0),1))/20)':eval=frame"],   // the brass chord first, then the cello brought nearer
};
const dir = process.argv[2], only = process.argv.slice(3), out = 'assets/music'; mkdirSync(out, { recursive: true });
const find = n => [`${dir}/${n}.mp3`, `${dir}/${n}/${n}.mp3`].find(existsSync);
const lufs = (src, args, f) => { const e = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args, '-i', src, '-af', (f ? f + ',' : '') + 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.split('Summary:')[1]; return [+/I:\s+(-?[\d.]+)/.exec(e)[1], +/Peak:\s+(-?[\d.]+)/.exec(e)[1], +/LRA:\s+([\d.]+)/.exec(e)[1]]; };
let sum = 0;
for (const [n, [f, a, b, fi, fo, x]] of Object.entries(T)) {
  if (only.length && !only.includes(n)) continue;
  const src = find(f), at = ['-ss', String(a), '-t', String(b - a)], base = [`afade=in:d=${fi}`, x, `afade=out:st=${(b - a - fo).toFixed(2)}:d=${fo}`].filter(Boolean).join(','), I = lufs(src, at, base)[0], to = path.join(out, n + '.webm');
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...at, '-i', src, '-map', '0:a:0', '-map_metadata', '-1', '-af', `${base},volume=${(-18 - I).toFixed(2)}dB,aresample=192000,alimiter=limit=0.82:level=false:attack=3:release=80,aresample=48000`, '-ac', '2', '-c:a', 'libopus', '-b:a', '88k', '-vbr', 'on', '-application', 'audio', '-fflags', '+bitexact', to]);
  const z = statSync(to).size; sum += z; console.log(n.padEnd(9), f.padEnd(26), (b - a).toFixed(0) + ' s', 'was', I, 'now', lufs(to, []).join(' / '), 'LUFS/peak/LRA', (z / 1e6).toFixed(2) + ' MB');
}
console.log('total', (sum / 1e6).toFixed(2), 'MB');
