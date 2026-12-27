import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createApp } from '../server.js';
import { validIsraeliId, csvCell, makeVault } from '../lib/security.js';
import { getProvider } from '../lib/payments.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'karimon-'));
const PORT = 38471, B = `http://localhost:${PORT}`;
const ENV = { PORT, DATA_DIR: dir, DATA_KEY: 'ab'.repeat(32), ADMIN_PASSWORD: 'correct horse battery' };
let app, cookie = '';
const call = async (method, p, body, headers = {}) => {
  const r = await fetch(B + p, { method, headers: { origin: B, cookie, ...(body && { 'content-type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, h: r.headers };
};
const ID = '123456782', DONOR = '234567899';
const gift = o => ({ monthly: 100, months: 1, name: 'ישראל ישראלי', email: 'a@b.co', terms: true, ...o });
const setup = async patch => { const { j } = await call('GET', '/api/admin/overview'); return call('PUT', '/api/admin/settings', { ...j.settings, ...patch }); };
before(async () => { app = createApp(ENV); await new Promise(r => app.server.listen(PORT, r)); });
after(async () => { app.server.closeAllConnections(); await new Promise(r => app.server.close(r)); fs.rmSync(dir, { recursive: true }); });

test('id check digit, csv and vault', () => {
  assert.ok(validIsraeliId(ID)); assert.ok(!validIsraeliId('123456789')); assert.ok(!validIsraeliId('000000000')); assert.ok(!validIsraeliId('12a456782'));
  assert.equal(csvCell('=1+1'), `"'=1+1"`); assert.equal(csvCell('a"b'), '"a""b"');
  const v = makeVault('cd'.repeat(32)); assert.equal(v.open(v.seal(ID)), ID); assert.throws(() => makeVault('short'));
});
test('refuses unsafe configuration', () => {
  assert.throws(() => getProvider('nope')); assert.throws(() => createApp({ ...ENV, ADMIN_PASSWORD: 'x' })); assert.throws(() => createApp({ ...ENV, BASE_URL: 'http://example.com' }));
});
test('admin needs a session, writes need our origin', async () => {
  assert.equal((await call('GET', '/api/admin/overview')).s, 401); assert.equal((await call('GET', '/api/admin/export.csv')).s, 401);
  assert.equal((await call('POST', '/api/admin/login', { password: 'wrong' })).s, 401);
  assert.equal((await call('POST', '/api/admin/login', { password: ENV.ADMIN_PASSWORD }, { origin: 'https://evil.example' })).s, 403);
  const r = await call('POST', '/api/admin/login', { password: ENV.ADMIN_PASSWORD }); assert.equal(r.s, 200);
  assert.match(r.h.get('set-cookie'), /HttpOnly; SameSite=Strict/); cookie = r.h.get('set-cookie').split(';')[0];
});
test('46 needs an approved organisation and a valid id', async () => {
  assert.equal((await setup({ has46: true, orgNumber: '' })).s, 400);
  assert.equal((await setup({ has46: true, orgNumber: ID })).s, 200);
  const bad = await call('POST', '/api/donations', gift({ wants46: true, idType: 'person', idNumber: '123456789' })); assert.equal(bad.s, 400); assert.equal(bad.j.field, 'idNumber');
});
test('a gift counts only once it is paid, and only once', async () => {
  const before = (await call('GET', '/api/campaign')).j;
  const { j } = await call('POST', '/api/donations', gift({ months: 12, wants46: true, idType: 'person', idNumber: DONOR, anonymous: true }));
  assert.equal((await call('GET', '/api/campaign')).j.donated, before.donated);
  await Promise.all([call('POST', `/api/demo-pay/${j.token}`, {}), call('POST', `/api/demo-pay/${j.token}`, {})]);
  const now = (await call('GET', '/api/campaign')).j; assert.equal(now.donated, before.donated + 1200); assert.equal(now.donors, before.donors + 1);
  const wall = await call('GET', '/api/donors'); assert.equal(wall.j.items[0].name, '');
  assert.doesNotMatch(JSON.stringify([now, wall.j]), /a@b\.co|234567899|ישראל ישראלי/);
  assert.equal((await call('GET', '/api/donors?q=' + encodeURIComponent('ישראל ישראלי'))).j.total, 0);
  const csv = await call('GET', '/api/admin/export.csv'); assert.match(csv.j, /234567899/);
  assert.ok(!fs.readFileSync(path.join(dir, 'fundraiser.db')).includes(DONOR));
});
test('matching stops at its cap', async () => {
  await setup({ matchFactor: 2, matchCap: 150 });
  for (const want of [100, 50, 0]) { const { j } = await call('POST', '/api/donations', gift()); assert.equal((await call('POST', `/api/demo-pay/${j.token}`, {})).j.matched, want); }
  await setup({ matchFactor: 1, matchCap: 0 });
});
test('bad input is refused', async () => {
  for (const g of [{ monthly: 0 }, { monthly: 1.5 }, { monthly: -5 }, { months: 99 }, { name: '' }, { email: 'x' }, { terms: false }]) assert.equal((await call('POST', '/api/donations', gift(g))).s, 400, JSON.stringify(g));
  assert.equal((await setup({ video: 'javascript:alert(1)' })).s, 400);
  assert.equal((await call('GET', '/..%2fserver.js')).s, 404); assert.equal((await call('GET', '/media/..%2ffundraiser.db')).s, 404);
});
test('hidden, refunded, manual and receipt flows', async () => {
  assert.equal((await call('POST', '/api/admin/donations', { monthly: 77, name: 'תורם במזומן', method: 'cash' })).s, 201);
  let d = (await call('GET', '/api/admin/overview')).j.donations.find(x => x.amount === 77); assert.equal(d.id_sealed, undefined);
  assert.equal((await call('PATCH', `/api/admin/donations/${d.id}`, { receipt_no: '1001', allocation_no: 'A1', hidden: true })).s, 200);
  assert.equal((await call('PATCH', `/api/admin/donations/${d.id}`, { receipt_url: 'javascript:1' })).s, 400);
  assert.equal((await call('GET', '/api/donors')).j.items[0].name, '');
  const b = (await call('GET', '/api/campaign')).j.donated; await call('PATCH', `/api/admin/donations/${d.id}`, { status: 'refunded' });
  assert.equal((await call('GET', '/api/campaign')).j.donated, b - 77);
});
test('ambassador pages count their gifts', async () => {
  const { j: { slug } } = await call('POST', '/api/admin/ambassadors', { name: 'דנה', goal: 500 });
  const { j } = await call('POST', '/api/donations', gift({ ambassador: slug })); await call('POST', `/api/demo-pay/${j.token}`, {});
  assert.equal((await call('GET', '/api/campaign')).j.ambassadors.find(a => a.slug === slug).raised, 100); assert.equal((await call('GET', `/a/${slug}`)).s, 200);
});
test('video upload is served with ranges', async () => {
  const up = await fetch(B + '/api/admin/video', { method: 'PUT', headers: { origin: B, cookie, 'content-type': 'video/mp4' }, body: Buffer.from('0123456789') }); assert.equal(up.status, 201);
  const { video } = await up.json(); const r = await fetch(B + video, { headers: { range: 'bytes=2-4' } }); assert.equal(r.status, 206); assert.equal(await r.text(), '234');
});
test('review fixes: long ids, key check, cap after restore, monthly charges, purge', async () => {
  assert.equal((await call('POST', '/api/donations', gift({ wants46: true, idType: 'person', idNumber: ID + '9999' }))).s, 400);
  assert.throws(() => createApp({ ...ENV, DATA_KEY: 'cd'.repeat(32) }), /DATA_KEY/);
  assert.equal(fs.statSync(dir).mode & 0o077, 0); assert.equal(fs.readdirSync(path.join(dir, 'media')).length, 1);
  const { store } = app, base = store.stats().matched, find = async id => (await call('GET', '/api/admin/overview')).j.donations.find(x => x.id === id);
  await setup({ matchFactor: 2, matchCap: base + 100 });
  const pay = async o => { const { j } = await call('POST', '/api/donations', gift(o)); await call('POST', `/api/demo-pay/${j.token}`, {}); return store.byToken(j.token); };
  const a = await pay(); await call('PATCH', `/api/admin/donations/${a.id}`, { status: 'refunded' }); await pay(); await call('PATCH', `/api/admin/donations/${a.id}`, { status: 'paid' });
  assert.equal(store.stats().matched, base + 100); await setup({ matchFactor: 1, matchCap: 0 });
  const m = await pay({ months: 12 });
  store.recordCharge(m.token, { ref: 'R2', amount: 100 }); store.recordCharge(m.token, { ref: 'R2', amount: 100 }); store.recordCharge(m.token, { ref: 'R3', amount: 100, ok: false });
  let d = await find(m.id); assert.deepEqual([d.amount, d.collected, d.failures, d.status], [1200, 200, 1, 'paid']);
  assert.equal((await call('POST', `/api/admin/donations/${m.id}/stop`, {})).s, 200); d = await find(m.id); assert.deepEqual([d.amount, d.months], [200, 2]);
  assert.equal((await call('POST', `/api/admin/donations/${m.id}/stop`, {})).s, 409);
  const { j } = await call('POST', '/api/donations', gift({ wants46: true, idType: 'person', idNumber: DONOR }));
  assert.ok(store.purgeUnpaid(-1) >= 1); assert.equal(store.byToken(j.token).id_sealed, null); assert.equal(store.byToken(m.token).name, 'ישראל ישראלי');
});
test('a finished campaign takes no gifts', async () => { await setup({ endsAt: '2020-01-01T00:00' }); assert.equal((await call('POST', '/api/donations', gift())).s, 409); });
