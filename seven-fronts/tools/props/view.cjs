// node tools/view.cjs <out.png> <cw> <ch> <cols> <file[:label]> ...     renders raw downloaded models (2 views each) for visual review
const { chromium } = require('/opt/node-tools/node_modules/playwright'); const esbuild = require('/home/user/-/seven-fronts/node_modules/esbuild'); const path = require('path'); const fs = require('fs');
(async () => {
  const [out, cw, ch, cols, ...files] = process.argv.slice(2); const DIR = path.join(__dirname, '..', 'out'); fs.mkdirSync(DIR, { recursive: true });
  await esbuild.build({ entryPoints: [path.join(__dirname, 'viewpage.js')], bundle: true, outfile: path.join(DIR, 'viewbundle.js'), format: 'iife', nodePaths: ['/home/user/-/seven-fronts/node_modules'], logLevel: 'error' });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(); p.on('console', m => { const t = m.text(); if (!/GPU stall|WebGL-|swiftshader/i.test(t)) console.log('PAGE', t.slice(0, 300)); }); p.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 300)));
  const map = new Map();
  await p.route('http://local/**', r => { const u = new URL(r.request().url()), k = decodeURIComponent(u.pathname.slice(1)); if (k === 'index.html') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body><script src="/viewbundle.js"></script></body></html>' }); if (k === 'viewbundle.js') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(DIR, 'viewbundle.js')) }); const f = map.get(k); if (f && fs.existsSync(f)) return r.fulfill({ body: fs.readFileSync(f), contentType: 'application/octet-stream' }); const m2 = k.match(/^m(\d+)\/(.*)$/); if (m2) { const base = path.dirname(map.get('m' + m2[1] + '/' + path.basename(map.get('base' + m2[1])))); const tgt = path.resolve(base, m2[2]); if (tgt.startsWith(base + path.sep) && fs.existsSync(tgt)) return r.fulfill({ body: fs.readFileSync(tgt), contentType: 'application/octet-stream' }); } return r.fulfill({ status: 404, body: '' }); });
  const items = files.map((f, i) => { const [file, label, only] = f.split(':'); const abs = path.resolve(file); map.set('base' + i, abs); map.set('m' + i + '/' + path.basename(abs), abs); return { url: 'http://local/m' + i + '/' + encodeURIComponent(path.basename(abs)), name: label || path.basename(path.dirname(abs)), only: only || null }; });
  await p.goto('http://local/index.html'); await p.waitForFunction('window.shoot');
  const views = process.env.VIEWS ? JSON.parse(process.env.VIEWS) : [[35, 28], [215, 18]];
  const info = await p.evaluate(([items, cw, ch, cols, views]) => window.shoot(items, cw, ch, cols, views), [items, +cw, +ch, +cols, views]);
  await p.locator('canvas').screenshot({ path: out }); console.log(out); for (const i of info) console.log(JSON.stringify(i)); await b.close();
})();
