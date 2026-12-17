"""Bounded reconcile: region-mean delta (the recorded 15.91 metric) + a vertical
geometry/delta sweep down the patch center column to localize the boundary."""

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

r = ref8[Y0:Y1, X0:X1]
b = bak8[Y0:Y1, X0:X1]
rm = [float(r[:, :, c].mean()) for c in range(3)]
bm = [float(b[:, :, c].mean()) for c in range(3)]
chan = [round(abs(rm[c] - bm[c]), 2) for c in range(3)]
report = {
    'region_mean_ref_8bit': [round(v, 1) for v in rm],
    'region_mean_baked_8bit': [round(v, 1) for v in bm],
    'mean_chan_delta': chan,
    'mean_max_delta': round(max(chan), 2),
}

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


def sweep(px, py0, py1, step):
    out = []
    for py in range(py0, py1, step):
        d_m = float(np.max(np.abs(ref8[py, px] - bak8[py, px])))
        origin, direction = camera_ray(px, py)
        res = scene.ray_cast(deps, origin, direction)
        row = {'px': px, 'py': py, 'delta8': round(d_m, 1)}
        if res[0]:
            obj = res[4]
            row['obj'] = obj.name if obj else None
            row['face'] = int(res[3])
            row['z'] = round(float(res[1][2]), 4)
        else:
            row['hit'] = False
        out.append(row)
    return out


report['sweep_center_col'] = sweep(652, 17, 65, 3)
report['sweep_bottom_rows'] = sweep(630, 49, 65, 2) + sweep(657, 49, 65, 2)

print('[PATCH-RECONCILE] ' + json.dumps(report, indent=2))