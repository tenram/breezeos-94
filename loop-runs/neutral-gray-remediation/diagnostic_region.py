"""
Bounded diagnostic for the neutral-gray sample region (R02 s13.2).

Loads the saved production-bake .blend, projects the neutral-gray world point
(0.0, 1.10, 1.60) through CAM_OVERVIEW, and casts exactly 5 camera rays (the
recorded region center [628,17,676,65] center + 4 corners) to identify which
object/material the region samples. Then re-samples the recorded reference and
baked fixed-camera PNGs and recomputes the measured per-channel deltas.

Bounded on purpose: no broad/unbounded raycast, no writes, no scene mutation.
"""

import bpy
import json
import os
from mathutils import Vector

OUT = os.path.normpath(os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'blender', 'out'))
BLEND = os.path.join(OUT, 'breezeos94_production_bake.blend')
REF = os.path.join(OUT, 'fixed_camera_reference.png')
BAKED = os.path.join(OUT, 'fixed_camera_baked.png')
COMPARISON = os.path.join(OUT, 'fixed-camera-comparison.json')

W, H = 1920, 1080
WORLD_POINT = (0.0, 1.10, 1.60)
PATCH = 24
# Recorded bounds from fixed-camera-comparison.json (matches PATCH around the center).
CENTER = (652, 41)

bpy.ops.wm.open_mainfile(filepath=BLEND)

scene = bpy.context.scene
cam_obj = scene.camera
cam = cam_obj.data
deps = bpy.context.evaluated_depsgraph_get()

report = {'out_dir': OUT, 'blend': BLEND, 'world_point': WORLD_POINT}

# Project the world point through the camera (same call the bake uses).
from bpy_extras.object_utils import world_to_camera_view
uvw = world_to_camera_view(scene, cam_obj, Vector(WORLD_POINT))
report['projected'] = {'u': round(uvw.x, 4), 'v': round(uvw.y, 4), 'depth': round(uvw.z, 4)}
report['center_px'] = {'x': int(uvw.x * W), 'y': int((1.0 - uvw.y) * H)}


def camera_ray(px, py):
    """World-space origin+direction for the pixel (px,py) in a 1920x1080 frame."""
    frame = cam.view_frame(scene=scene)
    mat = cam_obj.matrix_world
    cw = [mat @ Vector(c) for c in frame]
    # Blender returns view_frame corners in camera space as
    # [TR, BR, BL, TL]; the image top is camera +Y, image left is camera -X.
    tl, tr, br, bl = cw[3], cw[0], cw[1], cw[2]
    u = (px + 0.5) / W
    v = (py + 0.5) / H  # from top
    top = tl.lerp(tr, u)
    bot = bl.lerp(br, u)
    pt = top.lerp(bot, v)
    origin = cam_obj.matrix_world.translation
    return origin, (pt - origin).normalized()


def hit_at(px, py):
    origin, direction = camera_ray(px, py)
    result = scene.ray_cast(deps, origin, direction)
    if not result[0]:
        return None
    _, loc, normal, index, obj, matrix = result
    mat_name = None
    if obj and obj.type == 'MESH' and obj.data.materials:
        mat = obj.data.materials[0]
        mat_name = mat.name if mat else None
    return {'px': px, 'py': py, 'obj': obj.name if obj else None,
            'material': mat_name, 'hit': [round(v, 3) for v in loc]}


report['rays'] = []
for px, py in [(CENTER[0], CENTER[1]),
               (628, 17), (676, 17), (628, 65), (676, 65)]:
    report['rays'].append(hit_at(px, py))

# Re-sample the recorded patches from the real PNGs (same math as bake_production.py).
def load_px(path):
    img = bpy.data.images.load(path)
    w, h = img.size[0], img.size[1]
    px = list(img.pixels)
    bpy.data.images.remove(img)
    return w, h, px

def patch_mean(px, w, h, cx, cy, r):
    import numpy as np
    arr = np.array(px, dtype=np.float64).reshape(h, w, 4)
    x0, x1 = max(0, cx - r), min(w, cx + r)
    y0, y1 = max(0, cy - r), min(h, cy + r)
    return tuple(float(arr[y0:y1, x0:x1, :3].mean(axis=(0, 1))[c]) for c in range(3))

def srgb8(v):
    v = max(0.0, min(1.0, v))
    return v * 12.92 * 255.0 if v <= 0.0031308 else (1.055 * (v ** (1.0 / 2.4)) - 0.055) * 255.0

ref_w, ref_h, ref_px = load_px(REF)
bak_w, bak_h, bak_px = load_px(BAKED)
ref_mean = patch_mean(ref_px, ref_w, ref_h, CENTER[0], CENTER[1], PATCH)
bak_mean = patch_mean(bak_px, bak_w, bak_h, CENTER[0], CENTER[1], PATCH)
delta = tuple(abs(srgb8(ref_mean[c]) - srgb8(bak_mean[c])) for c in range(3))
report['sampled'] = {
    'refMean8bit': [round(srgb8(v), 1) for v in ref_mean],
    'bakedMean8bit': [round(srgb8(v), 1) for v in bak_mean],
    'refLinear': [round(v, 4) for v in ref_mean],
    'bakedLinear': [round(v, 4) for v in bak_mean],
    'measuredDelta8bit': [round(d, 2) for d in delta],
    'maxDelta': round(max(delta), 2),
    'threshold': 12,
}

comp = json.load(open(COMPARISON))
comp_reg = next(r for r in comp['sampleRegions'] if r['name'] == 'neutral-gray')
report['recorded'] = comp_reg

print('[NEUTRAL-GRAY-DIAG] ' + json.dumps(report, indent=2))
