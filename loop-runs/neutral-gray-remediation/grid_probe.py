"""Bounded grid probe: baked-frame vs atlas coherence.

For a coarse grid of screen pixels spanning the neutral-gray region AND a
control strip lower on the same wall (the passing interior area), compute the
exact mesh UV on the packed wall and read the atlas texel; compare to the
baked-frame pixel. Also dump the packed object's assigned unlit material,
its texture image, and the active UV layer name.

If baked-frame == atlas texel along the control strip but NOT in the
neutral-gray strip, the wall's lightmap is locally inconsistent (real bake
mismatch localized to the wall-top). If baked-frame != atlas everywhere, the
baked-frame's atlas sampling path is broken globally (sampling/projection bug).
"""

import bpy
import json
import os
import numpy as np
from mathutils import Vector

OUT = '/home/brainiac/projects/breezeos-94/assets/blender/out'
bpy.ops.wm.open_mainfile(filepath=os.path.join(OUT, 'breezeos94_production_bake.blend'))
scene = bpy.context.scene
cam_obj = scene.camera
cam = cam_obj.data
deps = bpy.context.evaluated_depsgraph_get()
frame = cam.view_frame(scene=scene)
mat = cam_obj.matrix_world

W, H = 1920, 1080
ROWS = [(30, 'neutral-top'), (55, 'neutral-mid'), (90, 'neutral-low'),
        (300, 'control-1'), (540, 'control-2')]
COLS = [628, 650, 676]


def camera_ray(px, py):
    cw = [mat @ Vector(c) for c in frame]
    tl, tr, br, bl = cw[3], cw[0], cw[1], cw[2]
    u = (px + 0.5) / W
    v = (py + 0.5) / H
    top = tl.lerp(tr, u)
    bot = bl.lerp(br, u)
    origin = cam_obj.matrix_world.translation
    return origin, (top.lerp(bot, v) - origin).normalized()


packed = bpy.data.objects['BakedInPlace_walls']
packed_eval = packed.evaluated_get(deps)
inv_wo = packed.matrix_world.inverted()
inv_wrot = packed.matrix_world.inverted().to_3x3()
mesh = packed_eval.data

UV_LAYER = 'TEXCOORD_0'
uv_layer = mesh.uv_layers[UV_LAYER] if UV_LAYER in mesh.uv_layers else None
active_uv = mesh.uv_layers.active

unlit_mat = packed.data.materials[0] if packed.data.materials else None
mat_info = {'object': packed.name, 'active_uv_layer': active_uv.name if active_uv else None,
            'texcoord0_present': uv_layer is not None,
            'material': unlit_mat.name if unlit_mat else None}
img_ref = None
if unlit_mat and unlit_mat.node_tree:
    for node in unlit_mat.node_tree.nodes:
        if node.type == 'TEX_IMAGE':
            img_ref = node.image.name if node.image else None
mat_info['material_image'] = img_ref


def _bary(p, a, b, c):
    v0 = b - a
    v1 = c - a
    v2 = p - a
    den = v0.cross(v1).length
    if den < 1e-12:
        return None
    w2 = v0.cross(v2).length / den
    w0 = v1.cross(v2).length / den
    return (w1 := 1.0 - w0 - w2, w2, w0)


def exact_uv(face_index, hit_local):
    face = mesh.polygons[face_index]
    for lt in mesh.loop_triangles:
        if lt.polygon_index != face_index:
            continue
        v = [mesh.vertices[lt.vertices[k]].co for k in range(3)]
        w = _bary(hit_local, v[0], v[1], v[2])
        if w is not None and min(w) >= -1e-4:
            uvs = [uv_layer.data[lt.loops[k]].uv for k in range(3)]
            return sum((wi * ui for wi, ui in zip(w, uvs)), Vector((0.0, 0.0)))
    return None


img_w = bpy.data.images.load(os.path.join(OUT, 'atlas_walls.png'))
aw, ah = img_w.size[0], img_w.size[1]
atlas = np.array(img_w.pixels, dtype=np.float64).reshape(ah, aw, 4)
bak_img = bpy.data.images.load(os.path.join(OUT, 'fixed_camera_baked.png'))
bw, bh = bak_img.size[0], bak_img.size[1]
baked = np.array(bak_img.pixels, dtype=np.float64).reshape(bh, bw, 4)


def srgb8(v):
    v = max(0.0, min(1.0, v))
    return v * 12.92 * 255.0 if v <= 0.0031308 else (1.055 * (v ** (1.0 / 2.4)) - 0.055) * 255.0


report = {'material': mat_info, 'atlas_size': [aw, ah], 'rows': []}
for (py, label) in ROWS:
    for px in COLS:
        origin, direction = camera_ray(px, py)
        pre = packed_eval.ray_cast(inv_wo @ origin, (inv_wrot @ direction).normalized())
        row = {'es': label, 'px': px, 'py': py, 'hit': bool(pre[0])}
        if pre[0]:
            uv = exact_uv(pre[3], pre[1])
            tx = int((uv.x % 1.0) * aw) % aw
            ty = int((uv.y % 1.0) * ah) % ah
            row['face'] = pre[3]
            row['uv'] = [round(float(uv.x), 5), round(float(uv.y), 5)]
            row['atlas_8bit'] = [round(srgb8(v), 1) for v in atlas[ty, tx, :3]]
            row['baked_8bit'] = [round(srgb8(v), 1) for v in baked[py, px, :3]]
            row['diff'] = round(max(abs(srgb8(atlas[ty, tx, c]) - srgb8(baked[py, px, c])) for c in range(3)), 1)
        report['rows'].append(row)

print('[GRID-PROBE] ' + json.dumps(report, indent=2))