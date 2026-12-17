"""Bounded ref-vs-baked-vs-atlas probe on the packed wall.

Samples the reference frame, the baked frame, and the atlas at the exact mesh
UV for a set of screen pixels spanning the neutral-gray region and the passing
interior region. Goal: show exactly where reference and baked diverge (that
divergence is what the §13.3 delta measures) and how the atlas relates.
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
PIXELS = [
    (652, 41, 'neutral-center'),      # recorded region center
    (650, 540, 'control-mid-left'),   # wall mid, left of interior region
    (998, 626, 'interior-center'),    # passing interior region center
    (1022, 650, 'interior-corner'),
]


def camera_ray(px, py):
    cw = [mat @ Vector(c) for c in frame]
    tl, tr, br, bl = cw[3], cw[0], cw[1], cw[2]
    u = (px + 0.5) / W
    v = (py + 0.5) / H
    top = tl.lerp(tr, u)
    bot = bl.lerp(br, u)
    origin = cam_obj.matrix_world.translation
    return origin, (top.lerp(bot, v) - origin).normalized()


def _bary(p, a, b, c):
    v0 = b - a
    v1 = c - a
    v2 = p - a
    den = v0.cross(v1).length
    if den < 1e-12:
        return None
    w2 = v0.cross(v2).length / den
    w0 = v1.cross(v2).length / den
    return (1.0 - w0 - w2, w2, w0)


packed = bpy.data.objects['BakedInPlace_walls']
packed_eval = packed.evaluated_get(deps)
inv_wo = packed.matrix_world.inverted()
inv_wrot = packed.matrix_world.inverted().to_3x3()
mesh = packed_eval.data
uvl = mesh.uv_layers['TEXCOORD_0']


def exact_uv(face_index, hit_local):
    for lt in mesh.loop_triangles:
        if lt.polygon_index != face_index:
            continue
        v = [mesh.vertices[lt.vertices[k]].co for k in range(3)]
        w = _bary(hit_local, v[0], v[1], v[2])
        if w is not None and min(w) >= -1e-4:
            uvs = [uvl.data[lt.loops[k]].uv for k in range(3)]
            return sum((wi * ui for wi, ui in zip(w, uvs)), Vector((0.0, 0.0)))
    return None


def load_rgb(path):
    img = bpy.data.images.load(path)
    w, h = img.size[0], img.size[1]
    arr = np.array(img.pixels, dtype=np.float64).reshape(h, w, 4)
    bpy.data.images.remove(img)
    return w, h, arr


def srgb8(v):
    v = max(0.0, min(1.0, v))
    return v * 12.92 * 255.0 if v <= 0.0031308 else (1.055 * (v ** (1.0 / 2.4)) - 0.055) * 255.0


aw, ah, atlas = load_rgb(os.path.join(OUT, 'atlas_walls.png'))
rw, rh, ref = load_rgb(os.path.join(OUT, 'fixed_camera_reference.png'))
bw, bh, baked = load_rgb(os.path.join(OUT, 'fixed_camera_baked.png'))

report = {'pixels': []}
for (px, py, label) in PIXELS:
    origin, direction = camera_ray(px, py)
    pre = packed_eval.ray_cast(inv_wo @ origin, (inv_wrot @ direction).normalized())
    row = {'label': label, 'px': px, 'py': py, 'hit': bool(pre[0])}
    row['ref_8bit'] = [round(srgb8(v), 1) for v in ref[py, px, :3]]
    row['baked_8bit'] = [round(srgb8(v), 1) for v in baked[py, px, :3]]
    if pre[0]:
        uv = exact_uv(pre[3], pre[1])
        tx = int((uv.x % 1.0) * aw) % aw
        ty = int((uv.y % 1.0) * ah) % ah
        row['face'] = pre[3]
        row['uv'] = [round(float(uv.x), 5), round(float(uv.y), 5)]
        row['atlas_8bit'] = [round(srgb8(v), 1) for v in atlas[ty, tx, :3]]
        row['ref_bak_delta'] = round(max(abs(srgb8(ref[py, px, c]) - srgb8(baked[py, px, c])) for c in range(3)), 2)
        row['atlas_bak_delta'] = round(max(abs(srgb8(atlas[ty, tx, c]) - srgb8(baked[py, px, c])) for c in range(3)), 2)
    report['pixels'].append(row)

print('[REF-BAK-ATLAS] ' + json.dumps(report, indent=2))