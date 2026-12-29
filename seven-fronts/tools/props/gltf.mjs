// Minimal glTF 2.0 / GLB reader for the asset pipeline. Reads data only (no scripts, no network); external URIs must stay inside the model's own directory.
import fs from 'node:fs';
import path from 'node:path';

const CT = { 5120: [Int8Array, 1, 127], 5121: [Uint8Array, 1, 255], 5122: [Int16Array, 2, 32767], 5123: [Uint16Array, 2, 65535], 5125: [Uint32Array, 4, 1], 5126: [Float32Array, 4, 1] };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

function inside(dir, uri) {
  const p = path.resolve(dir, decodeURIComponent(uri));
  if (!p.startsWith(path.resolve(dir) + path.sep)) throw new Error('uri escapes the model directory: ' + uri);
  return p;
}
export function imageSize(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), type: 'png' };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let o = 2;
    while (o < b.length) {
      if (b[o] !== 0xff) { o++; continue; }
      const m = b[o + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: b.readUInt16BE(o + 7), h: b.readUInt16BE(o + 5), type: 'jpg' };
      o += 2 + b.readUInt16BE(o + 2);
    }
    return { w: 0, h: 0, type: 'jpg' };
  }
  if (b.toString('latin1', 0, 4) === 'RIFF') return { w: 0, h: 0, type: 'webp' };
  if (b.toString('latin1', 1, 4) === 'KTX') return { w: 0, h: 0, type: 'ktx2' };
  return { w: 0, h: 0, type: 'bin' };
}
const mul = (a, b) => { const o = new Float64Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
function trs(n) {
  if (n.matrix) return Float64Array.from(n.matrix);
  const t = n.translation || [0, 0, 0], q = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1];
  const [x, y, z, w] = q, x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  return Float64Array.from([(1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0, (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0, (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0, t[0], t[1], t[2], 1]);
}

export function readGltf(file) {
  const dir = path.dirname(file), buf = fs.readFileSync(file);
  let json, glbBin = null;
  if (buf.readUInt32LE(0) === 0x46546c67) {
    let off = 12;
    while (off + 8 <= buf.length) {
      const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4), chunk = buf.subarray(off + 8, off + 8 + len);
      if (type === 0x4e4f534a) json = JSON.parse(chunk.toString('utf8')); else if (type === 0x004e4942) glbBin = chunk;
      off += 8 + len + ((4 - len % 4) % 4);
    }
  } else json = JSON.parse(buf.toString('utf8'));
  const used = json.extensionsUsed || [], req = json.extensionsRequired || [];
  const buffers = (json.buffers || []).map(b => !b.uri ? glbBin : b.uri.startsWith('data:') ? Buffer.from(b.uri.slice(b.uri.indexOf(',') + 1), 'base64') : fs.readFileSync(inside(dir, b.uri)));
  const view = i => { const v = json.bufferViews[i], b = buffers[v.buffer]; return { b: b.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength), stride: v.byteStride || 0 }; };
  function accessor(i, asFloat = true) {
    const a = json.accessors[i]; if (a == null) return null;
    if (a.sparse) throw new Error('sparse accessor not supported');
    const [T, sz, nrm] = CT[a.componentType], nc = NC[a.type], n = a.count, out = asFloat ? new Float32Array(n * nc) : new Uint32Array(n * nc);
    if (a.bufferView == null) return out;
    const v = view(a.bufferView), stride = v.stride || sz * nc, base = a.byteOffset || 0, dv = new DataView(v.b.buffer, v.b.byteOffset, v.b.byteLength);
    const get = { 5120: (o) => dv.getInt8(o), 5121: (o) => dv.getUint8(o), 5122: (o) => dv.getInt16(o, true), 5123: (o) => dv.getUint16(o, true), 5125: (o) => dv.getUint32(o, true), 5126: (o) => dv.getFloat32(o, true) }[a.componentType];
    const k = a.normalized ? 1 / nrm : 1;
    for (let j = 0; j < n; j++) for (let c = 0; c < nc; c++) { const x = get(base + j * stride + c * sz); out[j * nc + c] = a.normalized ? Math.max(-1, x * k) : x; }
    return out;
  }
  // images
  const images = (json.images || []).map((im, i) => {
    let bytes = null;
    if (im.bufferView != null) bytes = Buffer.from(view(im.bufferView).b);
    else if (im.uri && im.uri.startsWith('data:')) bytes = Buffer.from(im.uri.slice(im.uri.indexOf(',') + 1), 'base64');
    else if (im.uri) { try { bytes = fs.readFileSync(inside(dir, im.uri)); } catch (e) { bytes = null; } }
    return { i, name: im.name || im.uri || ('image' + i), bytes, ...(bytes ? imageSize(bytes) : { w: 0, h: 0, type: 'missing' }) };
  });
  const texImg = t => { if (t == null) return null; const tx = json.textures[t.index]; if (!tx) return null; const src = tx.source ?? tx.extensions?.EXT_texture_webp?.source ?? tx.extensions?.KHR_texture_basisu?.source; const s = json.samplers?.[tx.sampler] || {}; return { image: src, texCoord: t.texCoord || 0, wrapS: s.wrapS || 10497, wrapT: s.wrapT || 10497, xf: t.extensions?.KHR_texture_transform || null, scale: t.scale, strength: t.strength }; };
  const materials = (json.materials || []).map((m, i) => {
    const p = m.pbrMetallicRoughness || {}, sg = m.extensions?.KHR_materials_pbrSpecularGlossiness;
    return {
      i, name: m.name || ('mat' + i), base: p.baseColorFactor || sg?.diffuseFactor || [1, 1, 1, 1], baseTex: texImg(p.baseColorTexture || sg?.diffuseTexture),
      metal: sg ? 0 : (p.metallicFactor ?? 1), rough: sg ? 1 - (sg.glossinessFactor ?? 1) : (p.roughnessFactor ?? 1), mrTex: texImg(p.metallicRoughnessTexture), sgTex: texImg(sg?.specularGlossinessTexture),
      normalTex: texImg(m.normalTexture), aoTex: texImg(m.occlusionTexture), emissive: m.emissiveFactor || [0, 0, 0], emissiveTex: texImg(m.emissiveTexture),
      alphaMode: m.alphaMode || 'OPAQUE', alphaCutoff: m.alphaCutoff ?? 0.5, doubleSided: !!m.doubleSided, specGloss: !!sg, transmission: m.extensions?.KHR_materials_transmission?.transmissionFactor || 0,
    };
  });
  // scene graph
  const draws = [];
  const walk = (ni, parent, pathName) => {
    const n = json.nodes[ni], M = mul(parent, trs(n)), nm = pathName + '/' + (n.name || ('node' + ni));
    if (n.mesh != null) {
      const mesh = json.meshes[n.mesh];
      mesh.primitives.forEach((pr, pi) => {
        if ((pr.mode ?? 4) !== 4) return;
        if (pr.extensions?.KHR_draco_mesh_compression) throw new Error('draco compressed primitive');
        const pos = accessor(pr.attributes.POSITION); if (!pos) return;
        const nor = pr.attributes.NORMAL != null ? accessor(pr.attributes.NORMAL) : null, uv = pr.attributes.TEXCOORD_0 != null ? accessor(pr.attributes.TEXCOORD_0) : null, uv1 = pr.attributes.TEXCOORD_1 != null ? accessor(pr.attributes.TEXCOORD_1) : null;
        const col = pr.attributes.COLOR_0 != null ? accessor(pr.attributes.COLOR_0) : null, colN = col ? NC[json.accessors[pr.attributes.COLOR_0].type] : 0;
        let idx = pr.indices != null ? accessor(pr.indices, false) : null;
        const nv = pos.length / 3; if (!idx) { idx = new Uint32Array(nv); for (let k = 0; k < nv; k++) idx[k] = k; }
        // world transform
        const P = new Float32Array(nv * 3), N = nor ? new Float32Array(nv * 3) : null;
        const a = M, det = a[0] * (a[5] * a[10] - a[6] * a[9]) - a[4] * (a[1] * a[10] - a[2] * a[9]) + a[8] * (a[1] * a[6] - a[2] * a[5]);
        // normal matrix = inverse transpose of the upper 3x3: c holds the adjugate by rows, so its transpose (the cofactor matrix) is applied below
        const c = [a[5] * a[10] - a[6] * a[9], a[6] * a[8] - a[4] * a[10], a[4] * a[9] - a[5] * a[8], a[2] * a[9] - a[1] * a[10], a[0] * a[10] - a[2] * a[8], a[1] * a[8] - a[0] * a[9], a[1] * a[6] - a[2] * a[5], a[2] * a[4] - a[0] * a[6], a[0] * a[5] - a[1] * a[4]];
        const sg = det < 0 ? -1 : 1;
        for (let k = 0; k < nv; k++) {
          const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2];
          P[k * 3] = a[0] * x + a[4] * y + a[8] * z + a[12]; P[k * 3 + 1] = a[1] * x + a[5] * y + a[9] * z + a[13]; P[k * 3 + 2] = a[2] * x + a[6] * y + a[10] * z + a[14];
          if (N) { const nx = nor[k * 3], ny = nor[k * 3 + 1], nz = nor[k * 3 + 2]; let X = (c[0] * nx + c[3] * ny + c[6] * nz) * sg, Y = (c[1] * nx + c[4] * ny + c[7] * nz) * sg, Z = (c[2] * nx + c[5] * ny + c[8] * nz) * sg; const l = Math.hypot(X, Y, Z) || 1; N[k * 3] = X / l; N[k * 3 + 1] = Y / l; N[k * 3 + 2] = Z / l; }
        }
        if (det < 0) for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
        draws.push({ node: nm, mesh: mesh.name || ('mesh' + n.mesh), prim: pi, material: pr.material ?? -1, pos: P, nor: N, uv, uv1, col, colN, idx });
      });
    }
    for (const c of n.children || []) walk(c, M, nm);
  };
  const I = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const scene = json.scenes?.[json.scene ?? 0] || { nodes: (json.nodes || []).map((_, i) => i) };
  for (const r of scene.nodes) walk(r, I, '');
  return { json, used, req, images, materials, draws, asset: json.asset || {} };
}

