"""The rooms behind the speakers. python stage.py <who> <screens dir> <out dir> [spp]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, math, random, rig; from mathutils import Vector; from people import P
who, scr, out = sys.argv[1:4]; spp = int(sys.argv[4]) if len(sys.argv) > 4 else 128; WIDE = who.endswith('2'); C = P[who.rstrip('2')]; random.seed(3); s = rig.reset(2); os.makedirs(out, exist_ok=True); Z = 1.62
def mat(col, rough=.6, metal=0, emit=0, img=None, noise=None):
    m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if img:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{os.path.abspath(scr)}/{img}'); nt.links.new(t.outputs[0], b.inputs['Base Color']); nt.links.new(t.outputs[0], b.inputs['Emission Color']); nt.links.new(t.outputs[1], b.inputs['Alpha'])
    elif emit: b.inputs['Emission Color'].default_value = (*col, 1)
    b.inputs['Emission Strength'].default_value = emit
    if noise:
        sc, a = noise; n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = 8; r = nt.nodes.new('ShaderNodeMixRGB'); r.inputs[1].default_value = (*(c * (1 - a) for c in col), 1); r.inputs[2].default_value = (*(min(1, c * (1 + a)) for c in col), 1); c = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(c.outputs['Object'], n.inputs[0]); nt.links.new(n.outputs[0], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs['Base Color'])
        u = nt.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .4; u.inputs['Distance'].default_value = .02; nt.links.new(n.outputs[0], u.inputs['Height']); nt.links.new(u.outputs[0], b.inputs['Normal'])
    return m
def box(x, y, z, w, d, h, m, bev=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z)); o = bpy.context.object; o.scale = (w, d, h); o.data.materials.append(m)
    if bev: bpy.ops.object.transform_apply(scale=True); k = o.modifiers.new('b', 'BEVEL'); k.width = bev; k.segments = 3
    return o
def panel(x, y, z, w, h, m, yaw=0):
    bpy.ops.mesh.primitive_plane_add(size=1, location=(x, y, z), rotation=(math.radians(90), 0, math.radians(yaw))); o = bpy.context.object; o.scale = (w, h, 1); o.data.materials.append(m); return o
def ball(x, y, z, r, m): bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, z)); bpy.context.object.data.materials.append(m); return bpy.context.object
def rod(x, y, z, r, h, m, rot=(0, 0, 0)): bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=(x, y, z), rotation=rot); bpy.context.object.data.materials.append(m); return bpy.context.object
def cloth(x, y, z, w, h, cols, folds=7, depth=.05):
    """hanging cloth, `cols`: [(share of width, colour)]"""
    n = 160; vs, fs = [], []
    for i in range(n + 1):
        u = i / n; dy = depth * math.sin(u * folds * math.tau) + depth * .5 * math.sin(u * folds * 2.7 * math.tau + 1)
        vs += [(x + (u - .5) * w, y + dy, z - h / 2), (x + (u - .5) * w, y + dy * .8, z + h / 2)]
    fs = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)]; me = bpy.data.meshes.new('c'); me.from_pydata(vs, [], fs); o = bpy.data.objects.new('c', me); bpy.context.collection.objects.link(o); t = 0; cut = []
    for sh, c in cols: me.materials.append(mat(c, .75)); t += sh; cut.append(t)
    for i, p in enumerate(me.polygons): p.use_smooth = True; p.material_index = next(k for k, c in enumerate(cut) if i / n < c + 1e-6)
def mic(x, y, z, col, r=.021):
    """hand microphone with a plain coloured sleeve, pointing up at the speaker"""
    t = Vector((0, 0, 1.52)) - Vector((x, y, z)); q = t.to_track_quat('Z', 'Y').to_euler(); d = t.normalized(); blk = mat((.012, .012, .014), .85, noise=(400, .5))
    for a, rr, h, m in ((0, .012, .14, mat((.02, .02, .022), .35, .6)), (.055, r * 1.15, .038, mat(col, .5))): p = Vector((x, y, z)) + d * a; rod(*p, rr, h, m, q)
    p = Vector((x, y, z)) + d * .098; o = ball(*p, r, blk); o.scale = (1, 1, 1.25); o.rotation_euler = q
def flag(x, y, z, w, h, img, folds=4, depth=.05, turn=0):
    """a hanging flag with a picture on it"""
    n, m_ = 120, 12; vs = [(x + (u / n - .5) * w * (1 - .10 * (1 - v / m_)), y + depth * math.sin(u / n * folds * math.tau + turn) * (.45 + .55 * (1 - v / m_)) + depth * .35 * math.sin(u / n * folds * 2.3 * math.tau), z + (v / m_ - .5) * h) for v in range(m_ + 1) for u in range(n + 1)]
    fs = [(v * (n + 1) + u, v * (n + 1) + u + 1, (v + 1) * (n + 1) + u + 1, (v + 1) * (n + 1) + u) for v in range(m_) for u in range(n)]; me = bpy.data.meshes.new('f'); me.from_pydata(vs, [], fs); uv = me.uv_layers.new()
    for l in me.loops: i = l.vertex_index; uv.data[l.index].uv = (i % (n + 1) / n, i // (n + 1) / m_)
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new('f', me); bpy.context.collection.objects.link(o); me.materials.append(mat((1, 1, 1), .75, 0, 0, img=img))
wbg = s.world.node_tree.nodes['Background'].inputs[0]; wbg.default_value = (.02, .022, .026, 1)
fg = None
if who == 'pm':
    wood = mat((.105, .052, .026), .38, noise=(2.2, .5)); dark = mat((.05, .026, .014), .4)
    box(0, 2.3, 1.5, 6, .1, 4, dark)
    for i in range(-14, 15): box(i * .2, 2.22, 1.5, .165, .05, 4, wood, .008)
    box(0, 2.16, 1.02, 6, .1, .06, mat((.13, .07, .035), .3))
    panel(-.50, 2.14, Z + .16, .44, .44, mat((1, 1, 1), .4, .0, .15, img='crest.png'))
    cloth(.62, 1.9, 1.4, .52, 2.3, [(.16, (.75, .77, .8)), (.2, (.03, .10, .34)), (.28, (.78, .8, .83)), (.2, (.03, .10, .34)), (.16, (.75, .77, .8))], 5, .035); rod(.62, 1.9, 2.6, .012, .6, mat((.8, .55, .2), .25, 1))
    for i in range(16): box(-1.35 + i * .045 + random.random() * .006, 2.0, 1.75 + random.random() * .02, .036, .16, .24 + random.random() * .06, mat(random.choice([(.25, .05, .04), (.05, .09, .16), (.28, .2, .1), (.07, .13, .09), (.3, .27, .2)]), .6))
    box(-1.0, 2.0, 1.60, .8, .26, .03, wood); rig.area('w', (-.7, 1.2, 2.9), (-.5, 2.2, 1.9), .4, 26, (1, .78, .5)); rig.area('w2', (.9, 1.0, 2.8), (.6, 2.0, 1.5), .5, 17, (1, .85, .66)); rig.area('fl', (0, -1.5, 2.4), (0, 2, 1.5), 1.5, 14, (1, .95, .9)); fg = 'mics'
elif who == 'pm2':
    slat = mat((.030, .040, .060), .42, noise=(3, .35)); box(0, 2.45, 1.5, 7, .1, 4, mat((.012, .017, .028), .6))
    for i in range(-20, 21): box(i * .15, 2.36, 1.5, .075, .07, 4, slat, .006)
    for x in (-1.12, 1.12): box(x, 2.30, 1.5, .02, .03, 4, mat((1, .72, .38), .5, 0, 3.2))
    gold = mat((.8, .55, .2), .25, 1)
    for x, t in ((-.74, 0), (.74, 2)): flag(x, 1.72, 1.52, .62, 1.55, 'flag_a.png', 4, .05, t); rod(x - .33, 1.74, 1.6, .012, 2.4, gold); ball(x - .33, 1.74, 2.42, .03, gold)
    rig.area('w', (-.9, .5, 2.7), (-.74, 1.8, 1.6), .4, 13, (1, .93, .84)); rig.area('w2', (.9, .5, 2.7), (.74, 1.8, 1.6), .4, 13, (1, .93, .84)); rig.area('t', (0, 1.6, 3.1), (0, 2.4, 1.7), .5, 14, (.7, .82, 1)); fg = 'bigdesk'
elif who == 'usa2':
    box(0, 2.6, 1.5, 7, .1, 4, mat((.055, .05, .046), .6)); st_ = mat((.42, .38, .31), .5, noise=(6, .15))
    for x in (-1.25, -.42, .42, 1.25): rod(x, 2.35, 1.5, .10, 4, st_)
    cloth(-.86, 1.75, 1.45, .50, 2.6, [(.076, col) for col in [(.42, .02, .025), (.72, .7, .66)] * 6] + [(.088, (.42, .02, .025))], 5, .05); flag(.84, 1.72, 1.52, .62, 1.55, 'flag_b.png', 4, .05, 1); gold = mat((.85, .6, .22), .2, 1)
    for x in (-1.10, .51): rod(x, 1.74, 1.6, .012, 2.4, gold); ball(x, 1.74, 2.42, .03, gold)
    rig.area('w', (-.9, .5, 2.7), (-.8, 1.8, 1.6), .4, 22, (1, .92, .8)); rig.area('w2', (.9, .5, 2.7), (.8, 1.8, 1.6), .4, 24, (1, .92, .8)); rig.area('t', (0, 1.2, 3.1), (0, 2.6, 1.5), .5, 26, (1, .82, .6)); fg = 'lectern'
elif who in ('anchor2', 'man2'):                       # the studio of Migdalor: emblem on one side, picture wall on the other (its picture is laid in later: anim.py)
    q = 1 if who == 'anchor2' else -1; plum = mat((.060, .018, .052), .34, .1, noise=(1.5, .3)); deep = mat((.016, .007, .018), .5); amb = mat((1, .52, .14), .5, 0, 4.2); br = mat((.70, .42, .16), .24, 1)
    box(0, 2.72, 1.5, 8, .1, 4, deep)
    for i in range(-16, 17): box(i * .24, 2.62, 1.5, .222, .06, 4, plum, .01)
    for x in (-.86, .335, 1.545): box(q * x, 2.50, 1.7, .012, .03, 2.8, amb)
    X, Y, ZZ, PW, PH, yaw = q * .945, 2.30, 1.77, 1.05, .733, -7 * q; box(X, Y + .05, ZZ, PW + .05, .05, PH + .05, mat((.012, .012, .014), .3, .5)).rotation_euler = (0, 0, math.radians(yaw)); panel(X, Y, ZZ, PW, PH, mat((.004, .004, .005), .12), yaw)
    for z in (ZZ - PH / 2 - .045, ZZ + PH / 2 + .045): box(X, Y + .06, z, PW + .05, .02, .010, amb).rotation_euler = (0, 0, math.radians(yaw))
    rod(-q * .52, 2.50, 1.90, .205, .03, br, (math.pi / 2, 0, 0)); panel(-q * .52, 2.478, 1.90, .39, .39, mat((1, 1, 1), .4, 0, .75, img='light.png'))
    box(0, 2.46, 1.17, 6, .16, .30, mat((.030, .012, .030), .22, .3), .01); box(0, 2.375, 1.325, 6, .01, .010, amb)
    rig.area('w', (-q * .5, 1.5, 2.9), (-q * .5, 2.6, 1.7), .4, 20, (1, .72, .45)); rig.area('w2', (q * 1.2, 1.2, 2.9), (q * 1.1, 2.6, 1.2), .6, 14, (.85, .62, 1)); rig.area('w3', (0, .8, 3.0), (0, 2.6, 1.2), .5, 16, (1, .8, .62)); fg = 'newsdesk'
elif who == 'field2': panel(.35, 3.4, 1.72, 4.6, 2.3, mat((0, 0, 0), 1, 0, 1.0, img='street.png')); fg = 'handmic'
elif who == 'usa':
    wall = mat((.50, .46, .37), .6); box(0, 2.5, 1.5, 6, .1, 4, wall)
    for x in (-1.05, 1.05): box(x, 2.4, 1.5, .22, .12, 4, mat((.62, .58, .48), .5), .02)
    for x in (-.55, .0, .55): box(x, 2.44, 1.95, .02, .03, 1.1, mat((.66, .62, .52), .5))
    cloth(-.60, 1.95, 1.35, .62, 2.5, [(.4, (.02, .045, .17))] + [(.075, c) for c in [(.42, .02, .025), (.72, .7, .66)] * 4], 6, .04); cloth(.66, 1.95, 1.35, .56, 2.5, [(1, (.018, .05, .19))], 7, .04)
    for x in (-.6, .66): rod(x, 1.95, 2.62, .014, .5, mat((.85, .6, .22), .2, 1)); ball(x, 1.95, 2.02 + .85, .04, mat((.85, .6, .22), .2, 1))
    panel(.05, 2.38, 2.02, .5, .5, mat((.75, .55, .2), .3, .9)); rig.area('w', (.2, 1.2, 3), (0, 2.4, 1.8), .6, 30, (1, .86, .66)); rig.area('w2', (-1.2, .6, 2.4), (-.5, 2, 1.5), .6, 22, (.85, .92, 1)); rig.area('fl', (0, -1.5, 2.4), (0, 2, 1.5), 1.5, 14, (1, .95, .9)); fg = 'podium'
elif who == 'spox':
    panel(0, 1.55, 1.75, 2.9, 1.61, mat((1, 1, 1), .8, 0, .02, img='press.png')); cloth(.86, 1.35, 1.4, .30, 2.4, [(.2, (.75, .77, .8)), (.2, (.03, .10, .34)), (.2, (.78, .8, .83)), (.2, (.03, .10, .34)), (.2, (.75, .77, .8))], 3, .03)
    rig.area('w', (-1, .2, 2.7), (-.3, 1.5, 1.8), .8, 32, (1, .96, .9)); rig.area('w2', (1.2, .2, 2.7), (.6, 1.5, 1.6), .8, 17, (.9, .95, 1)); fg = 'mics'
elif who == 'ops':
    box(0, 3.4, 1.5, 7, .1, 4, mat((.02, .026, .03), .7)); fr = mat((.01, .012, .014), .4)
    for x, y, z, w, h, im, e, yaw in ((-.62, 2.6, 1.78, 1.05, .70, 'ops1.png', 1.7, 12), (.55, 2.7, 1.86, .8, .8, 'ops3.png', 1.3, -8), (1.25, 2.4, 1.62, .5, .66, 'ops2.png', 1.4, -20), (-1.35, 2.3, 1.62, .42, .56, 'ops2.png', 1.2, 22), (.05, 2.0, 1.33, .34, .22, 'ops2.png', 1.1, 0)): panel(x, y, z, w, h, mat((1, 1, 1), .3, 0, e, img=im), yaw); panel(x, y + .02, z, w + .05, h + .05, fr, yaw)
    for i in range(15): ball(random.uniform(-1.4, 1.4), random.uniform(1.7, 3.2), random.choice([1.22, 1.28, 2.25, 2.3]) + random.random() * .05, .0045, mat(random.choice([(1, .45, .1), (.2, .9, 1), (.3, 1, .4), (1, .1, .06)]), 1, 0, 26))
    box(0, 2.0, 1.16, 3, .5, .05, mat((.03, .035, .04), .35)); rig.area('o', (1.6, 1.2, 2.6), (.4, 3, 1.4), .3, 9, (1, .5, .2))
elif who == 'anchor':
    panel(0, 3.0, 1.78, 4.3, 1.91, mat((1, 1, 1), .5, 0, 1.05, img='news.png'))
    for x in (-1.12, .98): box(x, 2.5, 1.7, .035, .05, 2.6, mat((1, .55, .2), .5, 0, 5)); box(x + .10, 2.55, 1.7, .12, .1, 2.6, mat((.05, .055, .065), .25, .4))
    box(0, 2.6, 1.12, 5, .1, .035, mat((1, .72, .4), .5, 0, 4)); box(0, 2.6, .9, 5, .12, .4, mat((.04, .045, .055), .3, .3)); fg = 'desk'
elif who == 'arab':
    panel(0, 3.0, 1.80, 4.1, 1.82, mat((1, 1, 1), .5, 0, 1.0, img='news_ar.png'))
    for x in (-1.15, -.97): box(x, 2.5, 1.7, .022, .05, 2.6, mat((.45, .95, 1), .5, 0, 4))
    box(-1.32, 2.55, 1.7, .22, .1, 2.6, mat((.04, .055, .065), .25, .4)); box(0, 2.6, 1.10, 5, .1, .018, mat((.10, .62, .70), .5, 0, 1.6)); box(0, 2.6, .88, 5, .12, .4, mat((.03, .045, .055), .3, .3)); fg = 'desk2'
elif who == 'enemy':
    con = mat((.12, .115, .10), .85, noise=(2.5, .45)); box(0, 2.2, 1.5, 6, .1, 4, con)
    for x in (-1.0, 0.02, 1.04): box(x, 2.14, 1.5, .03, .04, 4, mat((.03, .03, .03), .9))
    for z, r in ((2.12, .05), (2.24, .03)): rod(0, 2.0, z, r, 6, mat((.12, .07, .04), .5, .6), (0, math.pi / 2, 0))
    box(-.72, 2.05, 1.55, .34, .1, .5, mat((.07, .08, .07), .5, .5), .01); ball(-.66, 1.98, 1.70, .010, mat((1, .06, .03), 1, 0, 60)); ball(-.60, 1.98, 1.70, .008, mat((.2, 1, .3), 1, 0, 20))
    ball(.62, 1.5, 2.03, .032, mat((1, .62, .3), 1, 0, 45)); rod(.62, 1.5, 2.35, .006, .6, mat((.01, .01, .01))); rig.area('b', (.62, 1.45, 2.0), (.5, 2.2, 1.5), .06, 9, (1, .55, .25)); rig.area('v', (-1.2, 1.5, 2.6), (-.7, 2.2, 1.5), .2, 5, (.6, .8, 1)); wbg.default_value = (.004, .005, .007, 1)
c = Vector((0, -.07, Z)); cx, cz = C['cam']; cam = rig.camera(c + Vector((cx * 1.6, -1.62, cz)), c, (C['lens'] - 9) / (1.3 if WIDE else 1), {'anchor': 3.4, 'arab': 3.0, 'usa': 2.2, 'spox': 2.4, 'anchor2': 5.6, 'man2': 5.6, 'field2': 2.4}.get(who, 1.8), 1.62)
SH = {'anchor2': 230, 'man2': -230, 'field2': 150}.get(who, 0); cam.data.shift_x = SH / 1235        # the speaker stands beside the middle (the same number is in anim.py, CAM)
s.render.resolution_x, s.render.resolution_y = (1235, 754) if WIDE else (950, 580); s.cycles.samples = spp; s.render.filepath = f'{out}/bg.png'
if who in ('anchor2', 'man2'):
    from bpy_extras.object_utils import world_to_camera_view as wcv; import json; bpy.context.view_layer.update(); a = math.radians(yaw); json.dump([[round(v.x * 1235, 1), round((1 - v.y) * 754, 1)] for v in (wcv(s, cam, Vector((X + u * PW / 2 * math.cos(a), Y + u * PW / 2 * math.sin(a), ZZ + w * PH / 2))) for u, w in ((-1, 1), (1, 1), (1, -1), (-1, -1)))], open(f'{out}/wall.json', 'w'))
os.environ.get('FGONLY') or bpy.ops.render.render(write_still=True)
if fg:                                                 # what stands in front of the speaker, on its own
    for o in list(bpy.context.scene.objects):
        if o.type != 'CAMERA': bpy.data.objects.remove(o)
    if fg == 'mics':
        for x, y, z, col in ((-.115, -.42, 1.449, (.62, .20, .05)), (-.045, -.46, 1.436, (.05, .14, .32)), (.035, -.44, 1.444, (.5, .5, .48)), (.105, -.40, 1.440, (.30, .05, .05))): mic(x, y, z, col)
    elif fg == 'podium': [mic(x, -.42, 1.428, (.02, .02, .02), .017) for x in (-.05, .05)]
    elif fg == 'desk': box(0, -.30, 1.452, 3, .3, .02, mat((.10, .105, .12), .18, .3)); box(0, -.455, 1.451, 3, .006, .016, mat((1, .6, .25), .5, 0, 3))
    elif fg == 'bigdesk':
        w_ = mat((.085, .042, .022), .30, noise=(2.5, .5)); g_ = mat((.8, .56, .22), .28, 1); box(0, -.33, 1.462, 2.6, .30, .022, w_, .004); box(0, -.462, 1.30, 2.6, .02, .30, w_); box(0, -.474, 1.446, 2.6, .004, .004, g_); panel(0, -.476, 1.408, .062, .062, mat((1, 1, 1), .4, 0, .12, img='crest.png'))
        for x in (-.045, .045): mic(x, -.36, 1.476, (.02, .02, .022), .014)
        box(-.20, -.36, 1.4755, .10, .07, .003, mat((.8, .8, .78), .7)); box(.21, -.36, 1.4765, .075, .055, .006, mat((.03, .05, .12), .5), .002)
    elif fg == 'lectern':
        w_ = mat((.060, .032, .020), .28, noise=(2.5, .5)); g_ = mat((.85, .6, .24), .28, 1); box(0, -.33, 1.462, .60, .28, .026, w_, .006); box(0, -.455, 1.28, .52, .03, .34, w_, .004); box(0, -.472, 1.4465, .60, .004, .004, g_); panel(0, -.474, 1.406, .066, .066, mat((1, 1, 1), .4, 0, .12, img='crest.png'))
        for x in (-.05, .05): mic(x, -.36, 1.476, (.02, .02, .022), .014)
    elif fg == 'newsdesk':
        t_ = mat((.030, .014, .030), .10, .2); box(0, -.31, 1.460, 3.4, .30, .016, t_, .004); box(0, -.462, 1.4585, 3.4, .005, .010, mat((1, .55, .16), .5, 0, 3.2)); box(0, -.452, 1.30, 3.4, .02, .30, mat((.055, .018, .048), .25, .2)); panel(q * .02, -.464, 1.405, .062, .062, mat((1, 1, 1), .4, 0, .5, img='light.png'))
        for x, r_ in ((-.055, .06), (.03, -.05)): box(q * x, -.37, 1.4695 + abs(r_) * .01, .085, .055, .002, mat((.80, .79, .76), .7)).rotation_euler = (0, 0, r_)
        box(q * .20, -.36, 1.471, .10, .07, .005, mat((.02, .02, .024), .15, .4), .002)
    elif fg == 'handmic':
        mic(.045, -.40, 1.425, (.95, .42, .08), .022); t = Vector((0, 0, 1.52)) - Vector((.045, -.40, 1.425)); e = t.to_track_quat('Z', 'Y').to_euler(); p = Vector((.045, -.40, 1.425)) + t.normalized() * .038; box(*p, .040, .040, .036, mat((.10, .025, .085), .4), .003).rotation_euler = e; f_ = panel(*(p + Vector((0, -.0208, .001))), .030, .030, mat((1, 1, 1), .5, 0, .5, img='light.png')); f_.rotation_euler = (math.radians(68), 0, 0)
    elif fg == 'desk2': box(0, -.30, 1.452, 3, .3, .02, mat((.075, .10, .115), .15, .4)); box(0, -.455, 1.451, 3, .006, .016, mat((.10, .55, .62), .5, 0, 1.2))
    rig.area('k', (-.8, -1.3, 2.3), (0, -.4, 1.45), .5, 16, (1, .95, .88)); rig.area('r', (.7, .4, 2.2), (0, -.4, 1.45), .4, 12, (.9, .95, 1)); s.render.film_transparent = True; s.render.image_settings.color_mode = 'RGBA'; s.render.filepath = f'{out}/fg.png'; bpy.ops.render.render(write_still=True)
