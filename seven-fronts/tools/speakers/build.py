"""Builds one speaker in Blender. python build.py <who> <avatars dir> <out dir> [test|bases]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, numpy as np, rig
from mathutils import Vector, Matrix
from people import P
who, src, out, mode = sys.argv[1:5]; os.makedirs(out, exist_ok=True); C = P[who]; rng = np.random.default_rng(7)
s = rig.reset(2)
VIS = ['AA_VI_00_Sil', 'AA_VI_01_PP', 'AA_VI_02_FF', 'AA_VI_03_TH', 'AA_VI_04_DD', 'AA_VI_05_KK', 'AA_VI_06_CH', 'AA_VI_07_SS', 'AA_VI_08_nn', 'AA_VI_09_RR', 'AA_VI_10_aa', 'AA_VI_11_E', 'AA_VI_12_I', 'AA_VI_13_O', 'AA_VI_14_U']
EXP = ['AU_45_Blink', 'AK_03_BrowInnerUp', 'AK_04_BrowOuterUpLeft', 'AK_05_BrowOuterUpRight', 'AK_01_BrowDownLeft', 'AK_02_BrowDownRight', 'AK_44_MouthSmileLeft', 'AK_45_MouthSmileRight', 'AK_19_EyeSquintLeft', 'AK_20_EyeSquintRight', 'AK_25_JawOpen']

def part(name, keep):
    """imports an avatar and keeps the faces whose material passes `keep`"""
    arm, me = rig.load(f'{src}/{name}/{name}.glb'); mats = [m.name.split('.')[0] for m in me.data.materials]
    import bmesh; bm = bmesh.new(); bm.from_mesh(me.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(mats[f.material_index])], context='FACES'); bm.to_mesh(me.data); bm.free()
    return arm, me

def px(img): a = np.empty(len(img.pixels), 'f'); img.pixels.foreach_get(a); return a.reshape(img.size[1], img.size[0], 4)[::-1].copy()
def put(img, a): img.pixels.foreach_set(a[::-1].ravel()); img.update()
def tex(mat): return next(n.image for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and 'color' in n.image.name)

ishead = lambda m: not (C.get('noopa') and '_opacity' in m) and '_body' not in m and '_pistol' not in m and '_hat' not in m
if C['head'] == C['body']: ha, hm = part(C['head'], lambda m: '_pistol' not in m); ba, bm_ = ha, hm; parts = [hm]
else:
    ha, hm = part(C['head'], ishead); ba, bm_ = part(C['body'], lambda m: '_body' in m); parts = [hm, bm_]
    d = rig.world_of(ba, 'Neck') - rig.world_of(ha, 'Neck'); ha.matrix_world.translation += d
bpy.context.view_layer.update()
for a in {ba, ha}:                                    # arms down
    for S, k in (('L', 1), ('R', -1)):
        b = rig.bone(a, S + ' UpperArm'); m = a.matrix_world @ b.matrix; R = Matrix.Rotation(math.radians(C['arms']) * k, 4, 'Y'); p = m.translation.copy()
        b.matrix = a.matrix_world.inverted() @ (Matrix.Translation(p) @ R @ Matrix.Translation(-p) @ m); bpy.context.view_layer.update()

if C.get('cut'):                                      # the neck ends below the collar, else it comes through the shirt
    import bmesh; z = rig.world_of(ha, 'LEye').z - .066 - C['cut']; bm = bmesh.new(); bm.from_mesh(hm.data); M_ = hm.matrix_world; bmesh.ops.delete(bm, geom=[f for f in bm.faces if max((M_ @ v.co).z for v in f.verts) < z], context='FACES'); bm.to_mesh(hm.data); bm.free()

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
        if mat.name.split('.')[0].endswith('_body') and C.get('chest'):      # skin on the body picture takes the tone of the head
            im = tex(mat); a = px(im); r, g_, b_ = a[..., 0], a[..., 1], a[..., 2]; w = np.clip((r - b_ - .10) / .08, 0, 1) * (r > g_) * (g_ > b_); hd_ = px(tex(next(m for m in hm.data.materials if '_head' in m.name))); H = hd_.shape[0]; to = hd_[int(.44 * H):int(.52 * H), int(.44 * H):int(.56 * H), :3].reshape(-1, 3).mean(0); fr_ = np.median(a[w > .5][:, :3], 0); print('skin', fr_, to)
            a[..., :3] = a[..., :3] * (1 - w[..., None]) + np.clip(a[..., :3] / fr_ * to, 0, 1) * w[..., None]; put(im, a)
        if C.get('dark') and '_head' not in mat.name:
            im = tex(mat); a = px(im); l = a[..., :3].mean(-1, keepdims=True); hh_ = a.shape[0] / 900
            if '_body' in mat.name:
                for x0, x1, y0, y1 in ((352, 432, 382, 422), (386, 508, 228, 284)): l[int(y0 * hh_):int(y1 * hh_), int(x0 * hh_):int(x1 * hh_)] = .13
            a[..., :3] = np.minimum(l, .32) * np.array([.62, .6, .55], 'f') * C['dark'] * 1.6; put(im, a)
        if '_head' in mat.name and who != 'enemy' and o is hm:
            im = tex(mat); a = px(im); H, W = a.shape[:2]; y, x = np.mgrid[0:H, 0:W] / H
            l = a[..., :3] @ np.array([.3, .59, .11], 'f'); face = ((x - .5) / .20) ** 2 + ((y - .30) / .175) ** 2      # below 1: inside the face
            zone = np.clip((face - 1) / .25, 0, 1) * (y < .44)
            skin = a[int(.38 * H):int(.42 * H), int(.45 * W):int(.55 * W), :3].reshape(-1, 3).mean(0); far = np.abs(a[..., :3] - skin).sum(-1)
            if who in ('usa',): hair = np.zeros((H, W), 'f')
            elif who == 'anchor':                      # hairline of this head, drawn by hand on its picture (900 px)
                yl = np.interp(np.abs(x - .5) * 900, [0, 50, 110, 150, 165, 195, 215, 260, 300, 350, 450], [102, 117, 142, 182, 250, 288, 276, 262, 312, 342, 372]) / 900; hair = np.clip((yl - y) * 900 / 22 + .4, 0, 1) * np.clip((l - .12) / .1, 0, 1); hair = np.maximum(hair, ((y > .69) & (x > .49)).astype('f'))
            elif who == 'spox': yl = np.interp(np.abs(x - .5) * 900, [0, 60, 120, 150, 165, 185, 215, 260, 300, 360, 450], [82, 98, 128, 175, 238, 290, 276, 272, 320, 390, 410]) / 900; hair = np.clip((yl - y) * 900 / 16 - .7, 0, 1) * np.clip((.36 - l) / .1, 0, 1)
            else: hair = zone * np.clip((.42 - l) / .14, 0, 1)
            put_h = hair.astype('f')
            if C.get('grey'):
                g, br = C['grey']; brow = (np.clip((.42 - l) / .14, 0, 1) * (np.abs(y - .244) < .017) * (np.abs(x - .5) < .14)).astype('f'); side = np.clip((np.abs(x - .5) - .1) / .2, .55, 1); w = np.clip(hair * side + brow * .35, 0, 1) * 1.0
                gl = np.clip(l * 1.9 + .10, 0, 1)[..., None] * np.array([1, .985, .96], 'f'); w = (w * g)[..., None]; a[..., :3] = a[..., :3] * (1 - w) + gl * w
            if C.get('even'):                              # flattens the painted shine of light hair
                m_ = (l * hair).sum() / hair.sum(); w = hair[..., None]; k_ = (.62 + .38 * np.clip(l / m_, .4, 1.5))[..., None] * m_; a[..., :3] = a[..., :3] * (1 - w) + k_ * np.array([1.06, .98, .92], 'f') * w
            if C.get('tan'): w = (hair * C['tan'])[..., None]; a[..., :3] = a[..., :3] * (1 - w) + a[..., :3] * np.array(C.get('dye', (.50, .40, .33)), 'f') * w
            for ex in (.245, .755): put_h = put_h * np.clip((np.hypot((x - ex) / .05, (y - .345) / .085) - 1) / .2, 0, 1)
            put_h = put_h.astype('f'); put(im, a); hairmask = put_h; hairtex = a
            hi = bpy.data.images.new('hair', W, H, is_data=True); mt = put_h if who != 'spox' else (np.clip((yl - y) * 900 / 20 + .9, 0, 1) * np.clip((.55 - l) / .1, 0, 1)).astype('f'); put(hi, np.dstack([mt, mt, mt, np.ones_like(mt)]))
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
            ti_ = next(n for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image == im); nt.links.new(ti_.outputs[0], b.inputs['Emission Color']); nt.links.new(mix(sep.outputs[1], 0., C.get('mouth', .28)), b.inputs['Emission Strength'])   # some light in the mouth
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
    c0 = rig.world_of(ha, 'Head'); c0 = np.array([c0.x, c0.y + .02, c0.z + .16]); flat = H.get('flat'); flow = np.stack([np.sign(p[:, 0]) * (.0 if flat else .25) * np.ones(n), np.full(n, .9 if flat else .75), np.full(n, -.05 if flat else -.45)], 1); top = np.clip((p[:, 2] - c0[2] - .02) / .06, 0, 1)[:, None]; flow = flow * (1 - top) + np.array([.35, .9, .1]) * top
    t = flow - nn * (flow * nn).sum(1, keepdims=True); t /= np.linalg.norm(t, axis=1, keepdims=True); L = H['len'] * (.6 + .8 * rng.random((n, 1))) * (.55 + .9 * top); J = rng.normal(0, .07 if flat else .22, (n, 3)); lift = H['lift'] * (.5 + top)
    pts = np.stack([p - nn * .001, p + (nn * lift + t * .6 + J * .5) * L * .45, p + (nn * lift * .8 + t + J) * L], 1)
    cu = bpy.data.hair_curves.new('hair'); cu.add_curves([3] * n); cu.attributes['position'].data.foreach_set('vector', pts.astype('f').ravel())
    ra = cu.attributes.get('radius') or cu.attributes.new('radius', 'FLOAT', 'POINT'); ra.data.foreach_set('value', np.tile(np.array([.00011, .00009, .00003], 'f'), n))
    ca = cu.attributes.new('col', 'FLOAT_COLOR', 'CURVE'); col = hairtex[iy, ix].copy(); col[:, :3] = np.clip(col[:, :3], 0, 1) ** 2.2 * (.8 + .5 * rng.random((n, 1))) * (.62 if who == 'spox' else 1); ca.data.foreach_set('color', col.astype('f').ravel())
    ho = bpy.data.objects.new('hair', cu); bpy.context.collection.objects.link(ho); hmst = bpy.data.materials.new('strand'); hmst.use_nodes = True; nt = hmst.node_tree; b = nt.nodes['Principled BSDF']; at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'col'
    nt.links.new(at.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .7 if who == 'spox' else .55; b.inputs['Specular IOR Level'].default_value = .12 if who == 'spox' else .35; cu.materials.append(hmst); ev.to_mesh_clear()

# ---------------- light and camera ----------------
e = rig.world_of(ha, 'LEye'); h = rig.world_of(ha, 'Head'); c = Vector((h.x, e.y + .02, e.z - .066)); cx, cz = C['cam']
kp, kc = C['key']; fp, fc = C['fill']; rp, rc = C['rim']; sd = -1 if cx >= 0 else 1
rig.area('key', c + Vector((.75 * sd, -1.0, .62)), c, .55, kp, kc); rig.area('fill', c + Vector((-1.1 * sd, -1.0, .05)), c, 1.1, fp, fc); rig.area('rim', c + Vector((-.65 * sd, .85, .62)), c + Vector((0, 0, .05)), .45, rp, rc); rig.area('rim2', c + Vector((.8 * sd, .75, .4)), c, .4, rp * .45, rc)
s.world.node_tree.nodes['Background'].inputs[0].default_value = (*(v * .055 for v in fc), 1)
cam = rig.camera(c + Vector((cx * 1.6, -1.62, cz)), c, C['lens'] - 9); s.render.film_transparent = True; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
W, H_ = 950, 580
def shot(name, d, spp=64, scale=100):
    pose(d); s.render.resolution_x = W; s.render.resolution_y = H_; s.render.resolution_percentage = scale; s.cycles.samples = spp; s.render.filepath = f'{out}/{name}.png'; bpy.ops.render.render(write_still=True)
if mode == 'test':
    for n, d in (('t_sil', {}), ('t_aa', {'AA_VI_10_aa': .65}), ('t_blink', {'AU_45_Blink': 1, 'AA_VI_07_SS': .8})): shot(n, d, 24, 60)
if mode == 'one': shot('t_sil', {}, 24, 80)
if mode == 'mouth':
    cam.data.lens = 260; cam.rotation_euler = (c + Vector((0, 0, -.015)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    for n, d in (('m_aa', {'AA_VI_10_aa': .6}), ('m_E', {'AA_VI_11_E': .8}), ('m_I', {'AA_VI_12_I': .9}), ('m_SS', {'AA_VI_07_SS': .9}), ('m_O', {'AA_VI_13_O': .9}), ('m_FF', {'AA_VI_02_FF': 1}), ('m_bl', {'AK_09_EyeBlinkLeft': 1, 'AK_10_EyeBlinkRight': 1}), ('m_bl2', {'AU_45_Blink': 1}), ('m_bl3', {'AK_09_EyeBlinkLeft': .85, 'AK_10_EyeBlinkRight': .85})): shot(n, d, 16, 45)
if mode == 'eyes':
    cam.data.lens = 330; cam.rotation_euler = (c + Vector((0, 0, .07)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    for n, d in (('e_0', {}), ('e_1', {'AK_09_EyeBlinkLeft': .8, 'AK_10_EyeBlinkRight': .8}), ('e_2', {'AK_09_EyeBlinkLeft': 1, 'AK_10_EyeBlinkRight': 1}), ('e_3', {'AU_45_Blink': 1}), ('e_4', {'AU_43_L_EyeClosed': 1, 'AU_43_R_EyeClosed': 1}), ('e_5', {'SR_05_Eye_Left_Blink': 1, 'SR_12_Eye_Right_Blink': 1})): shot(n, d, 12, 40)

# ---------------- bases: a few fine pictures of every mouth and lid, and the geometry that carries them ----------------
BASES = dict(sil={}, pp={'AA_VI_01_PP': 1}, ff={'AA_VI_02_FF': .95}, dd={'AA_VI_04_DD': .8}, ch={'AA_VI_06_CH': .85}, ss={'AA_VI_07_SS': .8}, aa={'AA_VI_10_aa': .62}, a2={'AA_VI_10_aa': .3}, e={'AA_VI_11_E': .75}, i={'AA_VI_12_I': .85}, o={'AA_VI_13_O': .7}, u={'AA_VI_14_U': .8}, bl5={'AU_45_Blink': .5}, bl={'AU_45_Blink': 1})
if mode in ('bases', 'geo'):
    import json
    from bpy_extras.object_utils import world_to_camera_view
    for o in parts:
        o.modifiers['sub'].show_viewport = False
    def verts():
        bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); R = []
        for o in parts:
            ev = o.evaluated_get(dg); em = ev.to_mesh(); a = np.empty(len(em.vertices) * 3, 'f'); em.vertices.foreach_get('co', a); M = np.array(o.matrix_world); R.append(a.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]); ev.to_mesh_clear()
        return np.concatenate(R)
    pose({}); base = verts(); names = VIS + EXP; D = []
    for n in names: pose({n: 1}); D.append((verts() - base).astype('f'))
    pose({}); wh, wn, we, ishd = [], [], [], []
    for o, a in zip(parts, (ha, ba)):
        face = {b.name for b in a.pose.bones['Bip01 Head'].children_recursive} | {'Bip01 Head'}; g = {v.index: v.name for v in o.vertex_groups}
        for v in o.data.vertices:
            t = sum(k.weight for k in v.groups) or 1; wh.append(sum(k.weight for k in v.groups if g[k.group] in face) / t); wn.append(sum(k.weight for k in v.groups if g[k.group] == 'Bip01 Neck') / t); we.append(sum(k.weight for k in v.groups if g[k.group] in ('Bip01 LEye', 'Bip01 REye')) / t); ishd.append(o is hm)
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); co = cam.matrix_world.translation; vis = np.zeros(len(base), bool)
    for i, p in enumerate(base):
        d = Vector(p) - co; hit, loc, *_ = s.ray_cast(dg, co, d.normalized(), distance=d.length + .1); vis[i] = not hit or (loc - co).length > d.length - .006
    nk, hd = rig.world_of(ha, 'Neck'), rig.world_of(ha, 'Head'); s.render.resolution_x = W; s.render.resolution_y = H_; cm = np.array(cam.matrix_world.inverted()); f = cam.data.lens / cam.data.sensor_width * W
    np.savez_compressed(f'{out}/geo.npz', base=base, D=np.array(D), names=names, wh=wh, wn=wn, we=we, head=ishd, vis=vis, neck=np.array(nk), hd=np.array(hd), cam=cm, f=f, size=(W, H_), le=np.array(rig.world_of(ha, 'LEye')), re=np.array(rig.world_of(ha, 'REye')), chest=np.array(rig.world_of(ba, 'Spine1')))
    json.dump(BASES, open(f'{out}/bases.json', 'w'))
    if mode == 'bases':
        q = [world_to_camera_view(s, cam, Vector(p)) for p in base[(np.abs(np.array(D)).max(0).max(-1) > .0004) & np.array(ishd)]]   # only the part that moves is drawn again
        x0, x1, y0, y1 = min(v.x for v in q) - .012, max(v.x for v in q) + .012, min(v.y for v in q) - .02, max(v.y for v in q) + .02
        only = os.environ.get('ONLY', '').split(',') if os.environ.get('ONLY') else list(BASES)
        if 'sil' in only: shot('b_sil', {}, 64)
        full = bpy.data.images.load(f'{out}/b_sil.png'); full.colorspace_settings.name = 'Non-Color'; full.alpha_mode = 'CHANNEL_PACKED'; F = px(full); s.render.use_border = True; s.render.border_min_x, s.render.border_max_x, s.render.border_min_y, s.render.border_max_y = x0, x1, y0, y1; print('border', x0, x1, y0, y1)
        for n, d in BASES.items():
            if n == 'sil' or n not in only: continue
            shot('b_' + n, d, 40); im = bpy.data.images.load(f'{out}/b_{n}.png'); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; a = px(im); a0, a1, b0, b1 = int(x0 * W) + 3, int(x1 * W) - 3, int((1 - y1) * H_) + 3, int((1 - y0) * H_) - 3
            r = F.copy(); r[b0:b1, a0:a1] = a[b0:b1, a0:a1]; put(im, r); im.filepath_raw = f'{out}/b_{n}.png'; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)