export function bbox(draws) {
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const d of draws) for (let k = 0; k < d.pos.length; k += 3) for (let c = 0; c < 3; c++) { const v = d.pos[k + c]; if (v < b[c]) b[c] = v; if (v > b[c + 3]) b[c + 3] = v; }
  return b;
}

// CLI: node tools/gltf.mjs info <file> [--nodes]
if (process.argv[1] && process.argv[1].endsWith('gltf.mjs') && process.argv[2] === 'info') {
  const g = readGltf(process.argv[3]), f = x => (+x).toFixed(2);
  console.log('generator:', g.asset.generator, '| ext used:', g.used.join(','), '| required:', g.req.join(','));
  const bb = bbox(g.draws); console.log('bbox', bb.map(f).join(' '), ' size', f(bb[3] - bb[0]), f(bb[4] - bb[1]), f(bb[5] - bb[2]));
  const per = new Map();
  for (const d of g.draws) {
    let e = per.get(d.material); if (!e) per.set(d.material, e = { tris: 0, draws: 0, uv: [1e9, 1e9, -1e9, -1e9], hasN: true, hasUv: true, span: 0, nodes: new Set() });
    e.tris += d.idx.length / 3; e.draws++; e.nodes.add(d.node); if (!d.nor) e.hasN = false;
    if (!d.uv) e.hasUv = false; else {
      for (let k = 0; k < d.uv.length; k += 2) { e.uv[0] = Math.min(e.uv[0], d.uv[k]); e.uv[1] = Math.min(e.uv[1], d.uv[k + 1]); e.uv[2] = Math.max(e.uv[2], d.uv[k]); e.uv[3] = Math.max(e.uv[3], d.uv[k + 1]); }
      for (let k = 0; k < d.idx.length; k += 3) { const a = d.idx[k], b = d.idx[k + 1], c = d.idx[k + 2]; const su = Math.max(d.uv[a * 2], d.uv[b * 2], d.uv[c * 2]) - Math.min(d.uv[a * 2], d.uv[b * 2], d.uv[c * 2]), sv = Math.max(d.uv[a * 2 + 1], d.uv[b * 2 + 1], d.uv[c * 2 + 1]) - Math.min(d.uv[a * 2 + 1], d.uv[b * 2 + 1], d.uv[c * 2 + 1]); e.span = Math.max(e.span, su, sv); }
    }
  }
  let tot = 0; for (const [, e] of per) tot += e.tris; console.log('draws', g.draws.length, 'tris', tot, 'materials', g.materials.length, 'images', g.images.length);
  const im = t => t ? `#${t.image}${t.xf ? '(xf)' : ''}${t.wrapS !== 10497 ? '(clamp)' : ''}` : '-';
  for (const [mi, e] of [...per].sort((a, b) => b[1].tris - a[1].tris)) {
    const m = g.materials[mi] || { name: '(none)', base: [1, 1, 1, 1] };
    console.log(` mat ${String(mi).padStart(2)} ${String(m.name).slice(0, 26).padEnd(26)} tris ${String(e.tris).padStart(7)} draws ${String(e.draws).padStart(3)} uv[${e.hasUv ? e.uv.map(f).join(',') : 'none'}] span ${f(e.span)} n:${e.hasN ? 'y' : 'N'} base[${m.base.map(f).join(',')}] tex b${im(m.baseTex)} n${im(m.normalTex)} mr${im(m.mrTex)}${m.sgTex ? ' sg' + im(m.sgTex) : ''} ao${im(m.aoTex)} e${im(m.emissiveTex)} M${f(m.metal ?? 0)} R${f(m.rough ?? 0)} ${m.alphaMode}${m.doubleSided ? ' 2S' : ''}${m.specGloss ? ' SG' : ''}`);
  }
  for (const i of g.images) console.log(`  img ${i.i} ${String(i.name).slice(0, 44).padEnd(44)} ${i.type} ${i.w}x${i.h} ${i.bytes ? (i.bytes.length / 1024 | 0) + 'KB' : 'MISSING'}`);
  if (process.argv.includes('--nodes')) { const ns = new Map(); for (const d of g.draws) ns.set(d.node, (ns.get(d.node) || 0) + d.idx.length / 3); for (const [n, t] of ns) console.log('  node', n, t); }
}
