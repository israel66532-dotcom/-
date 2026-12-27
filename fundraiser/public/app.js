{
const $ = id => document.getElementById(id);
const nis = n => `${Number(n).toLocaleString('he-IL')} ₪`;
const digits = v => { const s = String(v).replace(/[\s,₪]/g, ''); return /^\d{1,9}(\.0{1,2})?$/.test(s) ? Number(s) : 0; };
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const api = window.AVITA_API ?? (async (path, body) => {
  const r = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    .catch(() => { throw new Error('אין חיבור לשרת. בדקו את הרשת ונסו שוב'); });
  const j = await r.json().catch(() => ({ error: 'השרת החזיר תשובה לא תקינה' }));
  if (!r.ok) throw Object.assign(new Error(j.error), { field: j.field });
  return j;
});
const slug = /^\/a\/([\w-]+)$/.exec(location.pathname)?.[1] ?? '';
const thanksToken = /^\/thanks\/([\w-]+)$/.exec(location.pathname)?.[1];
let C, me, pick = 0, token = '', shown = 0, ambSig = '';

// The night sky over Abraham's tent: a jittered grid of stars, lit from the horizon up.
const NS = 'http://www.w3.org/2000/svg';
const shape = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
const rnd = i => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const star = (x, y, r, turn) => 'M' + Array.from({ length: 10 }, (_, k) => {
  const a = turn + k * Math.PI / 5, d = k % 2 ? r * .46 : r; return `${(x + d * Math.sin(a)).toFixed(1)} ${(y - d * Math.cos(a)).toFixed(1)}`;
}).join('L') + 'Z';
const STARS = [];
for (let row = 0, i = 0; row < 11; row++) for (let col = 0; col < 16; col++, i++) {
  const x = 20 + col * 32 + (row % 2) * 14 - 7 + rnd(i) * 13 - 6, y = 16 + row * 31 + rnd(i + 500) * 13 - 6;
  if (Math.abs(x - 260) < 172 - Math.max(0, 300 - y) * 1.7 && y > 208) continue; // behind the tent
  STARS.push([x, y, 7.5 + rnd(i + 900) * 4.5, rnd(i + 300)]);
}
STARS.sort((a, b) => b[1] - a[1]);
const dots = STARS.map(([x, y, r, t]) => shape('path', { d: star(x, y, r, t), class: 's' }));
$('stars').append(...dots);

const matchOf = amount => {
  const room = C.matchCap > 0 ? Math.max(0, C.matchCap - C.matched) : Infinity;
  return Math.min(Math.round(amount * (C.matchFactor - 1)), room);
};
const total = () => C.donated + C.matched;
const goal = () => C.bonusGoal > C.goal && total() >= C.goal ? C.bonusGoal : C.goal;

function drawSky() {
  const per = goal() / dots.length, full = Math.min(dots.length, total() ? Math.max(1, Math.round(total() / per)) : 0);
  const share = total() ? C.matched / total() : 0;
  const add = pick ? Math.max(1, Math.round((pick + matchOf(pick)) / per)) : 0;
  let acc = 0;
  dots.forEach((d, i) => {
    let c = 's';
    if (i < full) { acc += share; c += ' on'; if (acc >= 1) { acc--; c += ' m'; } } else if (i < full + add) c += ' new';
    d.setAttribute('class', c);
  });
  $('skyT').textContent = `גויסו ${nis(total())} מתוך ${nis(goal())}, ${Math.floor(total() / goal() * 100)} אחוז`;
}
const ended = () => C.endsAt && Date.parse(C.endsAt) < Date.now();

function facts() {
  const list = [[`${Math.floor(total() / goal() * 100)}%`, goal() === C.goal ? 'מהיעד' : 'מיעד הבונוס'], [C.donors.toLocaleString('he-IL'), 'תרומות']];
  if (C.endsAt) {
    const left = Date.parse(C.endsAt) - Date.now(), h = Math.floor(left / 36e5);
    list.push(left <= 0 ? ['הסתיים', 'הקמפיין'] : h >= 48 ? [Math.floor(h / 24), 'ימים נותרו'] : [`${h}:${String(Math.floor(left / 6e4) % 60).padStart(2, '0')}`, 'שעות נותרו']);
  }
  $('facts').replaceChildren(...list.map(([v, k]) => { const d = el('div'); d.append(el('dt', '', k), el('dd', '', v)); return d; }));
}
function choose(amount) {
  pick = amount;
  for (const b of $('quick').children) b.setAttribute('aria-pressed', Number(b.dataset.v) === amount);
  const m = amount ? matchOf(amount) : 0;
  $('hint').textContent = amount ? (m ? `עם ההכפלה: ${nis(amount + m)} לקמפיין` : 'הכוכבים הצהובים הם התרומה שלכם') : 'בחרו סכום וראו כמה כוכבים הוא מדליק';
  $('heroCta').textContent = ended() ? 'הקמפיין הסתיים' : amount ? `לתרום ${nis(amount)}` : 'לתרומה';
  drawSky();
}
function video(url) {
  const box = $('video'); let src = '';
  try {
    const u = new URL(url, location.origin);
    if (/(^|\.)youtube\.com$|^youtu\.be$/.test(u.hostname)) {
      const id = u.searchParams.get('v') ?? u.pathname.split('/').filter(Boolean).at(-1);
      if (/^[\w-]{6,20}$/.test(id)) src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
    } else if (/(^|\.)vimeo\.com$/.test(u.hostname)) src = `https://player.vimeo.com/video/${/\d+/.exec(u.pathname)[0]}?autoplay=1`;
  } catch { /* shown as missing */ }
  const tri = '<svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="42" fill="#ffcf4a"/><path d="M34 26l26 16-26 16z" fill="#0d3559"/></svg>';
  if (url?.startsWith('/media/')) { const v = el('video'); Object.assign(v, { src: url, controls: true, preload: 'metadata', playsInline: true }); box.replaceChildren(v); }
  else if (src) {
    const b = el('button', 'play'); b.type = 'button'; b.innerHTML = tri; b.append('לצפייה בסרטון');
    b.onclick = () => { const f = el('iframe'); Object.assign(f, { src, title: 'סרטון הקמפיין', allow: 'autoplay; fullscreen; picture-in-picture' }); box.replaceChildren(f); f.focus(); };
    box.replaceChildren(b);
  } else { const w = el('div', 'wait'); w.innerHTML = tri; w.append(el('p', '', 'כאן יופיע סרטון הקמפיין')); box.replaceChildren(w); }
}

const contact = (href, txt) => { const a = el('a', '', txt); a.href = href; a.dir = 'ltr'; return a; };

// Everything that can change while the page is open: runs on load and on every refresh.
function live() {
  me = C.ambassadors.find(a => a.slug === slug);
  $('via').hidden = !me; if (me) $('via').textContent = `הדף של ${me.name}: ${nis(me.raised)} מתוך ${nis(me.goal)}`;
  $('raised').textContent = nis(total()); $('ofGoal').textContent = goal() === C.goal ? `גויסו מתוך ${nis(goal())}` : `היעד הושלם! ממשיכים אל ${nis(goal())}`;
  $('match').hidden = !(C.matchFactor > 1 && matchOf(1000) > 0);
  $('match').textContent = `כל תרומה מוכפלת פי ${C.matchFactor}${C.matchBy ? ` בזכות ${C.matchBy}` : ''}${C.matchCap ? `, עד ${nis(C.matchCap)}` : ''}`;
  const sig = JSON.stringify(C.ambassadors); // rebuilding would drop keyboard focus
  if (sig !== ambSig) $('ambs').replaceChildren(...C.ambassadors.map(a => {
    const li = el('li'), link = el('a'), bar = el('div', 'bar'), i = el('i'); link.href = `/a/${a.slug}`;
    i.style.width = `${Math.min(100, a.raised / a.goal * 100)}%`; bar.append(i);
    link.append(el('h3', '', a.name), el('p', '', a.message), bar, el('p', 'n', `${nis(a.raised)} מתוך ${nis(a.goal)}, ${a.donors} תרומות`)); li.append(link); return li;
  }));
  ambSig = sig;
  for (const b of document.querySelectorAll('[data-give], #levels button')) b.disabled = !!ended();
  facts(); choose(pick);
}
function render() {
  me = C.ambassadors.find(a => a.slug === slug);
  document.title = `${C.title} | ${C.orgName}`;
  $('demo').hidden = !C.demo;
  $('org').textContent = C.orgName; $('title').textContent = C.title; $('sub').textContent = C.subtitle; $('storyText').textContent = C.story;
  $('quick').replaceChildren(...C.levels.slice(0, 4).map(l => { const b = el('button', '', nis(l.amount)); b.type = 'button'; b.dataset.v = l.amount; b.onclick = () => choose(pick === l.amount ? 0 : l.amount); return b; }));
  $('levels').replaceChildren(...C.levels.map(l => { const li = el('li'), b = el('button'); b.type = 'button'; b.append(el('b', '', nis(l.amount)), el('span', '', l.label)); b.onclick = () => { choose(l.amount); openForm(); }; li.append(b); return li; }));
  $('ambassadors').hidden = $('navAmb').hidden = $('viaF').hidden = !C.ambassadors.length;
  $('ambassador').replaceChildren(new Option('בלי שגריר', ''), ...C.ambassadors.map(a => new Option(a.name, a.slug))); $('ambassador').value = me?.slug ?? '';
  $('tax').hidden = $('box46').hidden = !C.has46;
  $('footOrg').textContent = C.orgName + (C.orgNumber ? `, עמותה רשומה מס׳ ${C.orgNumber}` : '');
  $('footContact').replaceChildren(...(C.contactPhone ? [contact(`tel:${C.contactPhone.replace(/[^\d+]/g, '')}`, C.contactPhone)] : []), ...(C.contactEmail ? [contact(`mailto:${C.contactEmail}`, C.contactEmail)] : []));
  video(C.video); live();
}

const ago = iso => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 6e4)), f = new Intl.RelativeTimeFormat('he', { numeric: 'auto' }); return m < 60 ? f.format(-m, 'minute') : m < 1440 ? f.format(-Math.round(m / 60), 'hour') : f.format(-Math.round(m / 1440), 'day'); };
let wallRun = 0;
async function wall(reset) {
  const run = ++wallRun; if (reset) shown = 0;
  try {
    const r = await api(`/api/donors?${new URLSearchParams({ sort: $('sort').value, q: $('q').value.trim(), ambassador: me?.slug ?? '', offset: shown })}`);
    if (run !== wallRun) return;
    const items = r.items.map(d => {
      const li = el('li'); li.append(el('b', '', d.name || 'תורם אנונימי'), el('span', 'a', nis(d.amount)));
      if (d.dedication) li.append(el('p', '', d.dedication));
      li.append(el('p', 'meta', ago(d.at) + (d.via ? `, דרך ${d.via}` : ''))); return li;
    });
    reset ? $('wall').replaceChildren(...items) : $('wall').append(...items);
    shown += items.length; $('more').hidden = shown >= r.total;
    $('empty').hidden = r.total > 0; $('empty').textContent = $('q').value.trim() ? 'לא נמצאו תורמים בשם הזה. נסו חלק מהשם.' : 'עוד אין תרומות. הכוכב הראשון מחכה לכם.';
  } catch (e) { if (run === wallRun) { $('empty').hidden = false; $('empty').textContent = e.message; } }
}

