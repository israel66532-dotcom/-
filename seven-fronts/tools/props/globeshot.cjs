// node globeshot.cjs <game dir> <out prefix>
const { chromium } = require('/opt/node-tools/node_modules/playwright'); const [dir, out] = process.argv.slice(2);
(async () => { const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => console.log('PAGE', e.stack.slice(0, 400))); p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|Automatic/.test(m.text())) console.log(m.type(), m.text().slice(0, 300)); });
  await p.addInitScript(() => localStorage.setItem('sf-cfg', JSON.stringify({ q: 'low', edge: false, auto: false })));
  await p.goto('file://' + dir + '/index.html'); await p.waitForFunction('window.__ready', null, { timeout: 90000 }); await p.waitForTimeout(2500);
  await p.screenshot({ path: out + '-title.png', timeout: 120000 });
  await p.click('[data-a="camp"]'); await p.waitForTimeout(9000); await p.screenshot({ path: out + '-camp.png', timeout: 120000 });
  await p.mouse.move(450, 330); for (let i = 0; i < 12; i++) { await p.mouse.wheel(0, -240); await p.waitForTimeout(250); } await p.waitForTimeout(2500); await p.screenshot({ path: out + '-close.png', timeout: 120000 });
  console.log('done'); await b.close(); })().catch(e => { console.log(String(e).slice(0, 500)); process.exit(1); });
