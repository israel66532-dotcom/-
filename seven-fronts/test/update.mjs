// The updates from inside the game: what is fetched, what is refused, and the way back from a version that does not start.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
const { updater, readManifest, newer } = createRequire(import.meta.url)('../electron/update.cjs');
let bad = 0; const ok = (c, n) => { console.log(c ? 'ok  ' : 'FAIL', n); if (!c) bad++; };
const sum = b => crypto.createHash('sha256').update(b).digest('hex'), A = crypto.randomBytes(90000), B = crypto.randomBytes(50001), all = Buffer.concat([A, B]);
const man = (version = '0.9.7', o = {}) => ({ version, sha256: sum(all), parts: [{ name: version + '.1', size: A.length }, { name: version + '.2', size: B.length }], notes: ['x'], ...o });
let net = {}; const fetch = async u => { const b = net[u.replace('u/', '')]; return b === undefined ? new Response('', { status: 404 }) : new Response(b); };
const mk = (dir, current = '0.9.6') => updater({ fs, dir, url: 'u/', current, fetch }), tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sf-upd-'));
const serve = (m, a = A, b = B) => { net = { 'latest.json': JSON.stringify(m), [m.version + '.1']: a, [m.version + '.2']: b }; };
const fails = async p => { try { await p; return false; } catch { return true; } };
ok(newer('0.10.0', '0.9.9') && !newer('0.9.6', '0.9.6') && !newer('0.9.5', '0.9.6'), 'versions are compared by number');
for (const [n, m] of [['no object', null], ['version', man('../x')], ['sum', man('1.0.0', { sha256: 'z' })], ['name with a path', man('1.0.0', { parts: [{ name: '../../a', size: 5 }] })], ['name of dots', man('1.0.0', { parts: [{ name: '..', size: 5 }] })], ['size', man('1.0.0', { parts: [{ name: 'a', size: 7e8 }] })], ['no parts', man('1.0.0', { parts: [] })]]) ok(readManifest(m) === null, 'refused: ' + n);
{ const d = tmp(); serve(man('0.9.6')); ok(await mk(d).check() === null, 'same version: nothing offered'); serve(man('0.9.5')); ok(await mk(d).check() === null, 'older version: nothing offered'); net = {}; ok(await fails(mk(d).check()), 'no list on the net: reported to the caller'); }
{ const d = tmp(); serve(man()); let u = mk(d), k = 0; ok((await u.check()).version === '0.9.7', 'newer version offered'); await u.fetch(x => { k = x; }); ok(k === 1, 'progress reaches the end');
  u = mk(d); const f = u.pick(); ok(f && fs.readFileSync(f).equals(all), 'the next start runs exactly the published file'); ok(await u.check() === null, 'not offered again'); u.good();
  u = mk(d); u.pick(); u.good(); u = mk(d); ok(!!u.pick(), 'still used on later starts');
  serve(man('0.9.8')); u.good(); await u.check(); await u.fetch(() => {}); ok(fs.existsSync(path.join(d, '0.9.7.asar')), 'the running version is kept while it runs'); u = mk(d); ok(/0\.9\.8/.test(u.pick()), 'a second update replaces the first');
  u = mk(d, '0.9.9'); ok(u.pick() === null && !fs.existsSync(path.join(d, '0.9.8.asar')), 'after installing something newer the fetched one is removed'); }
{ const d = tmp(); serve(man(), A, crypto.randomBytes(B.length)); const u = mk(d); await u.check(); ok(await fails(u.fetch(() => {})) && mk(d).pick() === null, 'changed content is refused'); serve(man(), A, B.subarray(9)); await u.check(); ok(await fails(u.fetch(() => {})), 'cut off content is refused'); serve(man(), Buffer.concat([A, A])); await u.check(); ok(await fails(u.fetch(() => {})), 'too long content is refused'); ok(fs.readdirSync(d).length === 0, 'nothing is left behind'); serve(man()); await u.check(); await u.fetch(() => {}); ok(!!mk(d).pick(), 'a new try after failures works'); }
{ const d = tmp(); serve(man()); let u = mk(d); await u.check(); await u.fetch(() => {}); mk(d).pick(); mk(d).pick(); u = mk(d); ok(u.pick() === null && u.running() === '0.9.6', 'twice not started: the installed version runs'); ok(await u.check() === null, 'and the broken one is not offered again'); serve(man('0.9.8')); ok((await u.check()).version === '0.9.8', 'the next one is'); }
{ const d = tmp(); serve(man('1.0.0', { shell: 99 })); const u = mk(d); ok((await u.check()).full && await fails(u.fetch(() => {})), 'a version that needs the installer is not fetched'); }
{ const d = tmp(); serve(man()); let u = mk(d); await u.check(); await u.fetch(() => {}); fs.truncateSync(path.join(d, '0.9.7.asar'), 100); ok(mk(d).pick() === null, 'a damaged file is not run'); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
