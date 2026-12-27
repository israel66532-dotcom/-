import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { openStore } from './lib/db.js';
import { getProvider } from './lib/payments.js';
import { makeVault, samePassword, validIsraeliId, limiter, csvCell } from './lib/security.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8' };
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src https://www.youtube-nocookie.com https://player.vimeo.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const VIDEO_MAX = 300 * 1024 * 1024;

class Bad extends Error { constructor(msg, status = 400, field) { super(msg); this.status = status; this.field = field; } }
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, max);
const int = (v, min, max, msg, field) => {
  const n = typeof v === 'string' && v.trim() === '' ? NaN : Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new Bad(msg, 400, field);
  return n;
};
const httpsUrl = v => { const s = text(v, 500); if (s && !(URL.canParse(s) && new URL(s).protocol === 'https:')) throw new Bad('הקישור צריך להתחיל ב-https://'); return s; };

function cleanVideo(v) {
  const s = text(v, 300);
  if (!s || /^\/media\/[a-z0-9-]+\.(mp4|webm)$/.test(s)) return s;
  if (/^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?|shorts\/|embed\/|live\/)|youtu\.be\/)/.test(s) || /^https:\/\/(player\.)?vimeo\.com\/(video\/)?\d+/.test(s)) return s;
  throw new Bad('אפשר להדביק קישור של YouTube או Vimeo, או להעלות קובץ MP4');
}

function cleanSettings(b) {
  const factor = Number(b.matchFactor);
  if (!(factor >= 1 && factor <= 10)) throw new Bad('מכפיל ההכפלה צריך להיות בין 1 ל-10');
  const orgNumber = text(b.orgNumber, 20);
  if (orgNumber && !validIsraeliId(orgNumber)) throw new Bad('מספר העמותה אינו תקין');
  if (b.has46 && !orgNumber) throw new Bad('כדי להציג זיכוי לפי סעיף 46 יש למלא מספר עמותה');
  const endsAt = text(b.endsAt, 30);
  if (endsAt && Number.isNaN(Date.parse(endsAt))) throw new Bad('מועד הסיום אינו תקין');
  const levels = (Array.isArray(b.levels) ? b.levels : []).slice(0, 8)
    .map(l => ({ amount: int(l.amount, 1, 1e6, 'סכום רמת תרומה אינו תקין'), label: text(l.label, 80) }));
  if (!levels.length) throw new Bad('צריך לפחות רמת תרומה אחת');
  const title = text(b.title, 120), orgName = text(b.orgName, 120);
  if (!title || !orgName) throw new Bad('חובה למלא שם עמותה וכותרת');
  return { orgName, orgNumber, has46: b.has46 === true, title, levels, endsAt: endsAt && new Date(endsAt).toISOString(),
    contactEmail: text(b.contactEmail, 120), contactPhone: text(b.contactPhone, 30),
    subtitle: text(b.subtitle, 300), story: text(b.story, 8000), goal: int(b.goal, 1, 1e9, 'היעד אינו תקין'),
    bonusGoal: int(b.bonusGoal || 0, 0, 1e9, 'יעד הבונוס אינו תקין'), matchFactor: factor,
    matchCap: int(b.matchCap || 0, 0, 1e9, 'תקרת ההכפלה אינה תקינה'), matchBy: text(b.matchBy, 120), video: cleanVideo(b.video) };
}

