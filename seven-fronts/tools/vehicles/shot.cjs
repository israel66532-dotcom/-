// usage: node tools/shot.cjs <glb path> <out.png> [query string extras, e.g. "views=fl,side&cols=2&rows=1&flat=1"]
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const E = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.bin': 'application/octet-stream', '.json': 'application/json' };
(async () => {
  const jobs = []; const a = process.argv.slice(2); for (let i = 0; i + 1 < a.length; i += 3) jobs.push([path.resolve(a[i]), path.resolve(a[i + 1]), a[i + 2] || '']);
  const srv = http.createServer((req, res) => { const u = new URL(req.url, 'http://x'); let p = decodeURIComponent(u.pathname); let f = p.startsWith('/abs/') ? p.slice(4) : path.join(E, 'viewer', p); fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(d); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const port = srv.address().port;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const [glb, out, extra] of jobs) {
    const qs = new URLSearchParams(extra); const W = +(qs.get('w') || 1600), H = +(qs.get('h') || 1000);
    const p = await b.newPage({ viewport: { width: W, height: H } }); const errs = [];
    p.on('pageerror', e => errs.push('PE ' + e.message.slice(0, 300))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
    await p.goto(`http://127.0.0.1:${port}/index.html?model=${encodeURIComponent('/abs' + glb)}&${extra}`);
    await p.waitForFunction('window.__done', null, { timeout: 240000 });
    const info = await p.evaluate(() => ({ err: window.__err, info: window.__info }));
    await p.locator('canvas').screenshot({ path: out });
    console.log(path.basename(out), info.err || JSON.stringify({ tris: info.info.tris, size: info.info.size, min: info.info.min, max: info.info.max, meshes: info.info.meshes }), errs.slice(0, 3).join(' | '));
    if (qs.get('names')) console.log(info.info.names.join('\n'));
    await p.close();
  }
  await b.close(); srv.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
