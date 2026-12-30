// Reader for the downloaded-model files in assets/models/*.bin (written by the offline asset pipeline). No dependencies.
//   'SFX1' | u32 header bytes | header JSON | padding to 4 | payload
// header: { v, key, height, radius, muzzle, home, paint, avg, nodes:[{ name, pos, lods:[mesh|null x3] }], poses?, tex:{ a,n,o:[off,len], size }, credit }
// mesh:   { nv, nt, p,n,u,i: payload offsets, i32, bmin, bsize, umin, usize }   positions u16 x3, normals i8 x3, uv u16 x2, indices u16 / u32
//         soldiers also have j, w: four bones and their weights (u8 x4) for every vertex, see men-rig.js; header.rig = skeleton, poses, walk and run
export function parseModelFile(bytes) {
  if (!bytes || bytes.length < 12 || bytes[0] !== 83 || bytes[1] !== 70 || bytes[2] !== 88 || bytes[3] !== 49) throw new Error('not a model file');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), hl = dv.getUint32(4, true);
  let s = ''; for (let i = 0; i < hl; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(8 + i, 8 + Math.min(hl, i + 8192)));
  const header = JSON.parse(decodeURIComponent(escape(s))), base = 8 + hl + (4 - (8 + hl) % 4) % 4;
  return { header, base, bytes };
}
// copy out of the file (the file bytes may sit at any offset, typed array views need alignment)
function view(file, off, Type, count) { const start = file.bytes.byteOffset + file.base + off, len = count * Type.BYTES_PER_ELEMENT; return new Type(file.bytes.buffer.slice(start, start + len)); }
/** -> { position Float32Array, normal Int8Array (normalised), uv Float32Array, index Uint16Array | Uint32Array, nv, nt } */
export function decodeMesh(file, m) {
  const P = view(file, m.p, Uint16Array, m.nv * 3), U = view(file, m.u, Uint16Array, m.nv * 2), position = new Float32Array(m.nv * 3), uv = new Float32Array(m.nv * 2);
  const sx = m.bsize[0] / 65535, sy = m.bsize[1] / 65535, sz = m.bsize[2] / 65535, ox = m.bmin[0], oy = m.bmin[1], oz = m.bmin[2];
  for (let v = 0, j = 0; v < m.nv; v++, j += 3) { position[j] = P[j] * sx + ox; position[j + 1] = P[j + 1] * sy + oy; position[j + 2] = P[j + 2] * sz + oz; }
  const ux = m.usize[0] / 65535, uy = m.usize[1] / 65535;
  for (let v = 0, j = 0; v < m.nv; v++, j += 2) { uv[j] = U[j] * ux + m.umin[0]; uv[j + 1] = U[j + 1] * uy + m.umin[1]; }
  return { position, normal: view(file, m.n, Int8Array, m.nv * 3), uv, index: view(file, m.i, m.i32 ? Uint32Array : Uint16Array, m.nt * 3), bones: m.j === undefined ? null : view(file, m.j, Uint8Array, m.nv * 4), weights: m.j === undefined ? null : view(file, m.w, Uint8Array, m.nv * 4), nv: m.nv, nt: m.nt };
}
/** the embedded picture (webp) as bytes, or null. which: 'a' albedo (sRGB), 'n' normal (OpenGL), 'o' occlusion / roughness / metalness */
export function textureBytes(file, which) { const t = file.header.tex && file.header.tex[which]; if (!t) return null; const start = file.base + t[0]; return file.bytes.subarray(start, start + t[1]); }
