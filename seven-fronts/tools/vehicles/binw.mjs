// Writer for the runtime model file (.bin), see src/models-ext-parse.js for the reader.
//   'SFX1' | u32 header bytes | header JSON | padding to 4 | payload
import fs from 'node:fs'; import { createHash } from 'node:crypto';
export class BinWriter {
  constructor() { this.chunks = []; this.len = 0; this.seen = new Map(); }
  add(bytes) { const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength); const h = createHash('sha1').update(b).digest('hex'), was = this.seen.get(h); if (was) return was.slice(); const off = this.len; this.seen.set(h, [off, b.length]); this.chunks.push(b); this.len += b.length; const pad = (4 - this.len % 4) % 4; if (pad) { this.chunks.push(new Uint8Array(pad)); this.len += pad; } return [off, b.length]; }
  /** mesh {pos,nrm,uv,idx} -> reference object for the header */
  mesh(m) {
    const nv = m.pos.length / 3, nt = m.idx.length / 3; if (!nt) return null;
    const mn = [1e30, 1e30, 1e30], mx = [-1e30, -1e30, -1e30], un = [1e30, 1e30], ux = [-1e30, -1e30];
    for (let v = 0; v < nv; v++) { for (let k = 0; k < 3; k++) { const x = m.pos[v * 3 + k]; if (x < mn[k]) mn[k] = x; if (x > mx[k]) mx[k] = x; } for (let k = 0; k < 2; k++) { const x = m.uv[v * 2 + k]; if (x < un[k]) un[k] = x; if (x > ux[k]) ux[k] = x; } }
    const sz = mx.map((v, k) => Math.max(1e-6, v - mn[k])), us = ux.map((v, k) => Math.max(1e-6, v - un[k]));
    const P = new Uint16Array(nv * 3), N = new Int8Array(nv * 3), U = new Uint16Array(nv * 2);
    for (let v = 0; v < nv; v++) {
      for (let k = 0; k < 3; k++) P[v * 3 + k] = Math.round((m.pos[v * 3 + k] - mn[k]) / sz[k] * 65535);
      let x = m.nrm[v * 3], y = m.nrm[v * 3 + 1], z = m.nrm[v * 3 + 2]; const l = Math.hypot(x, y, z) || 1; N[v * 3] = Math.round(x / l * 127); N[v * 3 + 1] = Math.round(y / l * 127); N[v * 3 + 2] = Math.round(z / l * 127);
      for (let k = 0; k < 2; k++) U[v * 2 + k] = Math.round((m.uv[v * 2 + k] - un[k]) / us[k] * 65535);
    }
    const i32 = nv > 65535, I = i32 ? Uint32Array.from(m.idx) : Uint16Array.from(m.idx);
    const J = m.jnt ? { j: this.add(m.jnt)[0], w: this.add(m.wgt)[0] } : {};
    const r4 = a => a.map(v => +v.toFixed(5));
    return { nv, nt, p: this.add(P)[0], n: this.add(N)[0], u: this.add(U)[0], i: this.add(I)[0], i32: i32 ? 1 : 0, ...J, bmin: r4(mn), bsize: r4(sz), umin: r4(un), usize: r4(us) };
  }
  write(file, header) {
    const hj = Buffer.from(JSON.stringify(header), 'utf8'), pad = (4 - (8 + hj.length) % 4) % 4, out = Buffer.alloc(8 + hj.length + pad + this.len);
    out.write('SFX1', 0, 'latin1'); out.writeUInt32LE(hj.length, 4); hj.copy(out, 8); let o = 8 + hj.length + pad; for (const c of this.chunks) { out.set(c, o); o += c.length; }
    fs.writeFileSync(file, out); return out.length;
  }
}
