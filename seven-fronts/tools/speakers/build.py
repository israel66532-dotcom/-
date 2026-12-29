"""Builds one speaker in Blender. python build.py <who> <avatars dir> <out dir> [test|bases]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, numpy as np, rig
from mathutils import Vector, Matrix
from people import P
who, src, out, mode = sys.argv[1:5]; os.makedirs(out, exist_ok=True); C = P[who]; rng = np.random.default_rng(7)
s = rig.reset(2)
VIS = ['AA_VI_00_Sil', 'AA_VI_01_PP', 'AA_VI_02_FF', 'AA_VI_03_TH', 'AA_VI_04_DD', 'AA_VI_05_KK', 'AA_VI_06_CH', 'AA_VI_07_SS', 'AA_VI_08_nn', 'AA_VI_09_RR', 'AA_VI_10_aa', 'AA_VI_11_E', 'AA_VI_12_I', 'AA_VI_13_O', 'AA_VI_14_U']
EXP = ['AK_09_EyeBlinkLeft', 'AK_10_EyeBlinkRight', 'AK_03_BrowInnerUp', 'AK_04_BrowOuterUpLeft', 'AK_05_BrowOuterUpRight', 'AK_01_BrowDownLeft', 'AK_02_BrowDownRight', 'AK_44_MouthSmileLeft', 'AK_45_MouthSmileRight', 'AK_19_EyeSquintLeft', 'AK_20_EyeSquintRight', 'AK_25_JawOpen']

def part(name, keep):
    """imports an avatar and keeps the faces whose material passes `keep`"""
    arm, me = rig.load(f'{src}/{name}/{name}.glb'); mats = [m.name.split('.')[0] for m in me.data.materials]
    import bmesh; bm = bmesh.new(); bm.from_mesh(me.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(mats[f.material_index])], context='FACES'); bm.to_mesh(me.data); bm.free()
    return arm, me

def px(img): a = np.empty(len(img.pixels), 'f'); img.pixels.foreach_get(a); return a.reshape(img.size[1], img.size[0], 4)[::-1].copy()
def put(img, a): img.pixels.foreach_set(a[::-1].ravel()); img.update()
def tex(mat): return next(n.image for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and 'color' in n.image.name)

ishead = lambda m: '_body' not in m and '_pistol' not in m and '_hat' not in m
if C['head'] == C['body']: ha, hm = part(C['head'], lambda m: '_pistol' not in m); ba, bm_ = ha, hm; parts = [hm]
else:
    ha, hm = part(C['head'], ishead); ba, bm_ = part(C['body'], lambda m: '_body' in m); parts = [hm, bm_]
    d = rig.world_of(ba, 'Neck') - rig.world_of(ha, 'Neck'); ha.matrix_world.translation += d
bpy.context.view_layer.update()
for a in {ba, ha}:                                    # arms down
    for S, k in (('L', 1), ('R', -1)):
        b = rig.bone(a, S + ' UpperArm'); m = a.matrix_world @ b.matrix; R = Matrix.Rotation(math.radians(C['arms']) * k, 4, 'Y'); p = m.translation.copy()
        b.matrix = a.matrix_world.inverted() @ (Matrix.Translation(p) @ R @ Matrix.Translation(-p) @ m); bpy.context.view_layer.update()

# ---------------- shaders ----------------
def attr(nt, n): a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = n; return a.outputs['Fac']
hairmask = None
for o in parts:
    rig.skin(o)
    for mat in o.data.materials:
        nt = mat.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        if mat.name.split('.')[0].endswith('_body') and C.get('tint'):
            im = tex(mat); a = px(im); l = a[..., :3] @ np.array([.3, .59, .11], 'f'); sat = a[..., :3].max(-1) - a[..., :3].min(-1); w = np.clip((l - .3) / .25, 0, 1) * np.clip((.22 - sat) / .1, 0, 1); t = np.array(C['tint'], 'f')
            a[..., :3] = a[..., :3] * (1 - w[..., None]) + (l[..., None] / .8 * t) * w[..., None]; put(im, a)
        if C.get('dark') and '_head' not in mat.name:
            im = tex(mat); a = px(im); l = a[..., :3].mean(-1, keepdims=True); a[..., :3] = np.minimum(l, .32) * np.array([.62, .6, .55], 'f') * C['dark'] * 1.6; put(im, a)
        if '_head' in mat.name and who != 'enemy':
            im = tex(mat); a = px(im); H, W = a.shape[:2]; y, x = np.mgrid[0:H, 0:W] / H
            l = a[..., :3] @ np.array([.3, .59, .11], 'f'); face = ((x - .5) / .20) ** 2 + ((y - .30) / .175) ** 2      # below 1: inside the face
            zone = np.clip((face - 1) / .25, 0, 1) * (y < .44)
            skin = a[int(.38 * H):int(.42 * H), int(.45 * W):int(.55 * W), :3].reshape(-1, 3).mean(0); far = np.abs(a[..., :3] - skin).sum(-1)
            if who in ('usa',): hair = np.zeros((H, W), 'f')
            elif who == 'anchor': hair = zone * np.clip((np.abs(x - .5) - .17) / .06 + np.clip((.13 - y) / .05, 0, 2), 0, 1) * (y < .36); hair = np.maximum(hair, ((y > .6) & (x > .45)).astype('f'))
            else: hair = zone * np.clip((.42 - l) / .14, 0, 1)
            put_h = hair.astype('f')
            if C.get('grey'):
                g, br = C['grey']; brow = (np.clip((.42 - l) / .14, 0, 1) * (np.abs(y - .262) < .03) * (np.abs(x - .5) < .14)).astype('f'); side = np.clip((np.abs(x - .5) - .1) / .2, .55, 1); w = np.clip(hair * side + brow * .35, 0, 1) * 1.0
                gl = np.clip(l * 1.9 + .10, 0, 1)[..., None] * np.array([1, .985, .96], 'f'); w = (w * g)[..., None]; a[..., :3] = a[..., :3] * (1 - w) + gl * w
            if C.get('tan'): w = (hair * C['tan'])[..., None]; a[..., :3] = a[..., :3] * (1 - w) + a[..., :3] * np.array([.50, .40, .33], 'f') * w
            put(im, a); hairmask = put_h; hairtex = a
            hi = bpy.data.images.new('hair', W, H, is_data=True); put(hi, np.dstack([put_h, put_h, put_h, np.ones_like(put_h)]))
            uv = nt.nodes.new('ShaderNodeTexImage'); uv.image = hi
            eye = (y > .84) & (x > .2) & (x < .35); mou = (y > .59) & (x < .22)
            ei = bpy.data.images.new('eye', W, H, is_data=True); put(ei, np.dstack([eye.astype('f'), mou.astype('f'), 0 * l, np.ones_like(l)])); en = nt.nodes.new('ShaderNodeTexImage'); en.image = ei; sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(en.outputs[0], sep.inputs[0])
            def mix(f, a_, b_):
                m = nt.nodes.new('ShaderNodeMix'); m.data_type = 'FLOAT'; nt.links.new(f, m.inputs[0])
                for i, v in ((2, a_), (3, b_)):
                    if hasattr(v, 'links'): nt.links.new(v, m.inputs[i])
                    else: m.inputs[i].default_value = v
                return m.outputs[0]
            r = mix(uv.outputs[0], .47, .78); r = mix(sep.outputs[0], r, .06); r = mix(sep.outputs[1], r, .28); nt.links.new(r, b.inputs['Roughness'])
            sp = mix(uv.outputs[0], .42, .12); sp = mix(sep.outputs[0], sp, .6); nt.links.new(sp, b.inputs['Specular IOR Level'])
            ss = mix(uv.outputs[0], .2, 0.); ss = mix(sep.outputs[0], ss, 0.); nt.links.new(ss, b.inputs['Subsurface Weight'])
        if '_opacity' in mat.name and who != 'enemy': b.inputs['Roughness'].default_value = .9; b.inputs['Specular IOR Level'].default_value = .05
        if '_head' in mat.name:                        # pores
            nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 900; nz.inputs['Detail'].default_value = 3; tc = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
            bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .12; bp.inputs['Distance'].default_value = .0006; nt.links.new(nz.outputs[0], bp.inputs['Height'])
            old = next((l.from_socket for l in nt.links if l.to_node == b and l.to_socket.name == 'Normal'), None)
            if old: nt.links.new(old, bp.inputs['Normal'])
            nt.links.new(bp.outputs[0], b.inputs['Normal'])
    sub = o.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 2
    for p in o.data.polygons: p.use_smooth = True

K = {k.name: k for k in hm.data.shape_keys.key_blocks}
def pose(d):
    for k in K.values():
        if k.name != 'Basis': k.value = 0
    for n, v in d.items():
        if n in K: K[n].slider_min = -1; K[n].slider_max = 1.5; K[n].value = v

# ---------------- strands over the painted hair ----------------
if C.get('hair'):
    H = C['hair']; dg = bpy.context.evaluated_depsgraph_get(); ev = hm.evaluated_get(dg); em = ev.to_mesh(); em.calc_loop_triangles(); M = np.array(hm.matrix_world); uvl = em.uv_layers[0].data
    co = np.empty(len(em.vertices) * 3, 'f'); em.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; no = np.empty(len(em.vertices) * 3, 'f'); em.vertices.foreach_get('normal', no); no = no.reshape(-1, 3) @ M[:3, :3].T; no /= np.linalg.norm(no, axis=1, keepdims=True) + 1e-9
    hs = [i for i, m in enumerate(hm.data.materials) if '_head' in m.name]; T = [t for t in em.loop_triangles if t.material_index in hs]
    vi = np.array([t.vertices[:] for t in T]); uv = np.array([[uvl[l].uv[:] for l in t.loops] for t in T]); A = np.linalg.norm(np.cross(co[vi[:, 1]] - co[vi[:, 0]], co[vi[:, 2]] - co[vi[:, 0]]), axis=1)
    n = H['n'] * 3; ti = rng.choice(len(T), n, p=A / A.sum()); r = np.sqrt(rng.random((n, 1))); q = rng.random((n, 1)); w = np.hstack([1 - r, r * (1 - q), r * q])[..., None]
    p = (co[vi[ti]] * w).sum(1); nn = (no[vi[ti]] * w).sum(1); u = (uv[ti] * w).sum(1); hh, ww = hairmask.shape; iy = np.clip(((1 - u[:, 1]) * hh).astype(int), 0, hh - 1); ix = np.clip((u[:, 0] * ww).astype(int), 0, ww - 1)
    ok = (hairmask[iy, ix] > rng.random(n) * .9 + .1) & (u[:, 1] > .5); p, nn, iy, ix = p[ok][:H['n']], nn[ok][:H['n']], iy[ok][:H['n']], ix[ok][:H['n']]; n = len(p); print('strands', n)
    c0 = rig.world_of(ha, 'Head'); c0 = np.array([c0.x, c0.y + .02, c0.z + .16]); flow = np.stack([np.sign(p[:, 0]) * .25 * np.ones(n), np.full(n, .75), np.full(n, -.45)], 1); top = np.clip((p[:, 2] - c0[2] - .02) / .06, 0, 1)[:, None]; flow = flow * (1 - top) + np.array([.35, .9, .1]) * top
    t = flow - nn * (flow * nn).sum(1, keepdims=True); t /= np.linalg.norm(t, axis=1, keepdims=True); L = H['len'] * (.6 + .8 * rng.random((n, 1))) * (.55 + .9 * top); J = rng.normal(0, .22, (n, 3)); lift = H['lift'] * (.5 + top)
    pts = np.stack([p - nn * .001, p + (nn * lift + t * .6 + J * .5) * L * .45, p + (nn * lift * .8 + t + J) * L], 1)
    cu = bpy.data.hair_curves.new('hair'); cu.add_curves([3] * n); cu.attributes['position'].data.foreach_set('vector', pts.astype('f').ravel())
    ra = cu.attributes.get('radius') or cu.attributes.new('radius', 'FLOAT', 'POINT'); ra.data.foreach_set('value', np.tile(np.array([.00011, .00009, .00003], 'f'), n))
    ca = cu.attributes.new('col', 'FLOAT_COLOR', 'CURVE'); col = hairtex[iy, ix].copy(); col[:, :3] = np.clip(col[:, :3], 0, 1) ** 2.2 * (.8 + .5 * rng.random((n, 1))); ca.data.foreach_set('color', col.astype('f').ravel())
    ho = bpy.data.objects.new('hair', cu); bpy.context.collection.objects.link(ho); hmst = bpy.data.materials.new('strand'); hmst.use_nodes = True; nt = hmst.node_tree; b = nt.nodes['Principled BSDF']; at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'col'
    nt.links.new(at.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .55; b.inputs['Specular IOR Level'].default_value = .35; cu.materials.append(hmst); ev.to_mesh_clear()

# ---------------- light and camera ----------------
e = rig.world_of(ha, 'LEye'); h = rig.world_of(ha, 'Head'); c = Vector((h.x, e.y + .02, e.z - .075)); cx, cz = C['cam']
kp, kc = C['key']; fp, fc = C['fill']; rp, rc = C['rim']; sd = -1 if cx >= 0 else 1
rig.area('key', c + Vector((.75 * sd, -1.0, .62)), c, .55, kp, kc); rig.area('fill', c + Vector((-1.1 * sd, -1.0, .05)), c, 1.1, fp, fc); rig.area('rim', c + Vector((-.65 * sd, .85, .62)), c + Vector((0, 0, .05)), .45, rp, rc); rig.area('rim2', c + Vector((.8 * sd, .75, .4)), c, .4, rp * .45, rc)
s.world.node_tree.nodes['Background'].inputs[0].default_value = (*(v * .055 for v in fc), 1)
cam = rig.camera(c + Vector((cx * 1.6, -1.62, cz)), c, C['lens']); s.render.film_transparent = True; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
W, H_ = 1000, 612
def shot(name, d, spp=64, scale=100):
    pose(d); s.render.resolution_x = W; s.render.resolution_y = H_; s.render.resolution_percentage = scale; s.cycles.samples = spp; s.render.filepath = f'{out}/{name}.png'; bpy.ops.render.render(write_still=True)
if mode == 'test':
    for n, d in (('t_sil', {}), ('t_aa', {'AA_VI_10_aa': 1}), ('t_blink', {'AK_09_EyeBlinkLeft': 1, 'AK_10_EyeBlinkRight': 1, 'AA_VI_13_O': 1})): shot(n, d, 24, 60)