const dlg = $('dlg');
const view = id => { for (const v of ['form', 'pay', 'thanks']) $(v).hidden = v !== id; dlg.scrollTop = 0; dlg.setAttribute('aria-labelledby', { form: 'dlgH', pay: 'payT', thanks: 'thH' }[id]); if (id !== 'form') $(id).querySelector('h2').focus(); };
function openForm() { if (ended()) return; if (pick) $('monthly').value = pick; if (!dlg.open) dlg.showModal(); view('form'); sums(); $('monthly').focus(); }
const months = () => $('freqMonth').checked ? Number($('months').value) : 1;
function sums() {
  const n = months(), a = digits($('monthly').value), m = matchOf(a * n);
  $('monthsF').hidden = n === 1; $('amtL').textContent = n === 1 ? 'סכום' : 'סכום לחודש';
  $('total').textContent = !a ? '' : (n > 1 ? `${nis(a)} × ${n} חודשים = ${nis(a * n)}` : `לתשלום: ${nis(a)}`) + (m ? `. עם ההכפלה: ${nis(a * n + m)}` : '');
  $('idF').hidden = !$('wants46').checked; $('idL').textContent = $('idType').value === 'person' ? 'מספר תעודת זהות' : 'מספר תאגיד';
  $('publicName').disabled = $('anonymous').checked;
}
function fail(field, msg) {
  const e = $(`${field}-e`), i = $(field);
  if (!e) { $('form-e').textContent = msg; return; }
  e.textContent = msg; i.setAttribute('aria-invalid', 'true'); i.setAttribute('aria-describedby', e.id); i.focus();
}
$('form').oninput = e => { const x = $(`${e.target.id}-e`); if (x) { x.textContent = ''; e.target.removeAttribute('aria-invalid'); } sums(); };
$('form').onsubmit = async e => {
  e.preventDefault();
  for (const x of $('form').querySelectorAll('.err')) x.textContent = '';
  for (const x of $('form').querySelectorAll('[aria-invalid]')) x.removeAttribute('aria-invalid');
  if (!digits($('monthly').value)) return fail('monthly', 'כתבו סכום בשקלים שלמים');
  if (!$('terms').checked) return fail('terms', 'צריך לאשר את התקנון ומדיניות הפרטיות');
  const v = id => $(id).value, b = $('submit'); b.disabled = true;
  try {
    const r = await api('/api/donations', { monthly: digits(v('monthly')), months: months(), name: v('name'), email: v('email'), phone: v('phone'), wants46: C.has46 && $('wants46').checked,
      idType: v('idType'), idNumber: v('idNumber'), publicName: v('publicName'), anonymous: $('anonymous').checked, dedication: v('dedication'), ambassador: v('ambassador'), terms: true });
    token = r.token;
    if (r.redirect) { location.href = r.redirect; return; }
    $('payT').textContent = `${nis(digits(v('monthly')) * months())} בסך הכול`; $('pay-e').textContent = ''; view('pay');
  } catch (err) { fail(err.field, err.message); }
  b.disabled = false;
};
function thank(d) {
  const paid = d.status === 'paid';
  $('thH').textContent = paid ? 'תודה. השמיים שלנו מוארים יותר.' : d.status === 'pending' ? 'ממתינים לאישור מחברת הסליקה' : d.status === 'refunded' ? 'התרומה בוטלה' : 'התשלום לא הושלם';
  $('thP').textContent = paid ? `${d.name}, קיבלנו את תרומתך על סך ${nis(d.amount)}${d.months > 1 ? ` (${nis(d.monthly)} לחודש, ${d.months} חודשים)` : ''}.${d.matched ? ` עם ההכפלה נוספו לקמפיין ${nis(d.amount + d.matched)}.` : ''}`
    : d.status === 'pending' ? 'זה לוקח בדרך כלל כמה שניות. הדף יתעדכן לבד.' : d.status === 'refunded' ? 'לשאלות אפשר לפנות אלינו.' : 'לא נרשמה תרומה. אפשר לסגור ולנסות שוב.';
  const r = $('thR'); r.replaceChildren(); $('thShare').hidden = !paid;
  if (paid) {
    if (d.demo) r.textContent = 'זו תרומת הדגמה: לא היה חיוב ולא תופק קבלה.';
    else if (d.receiptNo) { r.textContent = `קבלה מספר ${d.receiptNo}${d.allocationNo ? `, מספר הקצאה ${d.allocationNo}` : ''}. `; if (/^https:\/\//.test(d.receiptUrl)) { const a = el('a', '', 'להורדת הקבלה'); a.href = d.receiptUrl; r.append(a); } }
    else r.textContent = 'זהו אישור על התרומה ולא קבלה. הקבלה הרשמית תישלח בנפרד, ותופיע גם בדף הזה.';
  }
  if (!dlg.open) dlg.showModal(); view('thanks');
}
$('payOk').onclick = async () => {
  $('payOk').disabled = true;
  try { const d = await api(`/api/demo-pay/${token}`, {}); pick = 0; $('form').reset(); C = await api('/api/campaign'); render(); wall(true); thank(d); } catch (e) { $('pay-e').textContent = e.message; }
  $('payOk').disabled = false;
};
const link = () => location.origin + (me ? `/a/${me.slug}` : '/');
const wa = () => window.open(`https://wa.me/?text=${encodeURIComponent(`${C.title}\n${link()}`)}`, '_blank', 'noopener');
$('wa').onclick = wa; $('thShare').onclick = wa;
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(link()); $('copied').textContent = 'הקישור הועתק'; } catch { $('copied').textContent = link(); } };
for (const b of document.querySelectorAll('[data-give]')) b.onclick = openForm;
$('x').onclick = () => dlg.close();
$('more').onclick = () => wall(false); $('sort').onchange = () => wall(true);
let qt; $('q').oninput = () => { clearTimeout(qt); qt = setTimeout(() => wall(true), 250); };
const calc = () => { const a = digits($('calcIn').value); $('calcOut').textContent = a > 207 ? `עד ${nis(Math.round(a * .35))} בחזרה` : 'מתחת לסף, אין זיכוי'; }; $('calcIn').oninput = calc; calc();
new IntersectionObserver(([x]) => $('stick').classList.toggle('show', !x.isIntersecting)).observe($('heroCta'));

async function refresh() { try { C = await api('/api/campaign'); live(); } catch { /* next round */ } }
async function start() {
  try { C = await api('/api/campaign'); } catch (e) { $('title').textContent = 'הדף לא נטען'; $('sub').textContent = e.message; return; }
  render(); wall(true);
  setInterval(() => { if (!document.hidden) refresh(); }, 30000);
  let last;
  if (thanksToken) for (let i = 0; i < 20; i++) {
    try { const d = await api(`/api/donations/${thanksToken}`); if (i && !dlg.open) break; if (d.status !== last) thank(d); last = d.status; if (d.status !== 'pending') { refresh(); break; } } catch (e) { $('hint').textContent = e.message; break; }
    await new Promise(r => setTimeout(r, 3000));
  }
}
addEventListener('pageshow', e => { if (e.persisted) $('submit').disabled = false; });
start();
}
