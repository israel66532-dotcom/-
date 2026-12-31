// raid.cjs: the pictures and the sound list of a film inside the battle (src/cine.js), one shot after the other, each in its own browser run.
//   node tools/film/raid.cjs --dist <dir> --out <dir> [--shot 1..9|sound] [--w 1280] [--fps 30] [--q high] [--kind tunnel] [--jet f15] [--idx 0] [--from frame] [--budget seconds]
// Frames go to <out>/<shot>/NNNN.jpg; "sound" writes <out>/sound.json. Exit code 3: the time was up, run it again and it goes on.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const A = {}; process.argv.slice(2).forEach((a, i, L) => { if (a.startsWith('--')) A[a.slice(2)] = L[i + 1]; });
const W = +(A.w || 1280), H = Math.round(W * 9 / 16), FPS = +(A.fps || 30), T0 = Date.now(), BUDGET = +(A.budget || 100) * 1000, shot = A.shot || 'sound';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: W, height: H } }); p.setDefaultTimeout(110000); p.on('pageerror', e => console.log('ERR', e.message.slice(0, 300)));
  await p.addInitScript(q => { window.__dev = 1; localStorage.setItem('sf-cfg', JSON.stringify({ q, edge: false, auto: false })); }, A.q || 'high');
  await p.goto('file://' + path.resolve(A.dist) + '/index.html'); await p.waitForFunction('window.__ready'); await p.evaluate(() => __start('irn', 'normal')); await p.waitForFunction('window.__g');
  await p.addStyleTag({ content: '.cine,.cine *{transition:none!important}.cine .h{display:none!important}' });
  const len = await p.evaluate(async ([kind, jet, idx, shot, FPS]) => {
    window.__hold = 1; await new Promise(r => setTimeout(r, 200)); const g = __g, s = g.sim, R = g.world.render; g.world.render = () => {}; g.view.store.prewarm(['f15', 'f35', 'b2', 'c130', 'commando', 'bomb']); for (let i = 0; i < 8; i++) g.frame(.04);
    const T = s.ents.filter(e => e.k === kind)[+idx]; s.kill(T, { kind: 'jet', team: 0, isB: true, def: { model: jet } }); await g.view.ready(20000); await new Promise(r => setTimeout(r, 3000)); g.cine.log = []; for (let i = 0; i < 50 && !g.cine.on; i++) g.frame(.04); const c = g.cine; for (let i = 0; i < 400 && !c.S; i++) { c.frame(1 / FPS); await new Promise(r => setTimeout(r, 20)); } if (!c.S) throw Error('no film ' + (c.err && c.err.stack));
    const L = c.S.list.map(x => [x.id, x.len]); if (shot === 'sound') { while (c.on) c.frame(1 / FPS); return { L, log: c.log, why: c.why }; }
    c.i = c.S.list.findIndex(x => x.id == shot) - 1; c.next(); g.world.render = R; window.__n = 0; return { L };
  }, [A.kind || 'tunnel', A.jet || 'f15', A.idx || 0, shot, FPS]);
  if (shot === 'sound') { fs.mkdirSync(A.out, { recursive: true }); fs.writeFileSync(A.out + '/sound.json', JSON.stringify(len)); console.log(len.why, len.log.length, 'sounds'); await b.close(); return; }
  const n = Math.round(len.L.find(x => x[0] == shot)[1] * FPS), dir = path.join(A.out, shot); fs.mkdirSync(dir, { recursive: true }); const name = i => path.join(dir, String(i).padStart(4, '0') + '.jpg'); let at = 0;
  for (let i = 0; i < n; i++) {
    if (fs.existsSync(name(i))) { await p.evaluate(f => { const R = __g.world.render; __g.world.render = () => {}; __g.cine.frame(1 / f); __g.world.render = R; }, FPS); continue; }
    if (Date.now() - T0 > BUDGET) { console.log(shot, 'stopped at', i, 'of', n); await b.close(); process.exit(3); }
    await p.evaluate(f => { const c = __g.cine; if (c.S.t + 1 / f < c.S.sh.len) c.frame(1 / f); }, FPS); await p.screenshot({ path: name(i), type: 'jpeg', quality: 93 }); at++;
  }
  console.log(shot, 'done', n, 'pictures,', at, 'new,', ((Date.now() - T0) / 1000).toFixed(0), 's'); await b.close();
})().catch(e => { console.log('FAIL', String(e.message).slice(0, 400)); process.exit(1); });
