// in-game screenshots from the private build (./game): the real app, real assets, real camera.
// node gshot.cjs <mission> <quality> <name:x,z,d[,yaw]> ...      env: UI=1 keep the HUD, FOG=1 keep the fog of war, W/H viewport, RUN=<sim seconds before the shots>
// writes out/g-<mission>-<name>.png
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const dir = path.resolve(process.env.GAME || path.join(__dirname, 'game')), [mid = 'isr', q = 'high', ...views] = process.argv.slice(2);
const W = +(process.env.W || 1600), H = +(process.env.H || 900);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H } }), errs = new Set(), warns = new Set();
  p.on('pageerror', e => errs.add('page: ' + (e.stack || e.message).slice(0, 400)));
  p.on('console', m => { const t = m.text(); if (m.type() === 'error') errs.add('console: ' + t.slice(0, 300)); else if (m.type() === 'warning' && !/GPU stall|Automatic fallback|GroupMarkerNotSet/.test(t)) warns.add(t.slice(0, 300)); });
  await p.addInitScript((q) => { window.__dev = 1; localStorage.setItem('sf-cfg', JSON.stringify({ q, edge: false, auto: false })); }, q);
  await p.goto('file://' + dir + '/index.html');
  await p.waitForFunction('window.__ready', null, { timeout: 90000 });
  const t0 = Date.now();
  await p.evaluate((id) => __start(id, 'easy'), mid);
  await p.waitForFunction('window.__g', null, { timeout: 240000 });
  console.log('game up in', ((Date.now() - t0) / 1000).toFixed(1), 's');
  await p.waitForTimeout(800);
  const run = +(process.env.RUN || 0);
  await p.evaluate(({ run, ui, fog }) => {
    window.__hold = 1; const g = __g, s = g.sim;
    for (let i = 0; i < run * 25 && !s.ended; i++) s.step(.04);
    g.paused = true;
    if (!fog) { s.vis.fill(2); s.seen.fill(1); g.world.setFog(s.vis); for (let i = 0; i < 12; i++) g.world.update(0.5, g.cam, g.f, g.t); }
    if (!ui) for (const e of document.querySelectorAll('#ui, .hud, #hud')) e.style.visibility = 'hidden';
  }, { run, ui: !!process.env.UI, fog: !!process.env.FOG });
  for (const v of views) {
    const [name, rest] = v.split(':'), [x, z, d, yaw = 0] = rest.split(',').map(Number);
    await p.evaluate(({ x, z, d, yaw }) => { const g = __g; g.goal = { x, z, d, yaw }; g.c = { x, z, d, yaw }; g.hh = undefined; for (let i = 0; i < 3; i++) g.frame(0.016); }, { x, z, d, yaw });
    await p.waitForTimeout(150);
    await p.evaluate(() => { __g.frame(0.016); });
    const f = path.join(process.env.OUT || path.join(__dirname, 'shots'), `g-${mid}-${name}.png`);
    await p.screenshot({ path: f, timeout: 120000 }); console.log('shot', f);
  }
  const info = await p.evaluate(() => { const r = __g.world.scene && __g.world.info ? __g.world.info() : null; return r; }).catch(() => null);
  if (info) console.log(JSON.stringify(info));
  if (errs.size) console.log('ERRORS:\n' + [...errs].join('\n')); if (warns.size) console.log('WARNINGS:\n' + [...warns].slice(0, 8).join('\n'));
  await b.close();
})();
