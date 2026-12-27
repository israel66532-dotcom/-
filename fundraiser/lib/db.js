import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';

export const DEFAULTS = {
  orgName: 'אביטה',
  orgNumber: '',
  has46: false,
  contactEmail: '',
  contactPhone: '',
  title: 'שכל ילד יראה ויבין',
  subtitle: 'אביטה מלמדת תורה בתמונות: מצגות, דפי עבודה ומשחקים לפרשה ולחג. כל תרומה מדליקה כוכבים מעל האוהל.',
  story: 'אברהם יצא מהאוהל, הביט למעלה וניסה לספור כוכבים. ילד שרואה את זה בתמונה מבין את הסיפור גם לפני שקרא מילה אחת.\n\nכך אביטה עובדת. לכל שיעור יש מצגת, ואיתה חומרים שאפשר להדפיס: סיכום, דפי עבודה, תפזורות ומשחקים. התכנים נלמדים ב-214 יישובים בישראל וב-104 מדינות.\n\n[להשלים: למה מגייסים עכשיו, על מה יוצא הכסף ומה יקרה כשנגיע ליעד.]',
  goal: 150000,
  bonusGoal: 200000,
  endsAt: '',
  matchFactor: 1,
  matchCap: 0,
  matchBy: '',
  video: '',
  levels: [
    { amount: 180, label: 'שותפות בדף עבודה' },
    { amount: 360, label: 'שותפות במצגת' },
    { amount: 1000, label: 'שותפות בשיעור שלם' },
    { amount: 5000, label: 'שותפות במסלול לימוד' },
  ],
};

