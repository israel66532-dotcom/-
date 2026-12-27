{
const $ = id => document.getElementById(id);
const nis = n => `${Number(n).toLocaleString('he-IL')} ₪`;
const el = (t, txt, at = {}) => Object.assign(document.createElement(t), txt == null ? {} : { textContent: txt }, at);
const METHODS = { cash: 'מזומן', bank: 'העברה', check: 'צ׳ק', bit: 'ביט', demo: 'הדגמה' };
let O, timer;
const say = (m, bad) => { $('msg').textContent = m; $('msg').className = bad ? 'bad' : ''; clearTimeout(timer); if (!bad) timer = setTimeout(() => { $('msg').textContent = ''; }, 4000); };
async function api(method, path, body) {
  const r = await fetch(`/api/admin/${path}`, { method, ...(body && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) }).catch(() => { throw new Error('אין חיבור לשרת'); });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== 'login') { $('app').hidden = true; $('login').hidden = false; $('password').focus(); }
  if (!r.ok) throw new Error(j.error || 'הפעולה נכשלה');
  return j;
}
const act = async (fn, ok) => { try { await fn(); if (ok) say(ok); return true; } catch (e) { say(e.message, true); return false; } };
const localTime = iso => { if (!iso) return ''; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };

function table() {
  const q = $('filter').value.trim().toLowerCase();
  const list = O.donations.filter(d => (!$('noReceipt').checked || (!d.receipt_no && d.status === 'paid')) && [d.name, d.public_name, d.email, d.phone].join(' ').toLowerCase().includes(q));
  $('rows').replaceChildren(...list.map(d => {
    const tr = el('tr', null, { className: d.status === 'refunded' ? 'off' : '' });
    const td = (...n) => { const c = el('td'); c.append(...n); tr.append(c); return c; };
    td(new Date(d.paid_at).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' }));
    td(d.name, el('br'), el('small', [d.public_name && d.public_name !== d.name ? `בקיר: ${d.public_name}` : d.public_name ? '' : 'אנונימי בקיר', d.wants46 ? 'קבלת 46' : '', d.ambassador].filter(Boolean).join(', ')));
    td(nis(d.amount), el('br'), el('small', d.status === 'refunded' ? 'בוטלה' : [d.months > 1 ? `${nis(d.monthly)} × ${d.months}` : '', d.collected !== d.amount ? `נגבו ${nis(d.collected)}` : '', d.failures ? `${d.failures} חיובים נכשלו` : ''].filter(Boolean).join(', ')));
    td(METHODS[d.method] ?? d.method);
    for (const [k, label] of [['receipt_no', 'מספר קבלה'], ['allocation_no', 'מספר הקצאה'], ['receipt_url', 'קישור לקבלה']]) {
      const i = el('input', null, { value: d[k], ariaLabel: `${label}, ${d.name}`, dir: 'ltr' });
      i.onchange = async () => { if (await act(() => api('PATCH', `donations/${d.id}`, { [k]: i.value }), `${label} נשמר`)) { d[k] = i.value; kpis(); } else i.value = d[k]; }; td(i);
    }
    const hide = el('button', d.hidden ? 'להציג בקיר' : 'להסתיר שם והקדשה', { type: 'button', onclick: () => act(async () => { await api('PATCH', `donations/${d.id}`, { hidden: !d.hidden }); await load(); }, 'עודכן') });
    const paid = d.status === 'paid', undo = el('button', paid ? 'לסמן כבוטלה' : 'להחזיר לפעילה', { type: 'button' });
    undo.onclick = () => { if (paid && undo.dataset.sure !== '1') { undo.dataset.sure = '1'; undo.textContent = 'בטוח? לחצו שוב. הכסף לא מוחזר מכאן'; return; } act(async () => { await api('PATCH', `donations/${d.id}`, { status: paid ? 'refunded' : 'paid' }); await load(); }, 'עודכן'); };
    const cell = td(hide, el('br'), undo);
    if (paid && d.collected < d.amount) {
      const stop = el('button', 'לעצור חיובים עתידיים', { type: 'button' });
      stop.onclick = () => { if (!stop.dataset.sure) { stop.dataset.sure = 1; stop.textContent = 'בטוח? עצרו קודם אצל חברת הסליקה'; return; } act(async () => { await api('POST', `donations/${d.id}/stop`); await load(); }, 'מעכשיו נספר רק מה שנגבה'); };
      cell.append(el('br'), stop);
    }
    return tr;
  }));
  if (!list.length) { const tr = el('tr'); tr.append(el('td', 'אין תרומות להצגה', { colSpan: 8 })); $('rows').append(tr); }
}
function fill() {
  const f = $('settings').elements, s = O.settings;
  for (const k of ['orgName', 'orgNumber', 'contactEmail', 'contactPhone', 'title', 'subtitle', 'story', 'video', 'goal', 'bonusGoal', 'matchFactor', 'matchCap', 'matchBy']) f[k].value = s[k];
  f.has46.checked = s.has46; f.endsAt.value = localTime(s.endsAt); f.levels.value = s.levels.map(l => `${l.amount} ${l.label}`).join('\n');
}
function kpis() {
  const missing = O.donations.filter(d => d.status === 'paid' && !d.receipt_no).length;
  $('kpis').replaceChildren(...[['התחייבויות', nis(O.stats.donated)], ['נגבה בפועל', nis(O.donations.reduce((t, d) => t + (d.status === 'paid' ? d.collected : 0), 0))], ['הוכפל', nis(O.stats.matched)], ['תרומות', O.stats.donors], ['ממתינות לקבלה', missing]].map(([k, v]) => { const d = el('div'); d.append(el('dt', k), el('dd', v)); return d; }));
}
async function load(first) {
  O = await api('GET', 'overview');
  $('login').hidden = true; $('app').hidden = false; $('demo').hidden = !O.demo;
  kpis();
  table();
  $('mAmb').replaceChildren(new Option('בלי', ''), ...O.ambassadors.map(a => new Option(a.name, a.slug)));
  $('ambs').replaceChildren(...O.ambassadors.map(a => {
    const li = el('li'), url = `${O.base}/a/${a.slug}`, copy = el('button', 'העתקת קישור', { type: 'button' }), del = el('button', 'מחיקה', { type: 'button' });
    copy.onclick = () => navigator.clipboard.writeText(url).then(() => say('הקישור הועתק'), () => say(url));
    del.onclick = () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'למחוק? לחצו שוב'; return; } act(async () => { await api('DELETE', `ambassadors/${a.id}`); await load(); }, 'השגריר נמחק. התרומות נשארו בקמפיין'); };
    li.append(el('b', a.name), el('span', `${nis(a.raised)} מתוך ${nis(a.goal)}`), copy, del); return li;
  }));
  if (first) fill();
}
$('login').onsubmit = async e => { e.preventDefault(); $('login-e').textContent = ''; try { await api('POST', 'login', { password: $('password').value }); $('password').value = ''; await load(true); } catch (x) { $('login-e').textContent = x.message; } };
$('logout').onclick = async () => { await act(() => api('POST', 'logout')); location.reload(); };
$('filter').oninput = table; $('noReceipt').onchange = table;
// One request per click, however fast the clicks come.
const once = (f, fn, ok) => { const b = f.querySelector('.cta'); if (b.disabled) return; b.disabled = true; act(fn, ok).finally(() => { b.disabled = false; }); };
const values = f => Object.fromEntries(new FormData(f));
$('manual').onsubmit = e => { e.preventDefault(); const f = e.target, v = values(f);
  if (v.idType !== 'none' && !O.settings.has46) return say('כדי לרשום קבלת 46, סמנו קודם בהגדרות שלעמותה יש אישור', true);
  if (v.idNumber && v.idType === 'none') return say('מילאתם מספר זהות. בחרו גם סוג תורם, או מחקו את המספר', true);
  once(f, async () => { await api('POST', 'donations', { ...v, monthly: Number(v.monthly), wants46: v.idType !== 'none', anonymous: v.anonymous === 'on' }); f.reset(); await load(); }, 'התרומה נרשמה'); };
