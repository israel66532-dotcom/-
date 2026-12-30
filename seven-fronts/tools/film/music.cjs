// music.cjs <out dir>: renders the old score of the film (needed by resound.py only) from the game's own music (score.js, the sound engine of 0.9.9) into <out dir>/music_raw.wav,
// and unpacks the recorded sounds of the game (assets/audio/sounds.bin) into <out dir>/snd/*.ogg for cut.py.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), out = path.resolve(process.argv[2] || 'film-out'), root = path.join(__dirname, '../..');
(async () => {
  fs.mkdirSync(out + '/snd', { recursive: true }); const { build } = await import(require('url').pathToFileURL(path.join(root, 'node_modules/esbuild/lib/main.js')));
  await build({ stdin: { contents: `import * as a from './tools/film/score.js'; import { BANK, BANK_DATA } from './src/audio-bank.js'; window.A = a; window.BANK = BANK;`, resolveDir: root }, bundle: true, format: 'iife', outfile: out + '/audio.js', loader: { '.bin': 'binary' } });
  const bin = fs.readFileSync(path.join(root, 'assets/audio/sounds.bin'));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] }), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); fs.writeFileSync(out + '/a.html', '<script src="audio.js"></script>'); await p.goto('file://' + out + '/a.html');
  const BANK = await p.evaluate(() => BANK); for (const k in BANK) BANK[k].forEach(([o, n], i) => fs.writeFileSync(`${out}/snd/${k}.${i}.ogg`, bin.subarray(o, o + n)));
  await p.evaluate(() => { A.initAudio(); }); const secs = 48 * 240 / 104 + 1, bar = 240 / 104;
  // bars of the game score: 0 A "Watch", 8 B "Advance", 16 A, 24 C "Fronts", 40 E "Siege"
  const I = [[0, .2], [2 * bar, .45], [4 * bar, .62], [5 * bar, .8], [8 * bar, .8], [12 * bar, .95], [16 * bar, 1], [19 * bar, .9], [36 * bar, .95]];
  const n = await p.evaluate(async ({ secs, I }) => { const r = await A._test.renderMusic({ mode: 'game', seconds: secs, intensity: I, seed: 12345 }); window.R = r; return [r.left.length, r.sampleRate]; }, { secs, I });
  // sounds the game makes itself
  for (const k of ['laser']) { const L = await p.evaluate(k => (A._test.buffers()[k] || []).map(b => [b.sampleRate, Array.from(b.getChannelData(0), x => Math.round(x * 1e4) / 1e4)]), k); L.forEach(([r, d], i) => fs.writeFileSync(`${out}/snd/${k}.${i}.json`, JSON.stringify([r, d]))); }
  const parts = []; for (let i = 0; i < n[0]; i += 480000) { const s = await p.evaluate(i => { const L = R.left.subarray(i, i + 480000), Q = R.right.subarray(i, i + 480000), o = new Float32Array(L.length * 2); for (let k = 0; k < L.length; k++) { o[2 * k] = L[k]; o[2 * k + 1] = Q[k]; } const u = new Uint8Array(o.buffer); let s = ''; for (let k = 0; k < u.length; k += 32768) s += String.fromCharCode.apply(null, u.subarray(k, k + 32768)); return btoa(s); }, i); parts.push(Buffer.from(s, 'base64')); }
  fs.writeFileSync(out + '/music.f32', Buffer.concat(parts)); fs.writeFileSync(out + '/music.json', JSON.stringify({ rate: n[1], bar })); await b.close(); fs.rmSync(out + '/a.html'); fs.rmSync(out + '/audio.js'); console.log('music', n);
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
