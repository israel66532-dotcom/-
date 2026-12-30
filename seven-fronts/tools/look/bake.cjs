// usage: node bake.cjs '<json list of configs>'  -> bake/out/<key>/{a,n}<f>.png + meta.json
// Downloaded models are served to the page as static bytes only (page.route), nothing from them is executed.
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const es = require('/home/user/-/seven-fronts/node_modules/esbuild');
const ROOTS = { ph: '/tmp/claude-0/s/259554362446/scratchpad/ph/mod', raw: '/tmp/claude-0/s/259554362446/scratchpad/photo/raw/mod', my: '/tmp/claude-0/s/259554362446/scratchpad/look/raw/mod' };
(async () => {
  const list = JSON.parse(process.argv[2]);
  const b = await es.build({ entryPoints: [__dirname + '/bake-entry.js'], bundle: true, write: false, format: 'iife', nodePaths: ['/home/user/-/seven-fronts/node_modules'], logLevel: 'warning' });
  const js = b.outputFiles[0].text;
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=8192'] });
  const p = await br.newPage({ viewport: { width: 800, height: 800 } }); p.setDefaultTimeout(900000);
  p.on('pageerror', (e) => console.log('PE', (e.stack || e.message).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error') console.log('CE', m.text().slice(0, 200)); });
  // a small server of our own: pictures and buffers over 75 MB do not fit through page.route
  const srv = require('http').createServer((q, r) => {
    const u = new URL(q.url, 'http://x'), parts = decodeURIComponent(u.pathname).split('/').filter(Boolean);
    if (u.pathname === '/index.html') { r.setHeader('content-type', 'text/html'); return r.end('<!doctype html><body><script src="/bake.js"></script></body>'); }
    if (u.pathname === '/bake.js') { r.setHeader('content-type', 'text/javascript'); return r.end(js); }
    if (parts[0] === 'mod' && ROOTS[parts[1]] && parts.slice(2).every((s) => /^[\w.\-]+$/.test(s) && s !== '..')) { const f = path.join(ROOTS[parts[1]], ...parts.slice(2)); if (fs.existsSync(f)) return fs.createReadStream(f).pipe(r); }
    r.statusCode = 404; r.end('no');
  }); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${srv.address().port}`;
  await p.goto(base + '/index.html'); await p.waitForFunction('window.__ready');
  for (const cfg of list) {
    const t = Date.now(); cfg.key2 = cfg.name;
    if (cfg.src) cfg.url = `/mod/${cfg.root || 'ph'}/${cfg.src}/${cfg.src}.gltf`;
    let r; try { r = await p.evaluate((c) => window.__bake(c), cfg); } catch (e) { console.log('FAIL', cfg.name, e.message.slice(0, 300)); continue; }
    const dir = __dirname + '/out/' + cfg.name; fs.mkdirSync(dir, { recursive: true });
    r.frames.forEach((fr, i) => { fs.writeFileSync(`${dir}/a${i}.png`, Buffer.from(fr[0].split(',')[1], 'base64')); fs.writeFileSync(`${dir}/n${i}.png`, Buffer.from(fr[1].split(',')[1], 'base64')); });
    const meta = { name: cfg.name, H: r.H, R: r.R, rh: r.rh, tris: r.tris, elev: cfg.elev || [35, 65], cfg };
    fs.writeFileSync(dir + '/meta.json', JSON.stringify(meta));
    console.log(cfg.name, 'H', r.H.toFixed(2), 'R', r.R.toFixed(2), 'rh', r.rh.toFixed(2), 'tris', r.tris | 0, 'glErr', r.glError, ((Date.now() - t) / 1000).toFixed(1) + 's');
  }
  await br.close(); srv.close();
})().catch((e) => { console.log('ERR', e.message.slice(0, 500)); process.exit(1); });
