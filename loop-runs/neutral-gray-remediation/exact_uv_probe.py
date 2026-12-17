"""Bounded exact-UV atlas probe for the neutral-gray region.

For a few screen pixels in the neutral-gray-sample area (and one interior
control), cast the render-equivalent camera ray, find the hit on the packed
surface BakedInPlace_walls, compute the EXACT hit-point UV via barycentric
interpolation over the face loop-triangles, and read atlas_walls.png there.

Then compare that atlas texel against the baked fixed-camera frame pixel at the
same screen coordinates:

  - bakedFrame ~= atlasTexel(exactUV)  => the baked frame faithfully samples the
    atlas; the measured lit-vs-baked delta is a REAL bake mismatch at that texel.
  - bakedFrame != atlasTexel(exactUV)  => the baked frame maps a different UV;
    a sampling/projection bug.

Bounded on purpose: exactly N camera rays against the packed surface, no
unbounded raycast, no renders, no scene mutation, no writes.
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
PIXELS = [(652, 41), (628, 17), (676, 17), (628, 65), (676, 65), (998, 626)]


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


def exact_uv(mesh, face_index, hit_local):
    """Barycentric UV at the hit point inside the face's loop-triangles."""
    face = mesh.polygons[face_index]
    for lt in mesh.loop_triangles:
        if lt.polygon_index != face_index:
            continue
        v = [mesh.vertices[lt.vertices[k]].co for k in range(3)]
        w = _bary(hit_local, v[0], v[1], v[2])
        if w is not None and min(w) >= -1e-4:
            uvs = [mesh.uv_layers['TEXCOORD_0'].data[lt.loops[k]].uv for k in range(3)]
            uv = sum((wi * ui for wi, ui in zip(w, uvs)), Vector((0.0, 0.0)))
            return uv
    return None


def _bary(p, a, b, c):
    v0 = b - a
    v1 = c - a
    v2 = p - a
    den = v0.cross(v1).length
    if den < 1e-12:
        return None
    w2 = v0.cross(v2).length / den
    w0 = v1.cross(v2).length / den
    w1 = 1.0 - w0 - w2
    return (w1, w2, w0)


img_w = bpy.data.images.load(os.path.join(OUT, 'atlas_walls.png'))
aw, ah = img_w.size[0], img_w.size[1]
atlas = np.array(img_w.pixels, dtype=np.float64).reshape(ah, aw, 4)

bak_img = bpy.data.images.load(os.path.join(OUT, 'fixed_camera_baked.png'))
bw, bh = bak_img.size[0], bak_img.size[1]
baked = np.array(bak_img.pixels, dtype=np.float64).reshape(bh, bw, 4)


def srgb8(v):
    v = max(0.0, min(1.0, v))
    return v * 12.92 * 255.0 if v <= 0.0031308 else (1.055 * (v ** (1.0 / 2.4)) - 0.055) * 255.0


report = {'atlas_size': [aw, ah], 'pixels': []}
mesh = packed_eval.data
for (px, py) in PIXELS:
    origin, direction = camera_ray(px, py)
    local_origin = inv_wo @ origin
    local_dir = (inv_wrot @ direction).normalized()
    pre = packed_eval.ray_cast(local_origin, local_dir)
    row = {'px': px, 'py': py, 'hit': bool(pre[0])}
    if not pre[0]:
        row['err'] = 'no-hit'
        report['pixels'].append(row)
        continue
    hit_local = pre[1]
    face_index = pre[3]
    uv = exact_uv(mesh, face_index, hit_local)
    row['face_index'] = face_index
    row['hit_local'] = [round(float(v), 4) for v in hit_local]
    if uv is None:
        row['err'] = 'uv-fail'
        report['pixels'].append(row)
        continue
    tx = int((uv.x % 1.0) * aw) % aw
    ty = int((uv.y % 1.0) * ah) % ah
    row['uv_exact'] = [round(float(uv.x), 5), round(float(uv.y), 5)]
    row['texel_xy'] = [tx, ty]
    row['atlas_texel_8bit'] = [round(srgb8(v), 1) for v in atlas[ty, tx, :3]]
    row['baked_frame_8bit'] = [round(srgb8(v), 1) for v in baked[py, px, :3]]
    row['frame_minus_atlas'] = [round(srgb8(baked[py, px, c]) - srgb8(atlas[ty, tx, c]), 1) for c in range(3)]
    report['pixels'].append(row)

print('[EXACT-UV-PROBE] ' + json.dumps(report, indent=2))