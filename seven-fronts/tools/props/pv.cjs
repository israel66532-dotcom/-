// node tools/pv.cjs out.png cw ch cols id,id|all [lod]     views the built parts (dist/)
const { chromium } = require('/opt/node-tools/node_modules/playwright'), es = require('/home/user/-/seven-fronts/node_modules/esbuild'), path = require('path'), fs = require('fs'), D = path.join(__dirname, '..');
(async () => { const [out, cw, ch, cols, ids = 'all', lod = 0] = process.argv.slice(2);
  await es.build({ entryPoints: [__dirname + '/pvpage.js'], bundle: true, outfile: D + '/out/pvb.js', format: 'iife', nodePaths: ['/home/user/-/seven-fronts/node_modules'], logLevel: 'error' });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', String(e).slice(0, 300)));
  await p.route('http://local/**', r => { const k = new URL(r.request().url()).pathname; if (k === '/') return r.fulfill({ contentType: 'text/html', body: '<body><script src="/out/pvb.js"></script>' }); const f = path.join(D, k); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' }); });
  await p.goto('http://local/'); await p.waitForFunction('window.shoot'); const views = process.env.VIEWS ? JSON.parse(process.env.VIEWS) : [[35, 35], [215, 35]];
  console.log((await p.evaluate(a => window.shoot(...a), [ids === 'all' ? [] : ids.split(','), +cw, +ch, +cols, views, +lod])).join('\n')); await p.locator('canvas').screenshot({ path: out }); await b.close(); })();
