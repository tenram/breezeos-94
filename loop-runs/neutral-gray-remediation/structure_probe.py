"""Bounded: spatial structure of the reference-vs-baked difference.

Prints coarse (8x8) cell maps of the per-channel mean colors and the
ref-vs-baked per-channel delta for the neutral-gray patch and the interior
patch, so we can see whether the 15.91 delta is a flat field shift or has
structure (shadow/sun-beam edges).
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
    return arr


def srgb8(v):
    v = np.clip(v, 0.0, 1.0)
    return np.where(v <= 0.0031308, v * 12.92, (1.055 * (v ** (1.0 / 2.4)) - 0.055)) * 255.0


ref = srgb8(load_rgb(os.path.join(OUT, 'fixed_camera_reference.png')))
bak = srgb8(load_rgb(os.path.join(OUT, 'fixed_camera_baked.png')))

REGIONS = {
    'neutral-gray': (628, 17, 676, 65),
    'interior': (974, 602, 1022, 650),
}


def grid_map(arr_region):
    n = 8
    h0 = arr_region.shape[0]
    u0 = arr_region.shape[1]
    rows = []
    for gy in range(n):
        cells = []
        for gx in range(n):
            ys, ye = gy * h0 // n, (gy + 1) * h0 // n
            xs, xe = gx * u0 // n, (gx + 1) * u0 // n
            cells.append([round(float(arr_region[ys:ye, xs:xe, c].mean()), 1) for c in range(3)])
        rows.append(cells)
    return rows


report = {}
for name, (x0, y0, x1, y1) in REGIONS.items():
    r = ref[y0:y1, x0:x1]
    b = bak[y0:y1, x0:x1]
    d = np.max(np.abs(b - r), axis=2)
    report[name] = {
        'bounds': [x0, y0, x1, y1],
        'ref_mean': [round(float(r[:, :, c].mean()), 1) for c in range(3)],
        'bak_mean': [round(float(b[:, :, c].mean()), 1) for c in range(3)],
        'delta_mean': round(float(d.mean()), 2),
        'delta_max': round(float(d.max()), 2),
        'ref_8x8': grid_map(r),
        'bak_8x8': grid_map(b),
        'delta_8x8': [[round(float(d[gy * d.shape[0] // 8:(gy + 1) * d.shape[0] // 8,
                               gx * d.shape[1] // 8:(gx + 1) * d.shape[1] // 8].mean()), 1)
                       for gx in range(8)] for gy in range(8)],
    }

print('[STRUCTURE-PROBE] ' + json.dumps(report, indent=2))