export function createApp(env = process.env) {
  const provider = getProvider(env.PAYMENT_PROVIDER || 'demo');
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters');
  const base = new URL(env.BASE_URL || `http://localhost:${env.PORT || 3000}`);
  const local = ['localhost', '127.0.0.1'].includes(base.hostname);
  if (base.protocol !== 'https:' && !local) throw new Error('BASE_URL must use https');
  const vault = makeVault(env.DATA_KEY);
  const dataDir = path.resolve(env.DATA_DIR || path.join(ROOT, 'data'));
  const media = path.join(dataDir, 'media');
  process.umask(0o077);
  fs.mkdirSync(media, { recursive: true });
  fs.chmodSync(dataDir, 0o700);
  const store = openStore(path.join(dataDir, 'fundraiser.db'), { demo: !!provider.demo });
  store.checkKey(vault);
  store.purgeUnpaid();
  const daily = setInterval(() => store.purgeUnpaid(), 864e5); daily.unref();
  let warned = false;
  const sessions = new Map();
  const tryLogin = limiter(8, 15 * 60000), tryDonate = limiter(200, 10 * 60000);
  const ip = req => (env.TRUST_PROXY === '1' && String(req.headers['x-forwarded-for'] || '').split(',').at(-1).trim()) || req.socket.remoteAddress;

  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
    res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };
  const raw = async (req, max = 64 * 1024) => {
    const chunks = []; let n = 0;
    for await (const c of req) { if ((n += c.length) > max) throw new Bad('הבקשה גדולה מדי', 413); chunks.push(c); }
    return Buffer.concat(chunks);
  };
  const json = async req => {
    if (!String(req.headers['content-type']).startsWith('application/json')) throw new Bad('נדרש JSON', 415);
    let v; try { v = JSON.parse(await raw(req)); } catch (e) { if (e instanceof Bad) throw e; throw new Bad('JSON לא תקין'); }
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Bad('JSON לא תקין');
    return v;
  };
  const sessionId = req => /(?:^|;\s*)sid=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
  const isAdmin = req => (sessions.get(sessionId(req)) ?? 0) > Date.now();
  const cookie = (v, age) => `sid=${v}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${base.protocol === 'https:' ? '; Secure' : ''}`;

  function file(req, res, full, cache) {
    let st; try { st = fs.statSync(full); } catch { throw new Bad('הדף לא נמצא', 404); }
    if (!st.isFile()) throw new Bad('הדף לא נמצא', 404);
    const h = { 'content-type': TYPES[path.extname(full)] || 'application/octet-stream', 'cache-control': cache, 'accept-ranges': 'bytes' };
    let start = 0, end = st.size - 1, status = 200;
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      start = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2]));
      end = m[1] && m[2] ? Math.min(Number(m[2]), end) : end;
      if (start > end) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end(); }
      status = 206; h['content-range'] = `bytes ${start}-${end}/${st.size}`;
    }
    h['content-length'] = st.size ? end - start + 1 : 0;
    res.writeHead(status, h);
    if (req.method === 'HEAD' || !st.size) return res.end();
    pipeline(fs.createReadStream(full, { start, end }), res).catch(() => {});
  }

  function readDonation(b, { manual = false } = {}) {
    const monthly = int(b.monthly, 1, 500000, 'הסכום צריך להיות מספר שלם, 1 ₪ ומעלה', 'monthly');
    const months = manual ? 1 : int(b.months ?? 1, 1, 24, 'מספר החודשים אינו תקין', 'months');
    const name = text(b.name, 100), email = text(b.email, 120), phone = text(b.phone, 30);
    if (name.length < 2) throw new Bad('מלאו שם מלא', 400, 'name');
    if ((!manual || email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Bad('כתובת הדוא״ל אינה תקינה', 400, 'email');
    if (phone && !/^\+?[\d\s()-]{7,20}$/.test(phone)) throw new Bad('מספר הטלפון אינו תקין', 400, 'phone');
    const wants46 = b.wants46 === true && store.settings().has46;
    const idType = wants46 ? b.idType : 'none';
    if (!['person', 'company', 'none'].includes(idType) || (wants46 && idType === 'none')) throw new Bad('בחרו סוג תורם', 400, 'idType');
    const idNumber = text(b.idNumber, 20);
    if (wants46 && !validIsraeliId(idNumber)) throw new Bad('מספר הזהות אינו תקין. בדקו את הספרות', 400, 'idNumber');
    return { monthly, months, name, email, phone, wants46, idType, idSealed: wants46 ? vault.seal(idNumber.padStart(9, '0')) : null,
      publicName: b.anonymous === true ? '' : text(b.publicName, 60) || name, dedication: text(b.dedication, 140), ambassador: text(b.ambassador, 40) };
  }
  const publicView = d => ({ status: d.status, amount: d.amount, monthly: d.monthly, months: d.months, matched: d.matched, name: d.name,
    wants46: !!d.wants46, receiptNo: d.receipt_no, allocationNo: d.allocation_no, receiptUrl: d.receipt_url, demo: !!d.demo });

  const readId = d => { try { return vault.open(d.id_sealed); } catch { console.error(`cannot decrypt id of donation ${d.id}`); return 'לא ניתן לפענוח'; } };

  async function admin(req, res, p) {
    if (!isAdmin(req)) throw new Bad('צריך להתחבר מחדש', 401);
    const M = req.method;
    if (p === 'logout' && M === 'POST') { sessions.delete(sessionId(req)); return send(res, 200, {}, { 'set-cookie': cookie('', 0) }); }
    if (p === 'overview' && M === 'GET') return send(res, 200, { settings: store.settings(), stats: store.stats(), demo: !!provider.demo, base: base.origin,
      ambassadors: store.ambassadors(), donations: store.allDonations().map(({ id_sealed, token, ...d }) => ({ ...d, hasId: !!id_sealed })) });
    if (p === 'settings' && M === 'PUT') return send(res, 200, store.saveSettings(cleanSettings(await json(req))));
    if (p === 'ambassadors' && M === 'POST') {
      const b = await json(req), name = text(b.name, 60);
      if (name.length < 2) throw new Bad('מלאו שם לשגריר');
      return send(res, 201, { slug: store.addAmbassador({ name, goal: int(b.goal, 1, 1e8, 'היעד האישי אינו תקין'), message: text(b.message, 200) }) });
    }
    let m = /^ambassadors\/(\d+)$/.exec(p);
    if (m && M === 'DELETE') { if (!store.removeAmbassador(Number(m[1]))) throw new Bad('השגריר לא נמצא', 404); return send(res, 200, {}); }
    if (p === 'donations' && M === 'POST') {
      const b = await json(req);
      if (!['cash', 'bank', 'check', 'bit'].includes(b.method)) throw new Bad('בחרו אמצעי תשלום');
      const d = store.createDonation({ ...readDonation(b, { manual: true }), method: b.method });
      store.recordCharge(d.token, { ref: `manual-${d.id}`, amount: d.amount });
      return send(res, 201, {});
    }
    m = /^donations\/(\d+)$/.exec(p);
    if (m && M === 'PATCH') {
      const b = await json(req), patch = {};
      if ('receipt_no' in b) patch.receipt_no = text(b.receipt_no, 40);
      if ('allocation_no' in b) patch.allocation_no = text(b.allocation_no, 40);
      if ('receipt_url' in b) patch.receipt_url = httpsUrl(b.receipt_url);
      if ('hidden' in b) patch.hidden = b.hidden === true;
      if ('status' in b) { if (!['paid', 'refunded'].includes(b.status)) throw new Bad('מצב לא תקין'); patch.status = b.status; }
      if (!store.patchDonation(Number(m[1]), patch)) throw new Bad('התרומה לא נמצאה', 404);
      return send(res, 200, {});
    }
    m = /^donations\/(\d+)\/stop$/.exec(p);
    if (m && M === 'POST') { if (!store.stopMonthly(Number(m[1]))) throw new Bad('אין חיובים עתידיים לעצירה', 409); return send(res, 200, {}); }
    if (p === 'video' && M === 'PUT') {
      const ext = { 'video/mp4': 'mp4', 'video/webm': 'webm' }[req.headers['content-type']];
      if (!ext) throw new Bad('אפשר להעלות קובץ MP4 או WebM', 415);
      const name = `video-${crypto.randomBytes(5).toString('hex')}.${ext}`, full = path.join(media, name);
      let n = 0;
      const cap = new Transform({ transform(c, _, cb) { (n += c.length) > VIDEO_MAX ? cb(new Bad('הסרטון גדול מ-300MB', 413)) : cb(null, c); } });
      try { await pipeline(req, cap, fs.createWriteStream(full)); if (!n) throw new Bad('הקובץ ריק'); } catch (e) { fs.rmSync(full, { force: true }); throw e; }
      const old = store.settings().video;
      store.saveSettings({ video: `/media/${name}` });
      if (old.startsWith('/media/')) fs.rmSync(path.join(media, path.basename(old)), { force: true });
      return send(res, 201, { video: `/media/${name}` });
    }
    if (p === 'export.csv' && M === 'GET') {
      const head = ['מספר', 'תאריך', 'מצב', 'שם מלא', 'סוג תורם', 'מספר זהות / תאגיד', 'קבלה לפי 46', 'דוא״ל', 'טלפון', 'חיוב חודשי', 'מספר חיובים', 'סך ההתחייבות', 'נגבה בפועל', 'חיובים שנכשלו', 'הוכפל', 'אמצעי תשלום', 'אסמכתא', 'שגריר', 'הקדשה', 'מספר קבלה', 'מספר הקצאה', 'הדגמה'];
      const rows = store.allDonations().map(d => [d.id, d.paid_at, d.status, d.name, d.id_type, readId(d), d.wants46 ? 'כן' : 'לא', d.email, d.phone,
        d.monthly, d.months, d.amount, d.collected, d.failures, d.matched, d.method, d.provider_ref, d.ambassador, d.dedication, d.receipt_no, d.allocation_no, d.demo ? 'כן' : '']);
      return send(res, 200, '\ufeff' + [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n'),
        { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="donations.csv"' });
    }
    throw new Bad('לא נמצא', 404);
  }

  async function route(req, res) {
    if (!warned && !local && env.TRUST_PROXY !== '1' && req.headers['x-forwarded-for']) { warned = true; console.error('Behind a proxy but TRUST_PROXY is not 1: all visitors share one rate limit'); }
    const url = new URL(req.url, base), M = req.method;
    let p; try { p = decodeURIComponent(url.pathname); } catch { throw new Bad('כתובת לא תקינה'); }

    if (p === '/api/payments/callback' && !provider.demo) {
      const r = await provider.verify({ headers: req.headers, raw: await raw(req), query: url.searchParams });
      const d = store.byToken(r.token);
      if (!d) throw new Bad('לא נמצא', 404);
      if (typeof r.ref !== 'string' || !r.ref) throw new Error('payment provider returned no ref');
      if (r.paid && r.amount !== d.monthly) { console.error(`payment amount mismatch, donation ${d.id}`); throw new Bad('סכום לא תואם', 409); }
      if (r.paid && !d.name) console.error(`late payment for purged donation ${d.id}: get the donor details from the provider`);
      store.recordCharge(r.token, { ref: r.ref, amount: d.monthly, ok: !!r.paid });
      return send(res, 200, { ok: true });
    }
    if (!['GET', 'HEAD'].includes(M) && req.headers.origin !== base.origin) throw new Bad('מקור הבקשה אינו מורשה', 403);

    if (p === '/healthz') return send(res, 200, { ok: true });
    if (p === '/api/campaign' && M === 'GET') return send(res, 200, { ...store.settings(), ...store.stats(), demo: !!provider.demo, now: new Date().toISOString(), ambassadors: store.ambassadors() });
    if (p === '/api/donors' && M === 'GET') {
      const q = url.searchParams;
      return send(res, 200, store.donors({ sort: q.get('sort') || 'new', q: text(q.get('q'), 60), ambassador: text(q.get('ambassador'), 40), offset: Math.min(1e6, Math.max(0, parseInt(q.get('offset')) || 0)) }));
    }
    if (p === '/api/donations' && M === 'POST') {
      const s = store.settings();
      if (s.endsAt && Date.parse(s.endsAt) < Date.now()) throw new Bad('הקמפיין הסתיים', 409);
      const b = await json(req);
      if (b.terms !== true) throw new Bad('צריך לאשר את התקנון ומדיניות הפרטיות', 400, 'terms');
      const gift = readDonation(b);
      if (!tryDonate(ip(req))) throw new Bad('יותר מדי ניסיונות. נסו שוב בעוד כמה דקות', 429);
      const d = store.createDonation({ ...gift, method: provider.name });
      if (provider.demo) return send(res, 201, { token: d.token, demo: true });
      try {
        const { redirect } = await provider.start(d, { done: `${base.origin}/thanks/${d.token}`, callback: `${base.origin}/api/payments/callback` });
        return send(res, 201, { token: d.token, redirect });
      } catch (e) { console.error('payment start failed:', e.message); store.markFailed(d.token); throw new Bad('חברת הסליקה לא הגיבה. לא חויבתם, נסו שוב', 502); }
    }
    let m = /^\/api\/demo-pay\/([\w-]{32})$/.exec(p);
    if (m && M === 'POST' && provider.demo) {
      const d = store.byToken(m[1]);
      if (!d) throw new Bad('התרומה לא נמצאה', 404);
      return send(res, 200, publicView(store.recordCharge(m[1], { ref: `demo-${d.id}`, amount: d.monthly })));
    }
    m = /^\/api\/donations\/([\w-]{32})$/.exec(p);
    if (m && M === 'GET') { const d = store.byToken(m[1]); if (!d) throw new Bad('התרומה לא נמצאה', 404); return send(res, 200, publicView(d)); }

    if (p === '/api/admin/login' && M === 'POST') {
      if (!tryLogin(ip(req))) throw new Bad('יותר מדי ניסיונות. נסו שוב בעוד רבע שעה', 429);
      if (!samePassword((await json(req)).password, env.ADMIN_PASSWORD)) throw new Bad('הסיסמה אינה נכונה', 401);
      const sid = crypto.randomBytes(32).toString('base64url');
      for (const [k, until] of sessions) if (until < Date.now()) sessions.delete(k);
      sessions.set(sid, Date.now() + 8 * 3600e3);
      return send(res, 200, {}, { 'set-cookie': cookie(sid, 8 * 3600) });
    }
    if (p.startsWith('/api/admin/')) return admin(req, res, p.slice(11));
    if (p.startsWith('/api/')) throw new Bad('לא נמצא', 404);

    if (!['GET', 'HEAD'].includes(M)) throw new Bad('לא נתמך', 405);
    if (p === '/' || /^\/(a|thanks)\/[\w-]+$/.test(p)) return file(req, res, path.join(PUBLIC, 'index.html'), 'no-cache');
    if (p === '/admin') return file(req, res, path.join(PUBLIC, 'admin.html'), 'no-cache');
    if (p === '/legal') return file(req, res, path.join(PUBLIC, 'legal.html'), 'no-cache');
    m = /^\/media\/([a-z0-9-]+\.(?:mp4|webm))$/.exec(p);
    if (m) return file(req, res, path.join(media, m[1]), 'public, max-age=86400');
    if (/^\/(fonts\/|img\/)?[\w-]+\.(css|js|woff2|webp|txt|html)$/.test(p)) return file(req, res, path.join(PUBLIC, p), p.endsWith('.woff2') ? 'public, max-age=31536000, immutable' : 'no-cache');
    throw new Bad('הדף לא נמצא', 404);
  }

  const server = http.createServer(async (req, res) => {
    for (const [k, v] of Object.entries({ 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin',
      'permissions-policy': 'camera=(), microphone=(), geolocation=()', ...(base.protocol === 'https:' && { 'strict-transport-security': 'max-age=31536000' }) })) res.setHeader(k, v);
    try { await route(req, res); } catch (e) {
      if (!(e instanceof Bad)) console.error(e);
      if (res.headersSent) return res.destroy();
      send(res, e.status || 500, { error: e instanceof Bad ? e.message : 'משהו השתבש אצלנו. נסו שוב', field: e.field });
    }
  });
  server.requestTimeout = 3600e3; // a 300MB video on a slow line; headersTimeout still guards idle sockets
  server.on('close', () => { clearInterval(daily); store.db.close(); });
  return { server, store };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  createApp().server.listen(port, () => console.log(`http://localhost:${port}`));
}
