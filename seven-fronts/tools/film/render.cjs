// render.cjs --shot <id>[,id..|all] [--dist dir] [--out dir] [--w 1920] [--q ultra] [--fps 24] [--at 0,1.5,3] [--budget seconds]
// Films shots of tools/film/shots.js inside the built game. The picture is 2.39:1; frames go to <out>/<shot>/00000.jpg.
// Can be interrupted and started again: pictures that exist are not drawn a second time (the battle is replayed without drawing).
// --part 0-57: only these pictures of a shot (two processes can share it; the one with the last picture keeps the sound list).
// --at: only stills at these seconds, into <out>/<shot>_<second>.jpg. --budget: stop after so many seconds of drawing (exit code 3 = more to do).
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const A = {}; process.argv.slice(2).forEach((a, i, l) => { if (a.startsWith('--')) A[a.slice(2)] = l[i + 1] && !l[i + 1].startsWith('--') ? l[i + 1] : '1'; });
const W = +(A.w || 640), H = Math.round(W / 2.39 / 2) * 2, q = A.q || 'low', fps = +(A.fps || 24), dist = path.resolve(A.dist || 'dist'), outDir = path.resolve(A.out || 'film-out'), jq = +(A.jq || .95);
const src = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const BAR = 240 / 104;                       // the film is cut to the score: a bar lasts 2.3077 s
const load = () => { const L = eval(src('shots.js') + ';SHOTS'); for (const s of L) s.dur ??= s.bars * BAR; return L; };
let br = null, page = null, used = 0;
async function open() {
  if (br && ++used > 8) { await br.close(); br = page = null; } if (page) return page; used = 0;
  br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
  const p = page = await br.newPage({ viewport: { width: W, height: H } }); p.setDefaultTimeout(1200000); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => { if (m.type() === 'error') console.log('LOG', m.text().slice(0, 300)); });
  await p.addInitScript(q => { window.__dev = 1; localStorage.setItem('sf-cfg', JSON.stringify({ q, edge: false, auto: false, shake: true, news: false })); }, q);
  await p.goto('file://' + dist + '/index.html'); await p.waitForFunction('window.__ready'); await p.addStyleTag({ content: '#ui,#ov,#globe,#boot{display:none!important}' }); return p;
}
async function film(S, at, dir0) {
  const T0 = Date.now(), id = S.id, N = Math.round((S.dur + (S.tail ?? .2)) * fps), dir = path.join(dir0, id); fs.mkdirSync(at ? dir0 : dir, { recursive: true });
  const name = i => at ? path.join(dir0, `${id}_${(i / fps).toFixed(1)}.jpg`) : path.join(dir, String(i).padStart(5, '0') + '.jpg');
  const want = at && at.map(x => Math.min(N - 1, Math.round(x * fps))), [f0, f1] = (A.part || '0-1e9').split('-').map(Number), need = i => at ? want.includes(i) : i >= f0 && i <= f1 && !fs.existsSync(name(i)); let last = -1; for (let i = 0; i < N; i++) if (need(i)) last = i; if (last < 0 && !at && f1 >= N - 1 && !fs.existsSync(path.join(dir, 'sound.json'))) last = N - 1; if (last < 0) { console.log(id, 'complete'); return false; }
  const p = await open();
  await p.evaluate(m => { window.__hold = true; if (window.__g) { __g.dispose(); window.__g = null; } __start(m, 'normal'); }, S.map || 'isr'); await p.waitForFunction('window.__g', null, { polling: 300 }); await p.waitForTimeout(800);
  await p.evaluate(src('stage.js')); await p.evaluate(src('shots.js') + `;window.SHOTS = SHOTS; for (const s of SHOTS) s.dur ??= s.bars * ${BAR}`);
  // the actors take their places, everything is decoded, then the scene runs up to its first picture
  await p.evaluate(async ({ id, fps }) => {
    const F = window.F = makeStage(__g, fps), S = F.shot = SHOTS.find(s => s.id === id); F.dur = S.dur; F.hour = S.hour ?? 9; F.w.env_at?.(F.hour); await S.setup(F);
    const each = S.each, sub = S.sub; S.each = S.sub = null; for (let i = 0; i < 3; i++) { F.frame(1 / 240, true); await __g.view.ready?.(20000); await new Promise(r => setTimeout(r, 500)); } S.each = each; S.sub = sub; F.reseed(4242); F.s.rs = S.seed ?? 777; F.live = true; F.t = -(S.pre ?? .5);
  }, { id, fps });
  const pre = Math.round((S.pre ?? .5) * fps); for (let i = 0; i < pre; i += 8) await p.evaluate(({ n, dt }) => { for (let k = 0; k < n; k++) F.frame(dt, false); }, { n: Math.min(8, pre - i), dt: 1 / fps });
  await p.evaluate(() => { F.t = 0; }); let drawn = 0, tDraw = 0, more = false; const t1 = Date.now();
  for (let i = 0; i <= last; i++) {
    const n = need(i); if (n && A.budget && (Date.now() - START) / 1000 > +A.budget) { more = true; break; }
    const t = Date.now(), r = await p.evaluate(async ({ dt, n, i, jq }) => { F.frame(i ? dt : 1e-4, n); if (!n) return null; const bl = await new Promise(r => document.getElementById('gl').toBlob(r, 'image/jpeg', jq)); const a = new Uint8Array(await bl.arrayBuffer()); let s = ''; for (let k = 0; k < a.length; k += 32768) s += String.fromCharCode.apply(null, a.subarray(k, k + 32768)); return btoa(s); }, { dt: 1 / fps, n, i, jq });
    if (r) { fs.writeFileSync(name(i) + '.tmp', Buffer.from(r, 'base64')); fs.renameSync(name(i) + '.tmp', name(i)); drawn++; tDraw += Date.now() - t; }
  }
  if (!at && !more && last === N - 1) fs.writeFileSync(path.join(dir, 'sound.json'), JSON.stringify(await p.evaluate(() => F.log)));
  const info = await p.evaluate(() => F.note && JSON.stringify(F.note));
  console.log(id, `${drawn} of ${N} pictures ${W}x${H} ${q}, ${(tDraw / 1000 / Math.max(1, drawn)).toFixed(2)} s each, start ${((t1 - T0) / 1000).toFixed(0)} s`, info || ''); return more;
}
const START = Date.now();
(async () => {
  if (A.lab) {   // stays open while shots are being written: takes lines "<shot[,shot]> <second[,second]|all>" from <lab>/cmd, ends after --idle seconds without one
    const f = path.join(A.lab, 'cmd'); fs.mkdirSync(A.lab, { recursive: true }); await open(); console.log('lab ready'); let t = Date.now();
    while (Date.now() - t < 1000 * (A.idle || 240)) { if (!fs.existsSync(f)) { await new Promise(r => setTimeout(r, 500)); continue; } const L = fs.readFileSync(f, 'utf8').trim().split('\n'); fs.rmSync(f); if (L[0] === "quit") break; for (const l of L) { const [ids, ts] = l.split(' '); for (const id of ids.split(',')) { try { const S = load().find(s => s.id === id); if (!S) { console.log('no shot', id); continue; } if (ts === 'all') fs.rmSync(path.join(outDir, id), { recursive: true, force: true }); await film(S, ts === 'all' ? null : ts.split(',').map(Number), outDir); } catch (e) { console.log('FAIL', id, e.message.slice(0, 500)); } } } console.log('done', L.join(' | ')); t = Date.now(); }
    await br.close(); process.exit(0);
  }
  const L = load(), ids = (A.shot || 'all') === 'all' ? L.map(s => s.id) : A.shot.split(','); let more = false;
  for (const id of ids) { const S = L.find(s => s.id === id); if (!S) throw new Error('no shot ' + id); if (more = await film(S, A.at && A.at.split(',').map(Number), outDir)) break; }
  await br?.close(); process.exit(more ? 3 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 600)); process.exit(1); });
