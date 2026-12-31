// The player's own clips: video files from this computer, kept in the browser's private storage (IndexedDB) and nowhere else. Nothing is uploaded,
// and nothing of it comes with the game. In a battle they are shown in quiet moments as archive, never as an answer to what happens there.
const open = () => new Promise((ok, no) => { const r = indexedDB.open('seven-fronts-own', 1); r.onupgradeneeded = () => r.result.createObjectStore('clips', { keyPath: 'id', autoIncrement: true }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (mode, f) => { const db = await open(); try { return await new Promise((ok, no) => { const t = db.transaction('clips', mode), r = f(t.objectStore('clips')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error || r?.error); }); } finally { db.close(); } };
export const MAX = 300e6;
/** [{ id, n, size, blob }], oldest first */
export const list = () => run('readonly', s => s.getAll()).catch(() => []);
export const remove = id => run('readwrite', s => s.delete(id));
/** Is it a picture with sound this computer can play? Returns its length in seconds, or 0 */
const probe = blob => new Promise(ok => { const v = document.createElement('video'), url = URL.createObjectURL(blob), end = d => { clearTimeout(t); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); ok(d); }, t = setTimeout(() => end(0), 8000); v.preload = 'metadata'; v.muted = true; v.onloadedmetadata = () => end(v.videoWidth ? (Number.isFinite(v.duration) ? v.duration : 60) : 0); v.onerror = () => end(0); v.src = url; });
/** Adds files; returns what could not be added: [[name, reason], ...] */
export async function add(files) {
  const bad = []; for (const f of files) {
    if (f.size > MAX) { bad.push([f.name, 'גדול מדי, עד 300 מגה']); continue; } const len = await probe(f); if (!len) { bad.push([f.name, 'הסרטון לא נפתח. נסה קובץ MP4']); continue; }
    try { await run('readwrite', s => s.add({ n: f.name.replace(/\.[^.]+$/, '').slice(0, 60), size: f.size, len, blob: new Blob([f], { type: f.type }) })); } catch { bad.push([f.name, 'אין מספיק מקום בדיסק']); }
  } return bad;
}
