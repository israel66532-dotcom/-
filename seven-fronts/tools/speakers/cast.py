import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, rig
from mathutils import Vector
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
for p in sys.argv[2:]:
    n = os.path.basename(p)[:-4]; s = rig.reset(2)
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (.05, .06, .08, 1)
    arm, me = rig.load(p); rig.skin(me)
    h = rig.world_of(arm, 'Head'); e = rig.world_of(arm, 'LEye'); print(n, h, e, me.dimensions, flush=True)
    f = Vector((0, -1, 0)); c = Vector((h.x, h.y, e.z - .03))
    rig.camera(c + Vector((.25, -1.5, .03)), c, 85); s.render.resolution_x = 400; s.render.resolution_y = 340
    rig.area('key', c + Vector((-.8, -1.1, .7)), c, .6, 26, (1, .95, .88)); rig.area('fill', c + Vector((1.1, -1, .1)), c, 1, 7, (.85, .92, 1)); rig.area('rim', c + Vector((.6, .9, .7)), c, .5, 24)
    s.cycles.samples = 24; s.render.filepath = f'{out}/{n}.png'; bpy.ops.render.render(write_still=True)
