// The mixer (src/audio.js) with the real recordings, played by an OfflineAudioContext: exact in time however slow the machine is.   node test/sound.cjs
// Delay and tone by distance, the order in a big battle, engines that stop with their unit, a jet whose roar follows it, silence after leaving.
const { chromium } = require('playwright'), { build } = require('esbuild'), fs = require('fs'), os = require('os'), path = require('path'); let bad = 0;
const ok = (c, t) => { console.log((c ? '  ok   ' : '  FAIL ') + t); if (!c) bad++; };
(async () => {
  const root = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-sound-'));
  await build({ stdin: { contents: `import * as A from './src/audio.js'; import { BANK } from './src/audio-bank.js'; import { UNITS, BLDS } from './src/data.js'; window.A = A; window.BANK = BANK; window.SND = [...Object.values(UNITS), ...Object.values(BLDS)].map(d => d.w?.snd).filter(Boolean);`, resolveDir: root }, bundle: true, format: 'iife', outfile: tmp + '/a.js', loader: { '.bin': 'binary' }, logLevel: 'error' });
  fs.writeFileSync(tmp + '/a.html', '<script src="a.js"></script>');
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  // every part gets a page of its own; f runs before the first moment, steps are [seconds, function]
  const part = async (sec, script, arg) => {
    const p = await b.newPage(); p.setDefaultTimeout(400000); p.on('pageerror', e => { bad++; console.log('  FAIL page', e.message); });
    await p.addInitScript(sec => {
      const OAC = window.OfflineAudioContext; let s = 7; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647;
      window.AudioContext = function () { const c = new OAC(4, sec * 48000 | 0, 48000); Object.defineProperty(c, 'state', { value: 'running' }); c.destination.channelInterpretation = 'discrete'; window.C = c; return c; };
      // channels: 0 and 1 what the player hears, 2 the rest of the battle after it was pushed down, 3 what the test connects to T(3)
      window.go = async steps => {
        const G = A._test.graph(), m = C.createChannelMerger(4), sp = C.createChannelSplitter(2), mono = i => { const g = C.createGain(); g.channelCount = 1; g.channelCountMode = 'explicit'; g.connect(m, 0, i); return g; }; G.clip.disconnect(); G.clip.connect(sp); sp.connect(m, 0, 0); sp.connect(m, 1, 1); const small = mono(2), own = mono(3); G.first.connect(small); m.connect(C.destination); window.T = () => own;
        for (const [t, f] of steps) C.suspend(Math.max(.003, t)).then(() => { f(); C.resume(); }); const r = await C.startRendering(); window.D = [0, 1, 2, 3].map(i => r.getChannelData(i));
      };
      window.rms = (ch, a, b) => { let q = 0; const d = D[ch]; a = a * 48000 | 0; b = b * 48000 | 0; for (let i = a; i < b; i++) q += d[i] * d[i]; return 10 * Math.log10(q / (b - a) + 1e-12); };
      window.loudest = (ch, a, b) => { let m = -200, at = 0; for (let t = a; t < b; t += .05) { const v = rms(ch, t, t + .1); if (v > m) { m = v; at = t + .05; } } return at; };
      window.steps = (n, dt, f) => Array.from({ length: n }, (_, i) => [i * dt, () => f(i * dt)]);
    }, sec);
    await p.goto('file://' + tmp + '/a.html'); await p.evaluate(async () => { A.initAudio(); await A.audioReady(); A.setVolumes({ master: 1, sfx: 1 }); }); const r = await p.evaluate(script, arg); await p.close(); return r;
  };

  console.log('names');
  let r = await part(1, () => ({ miss: SND.filter(n => !A._test.table()[n] || !A._test.buffers()[n]) }));
  ok(!r.miss.length, 'every weapon has its sound ' + r.miss);

  console.log('distance');
  r = await part(14, async () => {
    const o = {}, at = (h, x, n, opt, pace = 1) => () => { A.setPace(pace); A.setListener(0, 0, h); const v = A.sfx(n, x, 0, 1, opt); o[[n, h, x, opt ? 'film' : '', pace]] = v && { wait: +v.wait.toFixed(3), far: +v.far.toFixed(2), fc: v.fc | 0, g: +v.g.toFixed(3) }; };
    const L = [[46, 0, 'cannon'], [60, 50, 'cannon'], [60, 150, 'cannon'], [60, 150, 'cannon', { film: 1 }], [60, 150, 'cannon', null, 2], [90, 0, 'cannon'], [90, 60, 'cannon'], [60, 50, 'rifle'], [60, 0, 'intercept'], [46, 20, 'sniper'], [46, 400, 'cannon']]; await go(L.map((q, i) => [i * 1.2 + .1, at(...q)])); return o;
  });
  for (const k in r) console.log('      ', k, JSON.stringify(r[k]));
  const c = k => r[k]; ok(c('cannon,46,0,,1').wait === 0 && c('cannon,46,0,,1').far === 0, 'a tank gun in the middle: at once, the near recording'); ok(Math.abs(c('cannon,60,50,,1').wait - .142) < .02, 'at the edge of the screen 0.14 s later'); ok(Math.abs(c('cannon,60,150,,1').wait - .615) < .02 && c('cannon,60,150,,1').far === 1, 'at 150 units 0.6 s, the distant recording');
  ok(c('cannon,60,150,film,1').wait === 0, 'in a film nothing is late'); ok(Math.abs(c('cannon,60,150,,2').wait - .3) < .02, 'at double speed half of it'); ok(c('rifle,60,50,,1').wait === 0, 'rifles are not late'); ok(c('intercept,60,0,,1').wait >= .25, 'an interception is high up'); ok(c('cannon,60,150,,1').fc < c('cannon,60,50,,1').fc, 'duller from further away'); ok(c('cannon,46,400,,1').wait <= .8, 'never more than 0.8 s');

  console.log('a big battle');
  r = await part(17, async () => {
    const o = { voices: 0, arms: 0, small: 0, first: 0, lost: 0, red: [], own: [] }, R = Math.random, ARM = ['rifle', 'sniper', 'mg', 'hmg', 'autocannon']; A.setListener(0, 0, 60); let next = 3, heavy = 0;
    const lim = A._test.graph().limiter;
    await go(steps(800, .02, t => {
      const p = () => [(R() - .5) * 130, (R() - .5) * 110]; if (t > 15) return; if (R() < .7) A.sfx('rifle', ...p()); if (R() < .4) A.sfx('mg', ...p()); if (R() < .25) A.sfx('autocannon', ...p()); if (R() < .1) A.sfx('explosion_s', ...p()); if (R() < .1) A.sfx('metal', ...p()); if (R() < .09) { A.sfx('cannon', ...p()); heavy++; } if (R() < .04) A.sfx('explosion_m', ...p()); if (R() < .02) A.sfx('artillery', ...p());
      A.engines({ heavy: { x: 10, z: 5, rate: 1 }, heavy2: { x: -20, z: 5, rate: .9 }, light: { x: 0, z: 30, rate: 1 }, heli: { x: 30, z: 0, rate: 1 }, uav: { x: 5, z: 5 }, drone: { x: 40, z: 0, rate: .8 }, ship: { x: 80, z: 0 } });
      if (t >= next) { next += 1.5; o.first++; const v = A.sfx('interceptor', (R() - .5) * 70, (R() - .5) * 70); if (v) { v.out.connect(T()); o.own.push(t); } else o.lost++; }
      const V = A._test.voices().filter(v => v.end > C.currentTime); o.voices = Math.max(o.voices, V.length); o.small = Math.max(o.small, V.filter(v => v.small).length); o.arms = Math.max(o.arms, V.filter(v => ARM.includes(v.name)).length); o.loops = Math.max(o.loops || 0, Object.values(A._test.loops()).filter(l => !l.off).length); o.drone = !!A._test.loops().drone; if (t > 1) o.red.push(lim.reduction);
    }));
    o.over = o.own.map(t => +(rms(3, t, t + .3) - rms(2, t, t + .3)).toFixed(1)); o.red = o.red.reduce((a, b) => a + b, 0) / o.red.length; o.pk = Math.max(...[0, 1].map(i => D[i].reduce((a, b) => Math.max(a, Math.abs(b)), 0))); o.rest = +rms(2, 2, 15).toFixed(1); return o;
  });
  ok(r.voices <= 32 && r.small <= 16 && r.arms <= 8, `at most 32, 16, 8 voices: ${r.voices}, small ${r.small}, small arms ${r.arms}`); ok(r.loops <= 5 && r.drone, `${r.loops} engines, the drone among them`); ok(r.first > 7 && !r.lost, `all ${r.first} launches are heard`); ok(r.over.slice().sort((a, b) => a - b)[r.over.length >> 1] >= 6 && Math.min(...r.over) >= 3, 'a launch lies over the rest of the battle by dB (its first 0.3 s): ' + r.over); ok(r.red > -6, 'the limiter takes in the mean ' + r.red.toFixed(1) + ' dB'); ok(r.pk < 1, 'peak ' + r.pk.toFixed(2));

  console.log('engines');
  r = await part(7, async () => { A.setListener(0, 0, 46); await go(steps(330, .02, t => { if (t < 3) A.engines({ heavy: { x: 5 + t * 6, z: 0, rate: 1 } }); else A.engines({}); })); return { on: rms(0, 1, 3), off: rms(0, 3.45, 3.6), low: Math.min(...Array.from({ length: 36 }, (_, i) => rms(0, 1 + i * .05, 1.1 + i * .05))), left: Object.keys(A._test.loops()).length }; });
  ok(r.on > -50 && r.on - r.off > 25, `silent 0.45 s after the unit: ${r.on.toFixed(1)} to ${r.off.toFixed(1)} dB`); ok(!r.left, 'and the loop is given back');
  r = await part(6, async () => { A.setListener(0, 0, 46); await go(steps(280, .02, t => { if (t < 2) A.engines({ heli: { x: 5, z: 0, rate: 1 } }); else A._test.tick(); })); return { on: rms(0, 1, 2), off: rms(0, 4, 5) }; }); ok(r.on - r.off > 40, 'nobody steers them (a film, the end): silent as well');
  r = await part(14, async () => { A.setListener(0, 0, 46); await go(steps(660, .02, () => A.engines({ heavy: { x: 0, z: 0, rate: 1 } }))); const q = []; for (let t = 2; t < 13; t += .25) q.push(rms(0, t, t + .25)); return { lo: Math.min(...q), hi: Math.max(...q) }; }); ok(r.hi - r.lo < 9, `the loop has no hole: ${r.lo.toFixed(1)} to ${r.hi.toFixed(1)} dB`);

  console.log('a jet passes over');
  r = await part(30, async () => { const o = []; A.setListener(0, 0, 60); const S = steps(480, .06, t => { A._test.tick(); const i = Math.round(t / .06); if (i % 160 === 5) { const v = A.sfx('jet', 0, 0, 1, { pass: 2.2, vx: 60, vz: 0 }); o.push({ t, from: v.pan, v }); } for (const q of o) if (Math.abs(t - q.t - 3) < .03) q.to = q.v.p.pan.value; }); await go(S); return o.map(q => ({ peak: loudest(0, q.t, q.t + 6) - q.t - 2.2, peakR: loudest(1, q.t, q.t + 6) - q.t - 2.2, from: q.from, to: q.to })); });
  ok(r.length === 3 && r.every(q => Math.max(q.peak, q.peakR) > 0 && Math.max(q.peak, q.peakR) < 1.1), 'loudest after it has gone over, by seconds (left, right): ' + r.map(q => q.peak.toFixed(2) + ' ' + q.peakR.toFixed(2)).join(', ')); ok(r.every(q => q.from < -.5 && q.to > .2), 'and it goes from left to right: ' + r.map(q => q.from.toFixed(2) + '→' + q.to.toFixed(2)));

  console.log('leaving');
  r = await part(6, async () => { A.setListener(0, 0, 60); await go([[.1, () => { A.sfx('cannon', 0, 0); A.sfx('explosion_l', 160, 0); A.engines({ heavy: { x: 0, z: 0 } }); }], [.3, () => A.silence()], [2, () => A._test.tick()]]); return [rms(0, .15, .3), rms(0, 1, 2), rms(0, 4, 5)]; }); ok(r[1] < r[0] - 25 && r[2] < -90, 'a battle that is left falls silent, nothing late follows: ' + r.map(x => x.toFixed(0)));
  r = await part(6, async () => { let n; A.setListener(0, 0, 60); await go([[.1, () => { A.sfx('cannon', 0, 0); A.sfx('explosion_l', 160, 0); }], [.3, () => { A.silence(true); n = A._test.voices().map(v => v.name); }]]); return n; }); ok(r.join() === 'cannon', 'a film stops only what has not been heard yet');

  console.log('which engine');
  const { running } = await import('../src/engines.js'), u = (id, k, x, o = {}) => ({ id, k, kind: 'veh', x, z: 0, sp: 5, def: { ar: 'heavy', sp: 7 }, ...o }), s = { ents: [u(1, 'merkava', 5), u(2, 'merkava', 7), u(3, 'merkava', 20), u(4, 'jeep', 9, { def: { ar: 'light', sp: 12 } }), u(5, 'x', 1, { dead: true })], proj: [{ cls: 'drone', model: 'shahed', team: 1, x: 60, z: 0 }] }; let e = running(s, { x: 0, z: 0 }, () => true, 10);
  ok(e.heavy.x === 5 && e.heavy2.x === 20 && e.light.x === 9 && e.drone.rate === .8, 'the two nearest tanks that stand apart, the jeep, the drone in the air'); for (const q of s.ents) q.sp = 0; const idle = running(s, { x: 0, z: 0 }, () => true, 12), off = running(s, { x: 0, z: 0 }, () => true, 16); ok(idle.heavy.gain < .5 && !off.heavy && !off.light, 'standing they idle, after five seconds they are off'); s.proj[0].dead = true; ok(!running(s, { x: 0, z: 0 }, () => true, 16).drone, 'a drone that is down is silent'); ok(!Object.keys(running({ ...s, ents: [u(9, 't72', 3)] }, { x: 0, z: 0 }, () => false, 20)).length, 'what the player cannot see is not heard');
  await b.close(); fs.rmSync(tmp, { recursive: true, force: true }); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
