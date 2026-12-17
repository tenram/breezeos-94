import bpy
from mathutils import Vector
import os

OUT = '/home/brainiac/projects/breezeos-94/assets/blender/out'
bpy.ops.wm.open_mainfile(filepath=os.path.join(OUT, 'breezeos94_production_bake.blend'))
scene = bpy.context.scene
cam_obj = scene.camera
cam = cam_obj.data
deps = bpy.context.evaluated_depsgraph_get()

print('WORLD BG:')
if scene.world:
    print(' world name:', scene.world.name)
    n = scene.world.node_tree
    for node in n.nodes:
        if node.type == 'BACKGROUND':
            print('  bg node strength:', node.inputs['Strength'].default_value)
            print('  bg node color:', [round(c,4) for c in node.inputs['Color'].default_value])
            break
    print('  use_nodes:', scene.world.use_nodes)

frame = cam.view_frame(scene=scene)
print('view_frame corners (local):')
for c in frame:
    print('  ', [round(x,4) for x in c])

mat = cam_obj.matrix_world
print('cam matrix_world:')
for r in mat:
    print('  ', [round(x,4) for x in r])
print('cam loc:', [round(x,4) for x in cam_obj.matrix_world.translation])

from bpy_extras.object_utils import world_to_camera_view
for name, wp in [('desk_top', (0.0, 0.0, 0.75)), ('back_wall', (0.0, 1.4, 1.6)),
                 ('floor', (0.0, 0.0, 0.0)), ('backdrop', (-3.2, -0.6, 1.6))]:
    uvw = world_to_camera_view(scene, cam_obj, Vector(wp))
    print(f'{name}: world {wp} -> uvw {[round(v,3) for v in uvw]}')

def cam_ray(px, py, order):
    cw = [mat @ Vector(c) for c in frame]
    tl, tr, br, bl = cw if order == 'standard' else (cw[3], cw[2], cw[1], cw[0])
    u = (px + 0.5) / 1920
    v = (py + 0.5) / 1080
    top = tl.lerp(tr, u)
    bot = bl.lerp(br, u)
    pt = top.lerp(bot, v)
    origin = cam_obj.matrix_world.translation
    return origin, (pt - origin).normalized()

for order in ['standard', 'flipped']:
    for px, py in [(960,540),(652,41),(960,900)]:
        o, d = cam_ray(px, py, order)
        r = scene.ray_cast(deps, o, d)
        hit = r[0]
        obj = r[4].name if r[4] else None
        loc = [round(v,3) for v in r[1]] if hit else None
        print(f'order={order} px={px},{py} hit={hit} obj={obj} loc={loc}')
