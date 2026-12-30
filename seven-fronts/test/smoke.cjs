// Opens every theatre in a real browser, builds a base, runs a battle and fails on any error.
// usage: node test/smoke.cjs [dir with index.html] [mission,mission] [quality]
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require('playwright');
const dir = path.resolve(process.argv[2] || path.join(__dirname, '../dist'));
const ids = (process.argv[3] || 'gaza,leb,syr,irq,yem,home,irn,isr').split(',');
const q = process.argv[4] || 'low';
const shots = process.env.SHOTS; if (shots) fs.mkdirSync(shots, { recursive: true });

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let bad = 0;
  for (const id of ids) {
    const p = await b.newPage({ viewport: { width: 1600, height: 900 } }), errs = new Set();
    p.on('pageerror', e => errs.add('page: ' + (e.stack || e.message).slice(0, 300)));
    p.on('console', m => { if (m.type() === 'error') errs.add('console: ' + m.text().slice(0, 300)); });
    try {
      await p.addInitScript(q => { window.__dev = 1; localStorage.setItem('sf-cfg', JSON.stringify({ q, edge: false })); }, q);
      await p.goto('file://' + dir + '/index.html');
      await p.waitForFunction('window.__ready', null, { timeout: 60000 });
      await p.evaluate(id => __start(id, 'normal'), id);
      await p.waitForFunction('window.__g', null, { timeout: 120000 });
      await p.waitForTimeout(2000);
      const r = await p.evaluate(() => {
        window.__hold = 1;
        const s = __g.sim, P = s.m.player, miss = []; s.money = 60000;
        const run = n => { for (let i = 0; i < n && !s.ended; i++) s.step(.04); };
        if (s.op) {   // the operation: no base; every package is sent once, through the panel's own code
          const O = s.op, at = k => s.ents.find(e => e.k === k && !e.dead); O.b2 = 1; O.dead.esam = 1; O.order(O.crew(), 0, 0, at('cache'));
          for (const k of ['f35', 'f15', 'lrm', 'b2', 'tanker', 'hermes', 'team', 'cache', 'charge', 'cyber', 'sat', 'shield']) { O.pts = 40; const T = k === 'b2' ? at('ebunker') : ['f35', 'lrm'].includes(k) ? at('esam') : ['f15', 'charge', 'cyber'].includes(k) ? at('tunnel') : null, p = T ? [T.x, T.z] : k === 'team' ? [30, 150] : k === 'cache' ? [26, 90] : [60, 60], no = O.send(k, p[0], p[1]); if (no) miss.push(k + ': ' + no); run(75); }
          run(1500); const nan = s.ents.filter(e => !Number.isFinite(e.x + e.z + e.y + e.hp)).length; window.__hold = 0; return { t: Math.round(s.t), ents: s.ents.length, earned: 1, inter: O.inter, home: Math.round(O.home), ended: s.ended, miss, nan, cards: document.querySelectorAll('.cards button:not([hidden])').length };
        }
        const en = (b, k, n) => { const e = s.mine(b)[0]; if (!e) return miss.push('no ' + b); while (n--) s.enqueue(e, k); };
        const F = s.m.fields?.[0]; const put = k => { if (F && k === 'airbase' && !s.place(k, F[0], F[1])) return; for (let i = 0; i < 90; i++) { const a = i * 2.4, d = 15 + i * .6, x = P[0] + Math.cos(a) * d, z = P[1] + Math.sin(a) * d; if (F && k !== 'airbase' && Math.abs(x - F[0]) < 19 && Math.abs(z - F[1]) < 15) continue; if (!s.place(k, x, z)) return; } miss.push(k); };
        for (const st of [['power'], ['supply', 'barracks', 'irondome'], ['factory', 'tower', 'power']]) { st.forEach(put); run(900); }
        // the airbase needs the most room and lies far out: as a player would, take the free site farthest from the enemy
        { let at = null, far = -1; if (!F) for (let x = P[0] - 60; x <= P[0] + 60; x += 4) for (let z = P[1] - 60; z <= P[1] + 60; z += 4) { const q = s.snap('airbase', x, z); if (s.canPlace('airbase', q[0], q[1])) continue; let m = 999; for (const e of s.ents) if (e.team === 1) m = Math.min(m, Math.hypot(e.x - q[0], e.z - q[1])); if (m > far) { far = m; at = q; } }
          if (at) { if (s.place('airbase', at[0], at[1])) miss.push('airbase'); } else put('airbase'); }
        put('irondome'); run(900);
        let site0 = s.ents.find(e => e.k === 'airbase'), again = 0; if (site0) site0 = [site0.x, site0.z];
        const lost = () => !s.ents.some(e => e.k === 'airbase' && !e.dead);
        for (let i = 0; i < 110 && !s.mine('airbase').length; i++) { if (lost() && again < 3 && i % 10 === 9) { again++; if (!site0 || s.place('airbase', site0[0], site0[1])) put('airbase'); } run(25); } // a wave may raze the bare site: build it again
        en('factory', 'merkava', 4); en('barracks', 'rifle', 3); en('airbase', 'f15', 2); run(1200);
        const nan = s.ents.filter(e => !Number.isFinite(e.x + e.z + (e.y || 0) + e.hp)).length;
        __g.goal.d = 60; window.__hold = 0;
        const site = s.ents.find(e => e.k === 'airbase');
        if (!s.mine('airbase').length) miss.push('airbase site: ' + (site ? 'built ' + site.built : 'none'));
        return { t: Math.round(s.t), ents: s.ents.length, earned: s.stats.earned, inter: s.stats.inter, ended: s.ended, miss, nan };
      });
      await p.waitForTimeout(3000);
      if (shots) await p.screenshot({ path: path.join(shots, id + '.png'), timeout: 240000 });
      if (r.nan) errs.add(r.nan + ' entities with NaN');
      if (r.miss.length) errs.add('could not build: ' + r.miss);
      if (!r.earned) errs.add('no income');
      console.log(errs.size ? 'FAIL' : 'ok  ', id, JSON.stringify(r));
    } catch (e) { errs.add('test: ' + e.message.slice(0, 300)); console.log('FAIL', id); }
    if (errs.size) { bad++; console.log([...errs].slice(0, 8).map(x => '   ' + x).join('\n')); }
    await p.close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
