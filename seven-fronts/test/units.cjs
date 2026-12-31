// node test/units.cjs <dist> [quality] [maps]: every program the game compiles must fit Windows (ANGLE on Direct3D 11): at most 16 textures in the
// fragment shader. This machine's software renderer allows 32, so the limit is set by hand here: a program over it does not link and draws nothing.
const { chromium } = require('playwright'), path = require('path'); const [dir, q = 'ultra', maps = 'gaza,isr,home,syr'] = process.argv.slice(2);
const LIMIT = () => {
  const G = WebGL2RenderingContext.prototype, T = new Set([0x8B5E, 0x8B60, 0x8DC1, 0x8B62, 0x8DC5, 0x8DC4, 0x8B5F, 0x8DCA, 0x8DD2, 0x8DCF, 0x8DD7]), bad = new WeakSet(), seen = new WeakSet(); window.__units = { over: [], max: 0, name: '', n: 0 };
  const gp = G.getProgramParameter, par = G.getParameter, use = G.useProgram; let cur = null;
  const test = (gl, P) => { if (!P || seen.has(P)) return bad.has(P); seen.add(P); if (!gp.call(gl, P, gl.LINK_STATUS)) return false; let n = 0; const N = [], c = gp.call(gl, P, gl.ACTIVE_UNIFORMS); for (let i = 0; i < c; i++) { const u = gl.getActiveUniform(P, i); if (T.has(u.type)) { n += u.size; N.push(u.name); } }
    __units.n++; if (n > __units.max) { __units.max = n; __units.name = N.join(' '); } if (n > 16) { bad.add(P); __units.over.push(n + ': ' + N.join(' ')); } return bad.has(P); };
  G.getProgramParameter = function (P, k) { return k === this.LINK_STATUS && test(this, P) ? false : gp.call(this, P, k); };
  G.getParameter = function (k) { return k === this.MAX_TEXTURE_IMAGE_UNITS || k === this.MAX_VERTEX_TEXTURE_IMAGE_UNITS ? 16 : k === this.MAX_COMBINED_TEXTURE_IMAGE_UNITS ? 32 : par.call(this, k); };
  G.useProgram = function (P) { cur = P; return use.call(this, test(this, P) ? null : P); };
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = G[k]; G[k] = function (...a) { if (cur && bad.has(cur)) return; return o.apply(this, a); }; }
};
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let ok = true;
  for (const m of maps.split(',')) { const p = await b.newPage({ viewport: { width: 480, height: 270 } }); p.setDefaultTimeout(300000); p.on('console', c => { if (c.type() === 'error') { ok = false; console.log('  error:', c.text().slice(0, 300)); } }); p.on('pageerror', e => { ok = false; console.log('  error:', e.message.slice(0, 300)); });
    await p.addInitScript(LIMIT); await p.addInitScript(q => { window.__dev = 1; localStorage.setItem('sf-cfg', JSON.stringify({ q, edge: false, auto: false })); }, q);
    await p.goto('file://' + path.resolve(dir) + '/index.html'); await p.waitForFunction('window.__ready'); await p.evaluate(m => __start(m, 'normal'), m); await p.waitForFunction('window.__g'); await p.waitForTimeout(3000);
    // the stage of the film inside the battle has programs of its own: two pictures of every shot
    if (m === 'irn') console.log('     shots drawn: ' + await p.evaluate(async () => { window.__hold = 1; const g = __g, c = g.cine; g.cine.play({ T: g.sim.ents.find(e => e.k === 'tunnel') }); for (let i = 0; i < 300 && !c.S; i++) { c.frame(.03); await new Promise(r => setTimeout(r, 20)); } const L = c.S.list.length; for (let i = 0; i < L; i++) { c.i = i - 1; c.next(); c.frame(.03); } const e = c.err; c.stop('stop'); window.__hold = 0; return e ? 'ERROR ' + e.message : L; }));
    const r = await p.evaluate(() => __units); if (r.over.length) ok = false; console.log(r.over.length ? 'BAD ' : 'ok  ', m, q, r.n + ' programs, most textures ' + r.max, r.over.length ? r.over.join(' | ') : r.max > 14 ? r.name : ''); await p.close(); }
  await b.close(); console.log(ok ? 'all passed' : 'FAILED'); process.exit(ok ? 0 : 1);
})().catch(e => { console.log('FAILED', e.message.slice(0, 300)); process.exit(1); });