export function openStore(file, { demo }) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;
    CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id=1), json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS ambassadors (
      id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
      goal INTEGER NOT NULL, message TEXT NOT NULL DEFAULT '', demo INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS donations (
      id INTEGER PRIMARY KEY, token TEXT UNIQUE NOT NULL, demo INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending','paid','failed','refunded')),
      monthly INTEGER NOT NULL, months INTEGER NOT NULL, amount INTEGER NOT NULL,
      matched INTEGER NOT NULL DEFAULT 0,
      name TEXT NOT NULL, id_type TEXT NOT NULL, id_sealed TEXT, wants46 INTEGER NOT NULL,
      email TEXT NOT NULL, phone TEXT NOT NULL, public_name TEXT NOT NULL,
      dedication TEXT NOT NULL DEFAULT '', hidden INTEGER NOT NULL DEFAULT 0,
      ambassador_id INTEGER REFERENCES ambassadors(id) ON DELETE SET NULL,
      method TEXT NOT NULL, provider_ref TEXT, created_at TEXT NOT NULL, paid_at TEXT,
      receipt_no TEXT NOT NULL DEFAULT '', allocation_no TEXT NOT NULL DEFAULT '', receipt_url TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS charges (
      id INTEGER PRIMARY KEY, donation_id INTEGER NOT NULL REFERENCES donations(id),
      ref TEXT NOT NULL UNIQUE, amount INTEGER NOT NULL, ok INTEGER NOT NULL, at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS chg_don ON charges(donation_id);
    CREATE INDEX IF NOT EXISTS don_paid ON donations(demo, status, paid_at);
  `);
  const D = demo ? 1 : 0;
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);
  const tx = fn => {
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };

  const store = {
    db,
    settings: () => ({ ...DEFAULTS, ...JSON.parse(one('SELECT json FROM settings WHERE id=1')?.json ?? '{}') }),
    saveSettings(patch) {
      const next = { ...store.settings(), ...patch };
      run('INSERT INTO settings VALUES (1,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json', JSON.stringify(next));
      return next;
    },
    // Demo rows and real rows never mix: every read is scoped to the current mode.
    stats: () => ({ ...one(`SELECT COALESCE(SUM(amount),0) donated, COALESCE(SUM(matched),0) matched, COUNT(*) donors
      FROM donations WHERE demo=? AND status='paid'`, D) }),
    ambassadors: () => all(`SELECT a.id, a.slug, a.name, a.goal, a.message,
        COALESCE(SUM(d.amount+d.matched),0) raised, COUNT(d.id) donors
      FROM ambassadors a LEFT JOIN donations d ON d.ambassador_id=a.id AND d.status='paid' AND d.demo=?
      WHERE a.demo IN (0,?) GROUP BY a.id ORDER BY raised DESC, a.id`, D, D),
    donors({ sort = 'new', q = '', ambassador = '', offset = 0, limit = 12 } = {}) {
      const order = { new: 'd.paid_at DESC, d.id DESC', old: 'd.paid_at, d.id', high: 'd.amount DESC, d.id DESC' }[sort] ?? 'd.paid_at DESC, d.id DESC';
      const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
      const where = `d.demo=? AND d.status='paid' AND (?='' OR a.slug=?)
        AND (?='' OR (d.hidden=0 AND (d.public_name LIKE ? ESCAPE '\\' OR d.dedication LIKE ? ESCAPE '\\')))`;
      const args = [D, ambassador, ambassador, q, like, like];
      const from = 'FROM donations d LEFT JOIN ambassadors a ON a.id=d.ambassador_id';
      return {
        total: one(`SELECT COUNT(*) n ${from} WHERE ${where}`, ...args).n,
        items: all(`SELECT CASE WHEN d.hidden THEN '' ELSE d.public_name END name, d.amount, d.matched,
            CASE WHEN d.hidden THEN '' ELSE d.dedication END dedication, d.paid_at at, a.name via
          ${from} WHERE ${where} ORDER BY ${order} LIMIT ? OFFSET ?`, ...args, limit, offset),
      };
    },
    createDonation(d) {
      const token = crypto.randomBytes(24).toString('base64url');
      const amb = d.ambassador ? one('SELECT id FROM ambassadors WHERE slug=? AND demo IN (0,?)', d.ambassador, D)?.id ?? null : null;
      run(`INSERT INTO donations (token,demo,status,monthly,months,amount,name,id_type,id_sealed,wants46,email,phone,
          public_name,dedication,ambassador_id,method,created_at) VALUES (?,?,'pending',?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        token, D, d.monthly, d.months, d.monthly * d.months, d.name, d.idType, d.idSealed, d.wants46 ? 1 : 0,
        d.email, d.phone, d.publicName, d.dedication, amb, d.method, new Date().toISOString());
      return store.byToken(token);
    },
    byToken: t => one('SELECT * FROM donations WHERE token=? AND demo=?', t, D),
    // One call per real charge. The first successful one makes the donation count, for its full
    // pledge; every later one is recorded. A repeated ref changes nothing.
    recordCharge(token, { ref, amount, ok = true, at = new Date().toISOString() }) {
      return tx(() => {
        const d = store.byToken(token);
        if (!d) return d;
        const isNew = run('INSERT OR IGNORE INTO charges (donation_id,ref,amount,ok,at) VALUES (?,?,?,?,?)', d.id, ref, amount, ok ? 1 : 0, at).changes > 0;
        if (!isNew) return d;
        if (!ok) { if (d.status === 'pending') run("UPDATE donations SET status='failed' WHERE id=?", d.id); return store.byToken(token); }
        if (!d || !['pending', 'failed'].includes(d.status)) return d;
        const matched = Math.min(Math.round(d.amount * (store.settings().matchFactor - 1)), store.matchRoom());
        run("UPDATE donations SET status='paid', matched=?, provider_ref=?, paid_at=? WHERE id=?", matched, ref, at, d.id);
        return store.byToken(token);
      });
    },
    matchRoom() { const cap = store.settings().matchCap; return cap > 0 ? Math.max(0, cap - store.stats().matched) : Infinity; },
    markFailed: t => run("UPDATE donations SET status='failed' WHERE token=? AND demo=? AND status='pending'", t, D),
    allDonations: () => all(`SELECT d.*, a.name ambassador,
        (SELECT COALESCE(SUM(c.amount),0) FROM charges c WHERE c.donation_id=d.id AND c.ok=1) collected,
        (SELECT COUNT(*) FROM charges c WHERE c.donation_id=d.id AND c.ok=0) failures
      FROM donations d LEFT JOIN ambassadors a ON a.id=d.ambassador_id
      WHERE d.demo=? AND d.status IN ('paid','refunded') ORDER BY d.paid_at DESC, d.id DESC`, D),
    patchDonation(id, p) {
      const d = one("SELECT * FROM donations WHERE id=? AND demo=? AND status IN ('paid','refunded')", id, D);
      if (!d) return false;
      const n = { ...d, ...p };
      // Its matching may have gone to someone else while it was cancelled.
      if (d.status === 'refunded' && n.status === 'paid') n.matched = Math.min(d.matched, store.matchRoom());
      run('UPDATE donations SET receipt_no=?, allocation_no=?, receipt_url=?, hidden=?, status=?, matched=? WHERE id=?',
        n.receipt_no, n.allocation_no, n.receipt_url, n.hidden ? 1 : 0, n.status, n.matched, id);
      return true;
    },
    // The donor ended a monthly gift early: from now on only what was collected counts.
    stopMonthly(id) {
      return tx(() => {
        const d = one("SELECT * FROM donations WHERE id=? AND demo=? AND status='paid'", id, D);
        const c = one('SELECT COALESCE(SUM(amount),0) sum, COUNT(*) n FROM charges WHERE donation_id=? AND ok=1', id);
        if (!d || !c.n || c.sum >= d.amount) return false;
        run('UPDATE donations SET amount=?, months=?, matched=? WHERE id=?', c.sum, c.n, Math.round(d.matched * c.sum / d.amount), id);
        return true;
      });
    },
    // People who left before paying: keep the row for a late callback, drop who they are.
    purgeUnpaid(days = 7) {
      return run(`UPDATE donations SET name='', email='', phone='', public_name='', dedication='', id_sealed=NULL, wants46=0
        WHERE status IN ('pending','failed') AND name<>'' AND created_at<?`, new Date(Date.now() - days * 864e5).toISOString()).changes;
    },
    // Refuses a DATA_KEY other than the one this database was created with.
    checkKey(vault) {
      const v = one("SELECT v FROM meta WHERE k='keycheck'")?.v;
      if (!v) return void run("INSERT INTO meta VALUES ('keycheck',?)", vault.seal('karimon'));
      try { if (vault.open(v) === 'karimon') return; } catch { /* reported below */ }
      throw new Error('DATA_KEY does not match this database. Restore the original key');
    },
    addAmbassador(a) {
      const slug = crypto.randomBytes(4).toString('hex');
      // Only the sample ambassadors are demo rows, so links handed out early survive going live.
      run('INSERT INTO ambassadors (slug,name,goal,message,demo) VALUES (?,?,?,?,?)', slug, a.name, a.goal, a.message, a.sample ? 1 : 0);
      return slug;
    },
    removeAmbassador: id => run('DELETE FROM ambassadors WHERE id=? AND demo IN (0,?)', id, D).changes > 0,
  };
  if (demo && !one('SELECT 1 FROM donations WHERE demo=1')) seed(store);
  return store;
}

