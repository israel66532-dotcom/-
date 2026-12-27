import crypto from 'node:crypto';

export function makeVault(hexKey) {
  if (!/^[0-9a-f]{64}$/i.test(hexKey || '')) throw new Error('DATA_KEY must be 64 hex characters (openssl rand -hex 32)');
  const key = Buffer.from(hexKey, 'hex');
  return {
    seal(text) {
      if (!text) return null;
      const iv = crypto.randomBytes(12);
      const c = crypto.createCipheriv('aes-256-gcm', key, iv);
      const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
      return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
    },
    open(sealed) {
      if (!sealed) return '';
      const b = Buffer.from(sealed, 'base64');
      const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
      d.setAuthTag(b.subarray(12, 28));
      return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
    },
  };
}

export function samePassword(a, b) {
  const h = s => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
}

// Check digit used for Israeli identity numbers and for company/amuta numbers.
export function validIsraeliId(raw) {
  const s = String(raw ?? '').trim();
  if (!/^\d{5,9}$/.test(s) || /^0+$/.test(s)) return false;
  const sum = [...s.padStart(9, '0')].reduce((t, d, i) => {
    const n = Number(d) * (i % 2 + 1);
    return t + (n > 9 ? n - 9 : n);
  }, 0);
  return sum % 10 === 0;
}

export function limiter(max, windowMs) {
  const hits = new Map();
  return key => {
    const now = Date.now();
    if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
    const h = hits.get(key);
    if (!h || h.until < now) { hits.set(key, { n: 1, until: now + windowMs }); return true; }
    return ++h.n <= max;
  };
}

// Leading = + - @ would run as a formula when the CSV is opened in Excel.
export function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replaceAll('"', '""')}"`;
}
