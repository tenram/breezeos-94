"""Bounded final patch diagnostic (no bake, no writes to project).

For the recorded neutral-gray region [628,17,676,65]:
  1) Compute the per-pixel max-channel |ref-baked| delta map (8-bit) directly
     from fixed_camera_reference.png vs fixed_camera_baked.png.
  2) Report region stats, locate the max (15.91?) pixel, print a 12x12 coarse
     delta grid, and row/column profiles so we can see if the elevated delta is
     a flat field shift or spatially localized (edge/boundary).
  3) Cast bounded camera rays at the max-delta pixels + the center to identify
     which object/material/face each hits, separating an occlusion/material
     boundary from a uniform color-management shift.

Time-bounded: no renders, no scene mutation, no file writes.
"""

import bpy
import json
import os
import numpy as np
from mathutils import Vector

OUT = '/home/brainiac/projects/breezeos-94/assets/blender/out'
X0, Y0, X1, Y1 = 628, 17, 676, 65


def srgb8(v):
    v = np.clip(v, 0.0, 1.0)
    return np.where(v <= 0.0031308, v * 12.92, (1.055 * (v ** (1.0 / 2.4)) - 0.055)) * 255.0


def load_rgb(path):
    img = bpy.data.images.load(path)
    w, h = img.size[0], img.size[1]
    arr = np.array(img.pixels, dtype=np.float64).reshape(h, w, 4)[:, :, :3]
    bpy.data.images.remove(img)
    return arr


ref8 = srgb8(load_rgb(os.path.join(OUT, 'fixed_camera_reference.png')))
bak8 = srgb8(load_rgb(os.path.join(OUT, 'fixed_camera_baked.png')))

patch_ref = ref8[Y0:Y1, X0:X1]
patch_bak = bak8[Y0:Y1, X0:X1]
d = np.max(np.abs(patch_ref - patch_bak), axis=2)

report = {
    'bounds': [X0, Y0, X1, Y1],
    'size': [X1 - X0, Y1 - Y0],
    'delta_mean': round(float(d.mean()), 2),
    'delta_p95': round(float(np.percentile(d, 95)), 2),
    'delta_max': round(float(d.max()), 2),
    'center_px': {'px': (X0 + X1) // 2, 'py': (Y0 + Y1) // 2,
                  'delta': round(float(d[(Y0 + Y1) // 2 - Y0, (X0 + X1) // 2 - X0]), 2)},
}

# Max-delta pixel locations (smallest pixel set of the top 0.1%).
thr = np.percentile(d, 99.9)
ys, xs = np.where(d >= thr)
report['max_pixels'] = [{'px': int(X0 + xx), 'py': int(Y0 + yy),
                         'delta': round(float(d[yy, xx]), 2)}
                        for yy, xx in zip(ys[:8], xs[:8])]

# 12x12 coarse grid of mean per-cell delta.
n = 12
rows = []
for gy in range(n):
    ys0, ys1 = gy * d.shape[0] // n, (gy + 1) * d.shape[0] // n
    cells = []
    for gx in range(n):
        xs0, xs1 = gx * d.shape[1] // n, (gx + 1) * d.shape[1] // n
        cells.append(round(float(d[ys0:ys1, xs0:xs1].mean()), 1))
    rows.append(cells)
report['delta_12x12'] = rows

# Row and column profiles (mean per row/col).
report['row_profile'] = [round(float(d[y].mean()), 2) for y in range(d.shape[0])]
report['col_profile'] = [round(float(d[:, x].mean()), 2) for x in range(d.shape[1])]

# Hit identification for the elevated pixels vs the center.
bpy.ops.wm.open_mainfile(filepath=os.path.join(OUT, 'breezeos94_production_bake.blend'))
scene = bpy.context.scene
cam_obj = scene.camera
cam = cam_obj.data
deps = bpy.context.evaluated_depsgraph_get()
frame = cam.view_frame(scene=scene)
mat = cam_obj.matrix_world
W, H = 1920, 1080


def camera_ray(px, py):
    cw = [mat @ Vector(c) for c in frame]
    tl, tr, br, bl = cw[3], cw[0], cw[1], cw[2]
    u = (px + 0.5) / W
    v = (py + 0.5) / H
    top = tl.lerp(tr, u)
    bot = bl.lerp(br, u)
    origin = cam_obj.matrix_world.translation
    return origin, (top.lerp(bot, v) - origin).normalized()


def hit_info(px, py):
    origin, direction = camera_ray(px, py)
    res = scene.ray_cast(deps, origin, direction)
    if not res[0]:
        return {'px': px, 'py': py, 'hit': False}
    obj = res[4]
    obj_name = obj.name if obj else None
    face = res[3]
    side = 'back' if obj and face is not None and obj.data.polygons[face].normal.z > 0.5 else 'face'
    return {'px': px, 'py': py, 'hit': True, 'obj': obj_name,
            'face': face, 'loc': [round(v, 3) for v in res[1]]}


interior = []
for m in report['max_pixels']:
    interior.append(hit_info(m['px'], m['py']))
interior.append(hit_info((X0 + X1) // 2, (Y0 + Y1) // 2))
report['hits'] = interior

print('[PATCH-PERPIXEL] ' + json.dumps(report, indent=2))