function seed(store) {
  const amb = [['משפחת אדלר', 15000, 'הילדים שלנו לומדים עם אביטה.'], ['צוות כיתה ב׳', 12000, 'עשר מורות, מטרה אחת.'], ['נועם ב׳', 6000, 'מתקשר לכל מי שאני מכיר.']]
    .map(([name, goal, message]) => store.addAmbassador({ name, goal, message, sample: true }));
  const rows = [[5000, 'משפחת כ׳', 'לעילוי נשמת סבא יצחק', 0], [180, 'רבקה ל׳', '', 1], [360, '', '', 2], [1000, 'אבי ומיכל', 'לכבוד הולדת הנכדה', 0],
    [100, 'שירה', '', 2], [12000, 'ידיד אביטה', '', null], [720, 'דניאל ר׳', 'בהצלחה!', 1], [180, '', 'לרפואה שלמה', null], [3600, 'משפחת ש׳', '', 0],
    [50, 'יונתן', 'מדמי הכיס', 2], [1800, 'השכנים מקומה שלוש', '', 1], [360, 'תמר', '', 0], [18000, 'קרן משפחתית', 'מאמינים בכם', null],
    [540, 'הלל ג׳', '', 2], [1000, 'אסתר ו׳', '', 1], [260, 'יוסי', '', null], [2500, 'חברים מהעבודה', '', 0], [180, 'מרים', 'תודה על המצגות', 1]];
  rows.forEach(([amount, publicName, dedication, a], i) => {
    const d = store.createDonation({ monthly: amount, months: 1, name: 'תורם לדוגמה', idType: 'none', idSealed: null, wants46: false,
      email: 'demo@example.com', phone: '', publicName, dedication, ambassador: a === null ? '' : amb[a], method: 'demo' });
    store.recordCharge(d.token, { ref: `seed-${i}`, amount, at: new Date(Date.now() - (i * i * 47 + 9) * 60000).toISOString() });
  });
}