$('amb').onsubmit = e => { e.preventDefault(); const f = e.target, v = values(f); once(f, async () => { await api('POST', 'ambassadors', { ...v, goal: Number(v.goal) }); f.reset(); await load(); }, 'השגריר נוסף. העתיקו לו את הקישור'); };
$('settings').onsubmit = e => {
  e.preventDefault(); const v = values(e.target);
  const lines = v.levels.split('\n').filter(l => l.trim()), LEVEL = /^\s*([\d,]+)\s+(.+)$/, bad = lines.find(l => !LEVEL.test(l));
  if (bad) return say(`לא נשמר. שורה לא תקינה ברמות התרומה: ${bad}`, true);
  if (lines.length > 8) return say('לא נשמר. אפשר עד 8 רמות תרומה', true);
  const levels = lines.map(l => LEVEL.exec(l)).map(m => ({ amount: Number(m[1].replaceAll(',', '')), label: m[2].trim() }));
  once(e.target, async () => { await api('PUT', 'settings', { ...v, has46: v.has46 === 'on', levels, goal: Number(v.goal), bonusGoal: Number(v.bonusGoal), matchCap: Number(v.matchCap), matchFactor: Number(v.matchFactor), endsAt: v.endsAt ? new Date(v.endsAt).toISOString() : '' }); await load(true); }, 'ההגדרות נשמרו');
};
$('videoFile').onchange = e => {
  const file = e.target.files[0]; if (!file) return;
  const x = new XMLHttpRequest(), p = $('prog'); x.open('PUT', '/api/admin/video'); x.setRequestHeader('content-type', file.type); p.hidden = false;
  x.upload.onprogress = v => { p.value = v.loaded / v.total * 100; };
  x.onloadend = () => { p.hidden = true; e.target.value = ''; let r = {}; try { r = JSON.parse(x.responseText); } catch { /* handled below */ } if (x.status === 201) { $('settings').elements.video.value = r.video; say('הסרטון עלה ומופיע באתר'); } else say(r.error || 'ההעלאה נכשלה. נסו שוב', true); };
  x.send(file);
};
load(true).catch(() => { $('app').hidden = true; $('login').hidden = false; });
}
