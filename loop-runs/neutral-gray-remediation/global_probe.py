"""Bounded global coherence probe (no render, PNG reads only).

1) Reference vs baked frame: full-frame per-pixel |delta| in 8-bit. Where do
   the two frames differ, and how much? Region-patch mean deltas too.
2) Atlas statistics: global min/mean/max over atlas_walls.png and a coarse
   grid so we know whether the walls atlas is flat cream or textured.
"""

import bpy
import json
import os
import numpy as np

OUT = '/home/brainiac/projects/breezeos-94/assets/blender/out'


def load_rgb(path):
    img = bpy.data.images.load(path)
    w, h = img.size[0], img.size[1]
    arr = np.array(img.pixels, dtype=np.float64).reshape(h, w, 4)[:, :, :3]
    bpy.data.images.remove(img)
    return w, h, arr


def srgb8(v):
    v = np.clip(v, 0.0, 1.0)
    return np.where(v <= 0.0031308, v * 12.92, (1.055 * (v ** (1.0 / 2.4)) - 0.055)) * 255.0


rw, rh, ref = load_rgb(os.path.join(OUT, 'fixed_camera_reference.png'))
bw, bh, baked = load_rgb(os.path.join(OUT, 'fixed_camera_baked.png'))

d = np.max(np.abs(srgb8(ref) - srgb8(baked)), axis=2)
report = {
    'sizes': {'ref': [rw, rh], 'baked': [bw, bh]},
    'frame_mean_abs_delta': round(float(d.mean()), 2),
    'frame_p99': round(float(np.percentile(d, 99)), 2),
    'frame_max': round(float(d.max()), 2),
    'deltas_by_frame_strip_y': [],
}
for y0, y1, label in [(0, 200, 'top-200'), (200, 400, 'y200-400'), (400, 600, 'y400-600'),
                      (600, 800, 'y600-800'), (800, 1080, 'bottom')]:
    strip = d[y0:y1, :]
    report['deltas_by_frame_strip_y'].append({'strip': label, 'mean': round(float(strip.mean()), 2),
                                              'p99': round(float(np.percentile(strip, 99)), 2)})

REGIONS = {
    'interior': (974, 602, 1022, 650),
    'edge': (1136, 670, 1184, 718),
    'shadow-contact': (935, 1020, 983, 1068),
    'highlight': (1435, 1004, 1483, 1052),
    'neutral-gray': (628, 17, 676, 65),
}
report['region_patch_mean_deltas'] = {}
for name, (x0, y0, x1, y1) in REGIONS.items():
    patch = d[y0:y1, x0:x1]
    report['region_patch_mean_deltas'][name] = {
        'mean': round(float(patch.mean()), 2),
        'max': round(float(patch.max()), 2),
    }

aw, ah, atlas = load_rgb(os.path.join(OUT, 'atlas_walls.png'))
a8 = srgb8(atlas)
report['atlas_walls'] = {
    'size': [aw, ah],
    'min': [round(float(a8[:, :, c].min()), 1) for c in range(3)],
    'mean': [round(float(a8[:, :, c].mean()), 1) for c in range(3)],
    'max': [round(float(a8[:, :, c].max()), 1) for c in range(3)],
    'coarse_grid': [],
}
for gy in range(4):
    for gx in range(4):
        ys, ye = gy * ah // 4, (gy + 1) * ah // 4
        xs, xe = gx * aw // 4, (gx + 1) * aw // 4
        cell = a8[ys:ye, xs:xe, :3].mean(axis=(0, 1))
        report['atlas_walls']['coarse_grid'].append({'cell': [gx, gy],
                                                     'rgb': [round(v, 1) for v in cell]})

print('[GLOBAL-PROBE] ' + json.dumps(report, indent=2))