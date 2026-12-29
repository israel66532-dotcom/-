// Updates from inside the game. A new version is one file (the game's app.asar): it is fetched in parts, checked against the
// sizes and SHA-256 sums in latest.json, kept in the player's own data folder and used from the next start on.
// The installed files are never touched; a version that does not start twice in a row is dropped and the installed one runs.
const path = require('path'), crypto = require('crypto');
const SHELL = 1; // raised only when the program around the game (Electron, this folder) must be replaced by the installer
const VER = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/, PART = /^[\w.-]{1,60}$/, SHA = /^[0-9a-f]{64}$/, MAX = 6e8;
const newer = (a, b) => { const p = a.split('.').map(Number), q = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (p[i] !== q[i]) return p[i] > q[i]; return false; };

/** Checks what came from the network; anything unexpected is refused. */
function readManifest(m) {
  if (!m || typeof m !== 'object' || !VER.test(m.version) || !SHA.test(m.sha256) || !Array.isArray(m.parts) || !m.parts.length || m.parts.length > 20) return null;
  let size = 0; const parts = [];
  for (const p of m.parts) { if (!p || !PART.test(p.name) || p.name.includes('..') || !Number.isInteger(p.size) || p.size <= 0) return null; size += p.size; parts.push({ name: p.name, size: p.size }); }
  if (size > MAX) return null;
  return { version: m.version, sha256: m.sha256, parts, size, shell: Number.isInteger(m.shell) ? m.shell : 1, notes: (Array.isArray(m.notes) ? m.notes : []).filter(n => typeof n === 'string').slice(0, 6).map(n => n.slice(0, 140)) };
}

/** fs must be the plain one (original-fs): Electron's own treats .asar files as folders. */
function updater({ fs, dir, url, current, fetch, log = () => {} }) {
  const file = v => path.join(dir, v + '.asar'), note = path.join(dir, 'state.json');
  const state = () => { try { const s = JSON.parse(fs.readFileSync(note, 'utf8')); return s && VER.test(s.version) && SHA.test(s.sha256) ? s : null; } catch { return null; } };
  const save = s => { fs.writeFileSync(note + '.new', JSON.stringify(s)); fs.renameSync(note + '.new', note); };
  const drop = v => { try { fs.unlinkSync(file(v)); } catch {} };
  let found = null, busy = null, running = current;
  return {
    /** The game file to run: a newer version fetched before, or null for the installed one. */
    pick() {
      const s = state(); if (!s) return null;
      if (s.bad || !newer(s.version, current)) { drop(s.version); return null; }
      let ok = false; try { ok = fs.statSync(file(s.version)).size === s.size; } catch {}
      if (!ok || (s.tries || 0) >= 2) { save({ ...s, bad: true }); drop(s.version); return null; }
      save({ ...s, tries: (s.tries || 0) + 1 }); running = s.version; return file(s.version);
    },
    /** The game has opened: this version is good. */
    good() { const s = state(); if (s && s.version === running && s.tries) save({ ...s, tries: 0 }); },
    running: () => running,
    async check() {
      const r = await fetch(url + 'latest.json', { cache: 'no-store' }); if (!r.ok) throw new Error('http ' + r.status);
      const m = readManifest(JSON.parse(await r.text())), s = state(); found = null;
      if (!m || !newer(m.version, running)) return null;
      if (s?.bad && s.version === m.version && s.sha256 === m.sha256) return null; // this one did not start here
      found = m; return { version: m.version, size: m.size, notes: m.notes, full: m.shell > SHELL };
    },
    fetch(onProgress) {
      return busy ||= (async () => {
        const m = found; if (!m || m.shell > SHELL) throw new Error('nothing to fetch');
        fs.mkdirSync(dir, { recursive: true }); const tmp = path.join(dir, 'fetch.tmp'), h = crypto.createHash('sha256'); let done = 0; const fd = fs.openSync(tmp, 'w');
        try {
          for (const p of m.parts) {
            const r = await fetch(url + p.name); if (!r.ok || !r.body) throw new Error('http ' + r.status); let n = 0;
            const rd = r.body.getReader(); for (;;) { const { done: end, value } = await rd.read(); if (end) break; n += value.length; if (n > p.size) throw new Error('size'); h.update(value); for (let o = 0; o < value.length;) o += fs.writeSync(fd, value, o); onProgress((done + n) / m.size); }
            if (n !== p.size) throw new Error('size'); done += n;
          }
          fs.fsyncSync(fd);
        } catch (e) { fs.closeSync(fd); try { fs.unlinkSync(tmp); } catch {} throw e; }
        fs.closeSync(fd);
        if (h.digest('hex') !== m.sha256) { fs.unlinkSync(tmp); throw new Error('sum'); }
        const old = state(); fs.renameSync(tmp, file(m.version)); save({ version: m.version, sha256: m.sha256, size: m.size, tries: 0 });
        if (old && old.version !== m.version && old.version !== running) drop(old.version);
        log('update ready ' + m.version); return m.version;
      })().finally(() => { busy = null; });
    },
  };
}
module.exports = { updater, readManifest, newer, SHELL };
