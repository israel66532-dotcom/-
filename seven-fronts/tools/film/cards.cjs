// cards.cjs <out dir> <width>: the title cards as transparent pictures (2.39:1), set in the game's own type and with its own crest.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), out = path.resolve(process.argv[2]), W = +process.argv[3] || 640, H = Math.round(W / 2.39 / 2) * 2, root = path.join(__dirname, '../..');
const url = (f, t) => `url(data:${t};base64,${fs.readFileSync(path.join(root, f)).toString('base64')})`, font = (n, f, w) => `@font-face{font-family:${n};font-weight:${w};src:${url(f, 'font/woff2')}}`;
const CARDS = {
  land: '<p class="c">שבע חזיתות. ארץ אחת.</p>', all: '<p class="c">מהאוויר, מהים ומהיבשה.</p>', you: '<p class="c">הפיקוד בידיים שלך.</p>',
  title: '<div class="t"><i></i><h1>שבע חזיתות</h1><p>אסטרטגיה בזמן אמת</p></div>',
};
(async () => {
  fs.mkdirSync(out, { recursive: true }); const b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: H } }), u = W / 100;
  for (const k in CARDS) {
    await p.setContent(`<style>${font('K', 'node_modules/@fontsource/karantina/files/karantina-hebrew-700-normal.woff2', 700)}${font('R', 'node_modules/@fontsource/rubik/files/rubik-hebrew-500-normal.woff2', 500)}
      *{margin:0;box-sizing:border-box}body{direction:rtl;height:${H}px;overflow:hidden}.c{position:absolute;inset-inline:0;bottom:${3.6 * u}px;text-align:center;font:700 ${5.4 * u}px/1 K;letter-spacing:${.12 * u}px;color:#f4e6bd;text-shadow:0 0 ${1.6 * u}px #000c,0 ${.12 * u}px ${.3 * u}px #000}
      .t{height:100%;display:grid;place-content:center;justify-items:center}.t i{display:block;width:${13.5 * u}px;aspect-ratio:1;background:${url('assets/ui/crest.webp', 'image/webp')} center/contain no-repeat;filter:drop-shadow(0 ${.3 * u}px ${1 * u}px #000)}
      h1{font:700 ${15 * u}px/.92 K;color:#efd9a2;text-shadow:0 ${.16 * u}px 0 #6e4f16,0 ${.3 * u}px ${.9 * u}px #000,0 0 ${4 * u}px #000a}.t p{font:500 ${2 * u}px/1.5 R;color:#e9ddba;letter-spacing:${.25 * u}px;text-shadow:0 0 ${u}px #000}</style>${CARDS[k]}`);
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(200); await p.screenshot({ path: `${out}/${k}.png`, omitBackground: true });
  }
  await b.close(); console.log('cards', W, H);
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
