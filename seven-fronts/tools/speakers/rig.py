"""Shared Blender scene helpers for the speakers: loads a Rocketbox avatar (MIT) and gives it a skin, eye and cloth shader."""
import bpy, math, os
from mathutils import Vector, Euler, Matrix

def reset(threads=2):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
    s.render.threads_mode = 'FIXED'; s.render.threads = threads
    s.cycles.use_denoising = True; s.cycles.denoiser = 'OPENIMAGEDENOISE'
    s.cycles.max_bounces = 6; s.cycles.transparent_max_bounces = 12
    s.view_settings.view_transform = 'AgX'
    s.render.use_persistent_data = True
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    return s

def area(name, loc, target, size, power, color=(1, 1, 1), spread=None):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = power; l.color = color; l.size = size
    if spread: l.spread = math.radians(spread)
    o = bpy.data.objects.new(name, l); bpy.context.collection.objects.link(o)
    o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o

def camera(loc, target, lens, fstop=None, focus=None):
    c = bpy.data.cameras.new('cam'); c.lens = lens
    o = bpy.data.objects.new('cam', c); bpy.context.collection.objects.link(o)
    o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if fstop: c.dof.use_dof = True; c.dof.aperture_fstop = fstop; c.dof.focus_distance = focus or (Vector(target) - Vector(loc)).length
    bpy.context.scene.camera = o
    return o

def load(path):
    old = set(bpy.context.scene.objects); bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.context.scene.objects if o not in old]
    arm = next(o for o in new if o.type == 'ARMATURE'); mesh = max((o for o in new if o.type == 'MESH'), key=lambda o: len(o.data.vertices))
    for o in new:
        if o not in (arm, mesh) and o.type == 'MESH': bpy.data.objects.remove(o)
    return arm, mesh

def skin(mesh, sss=.18, rough=.46, normal=1.0):
    """Head: subsurface skin. Body: cloth. Opacity (lashes, hair cards): alpha."""
    for m in mesh.data.materials:
        nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        if m.name.endswith('_head') or '_head' in m.name:
            b.inputs['Subsurface Weight'].default_value = sss
            b.inputs['Subsurface Radius'].default_value = (1, .3, .16)
            b.inputs['Subsurface Scale'].default_value = .012
            b.inputs['Roughness'].default_value = rough
            b.inputs['Specular IOR Level'].default_value = .42
        else:
            b.inputs['Roughness'].default_value = .82
            b.inputs['Specular IOR Level'].default_value = .25
        for n in nt.nodes:
            if n.type == 'NORMAL_MAP': n.inputs['Strength'].default_value = normal

def bone(arm, n):
    return arm.pose.bones['Bip01 ' + n]

def world_of(arm, n):
    return arm.matrix_world @ bone(arm, n).head
