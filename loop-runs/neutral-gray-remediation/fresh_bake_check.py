"""Bounded decisive check: does the saved blend render the baked frame faithfully?

State in the saved blend: packed BakedInPlace_* surfaces carry unlit-atlas
materials; the original meshes were render-hidden after step 5. A fresh render
of the saved blend is therefore the authoritative baked-unlit frame.

Render 1920x1080 at low samples into /tmp (never overwriting prior evidence),
then compare fresh baked-wall pixels against:
  - the atlas texel at the exact mesh UV (pipeline truth), and
  - the recorded fixed_camera_baked.png and fixed_camera_reference.png.

Also report the render-hidden state of the original wall/shutter/floor objects
and the packed surfaces' material images.
"""

import bpy
import json
import os
import numpy as np
from mathutils import Vector

OUT = '/home/brainiac/projects/breezeos-94/assets/blender/out'
FRESH = '/tmp/fresh_baked_check.png'
bpy.ops.wm.open_mainfile(filepath=os.path.join(OUT, 'breezeos94_production_bake.blend'))
scene = bpy.context.scene

# 1. Report object/material state in the saved blend.
state = {}
for name in ['Wall_Back_Stucco', 'Wall_Left_Upper', 'Floor_Hardwood', 'BakedInPlace_walls']:
    ob = bpy.data.objects.get(name)
    if ob is None:
        state[name] = None
        continue
    mat = ob.data.materials[0] if ob.data.materials else None
    state[name] = {'hide_render': ob.hide_render, 'material': mat.name if mat else None}

# 2. Fresh render of the CURRENT saved scene (bounded, low samples).
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 4
scene.render.resolution_x = 1920
scene.render.resolution_y = 1080
scene.render.filepath = FRESH
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
bpy.ops.render.render(write_still=True)

img = bpy.data.images.load(FRESH)
fw, fh = img.size[0], img.size[1]
fresh = np.array(img.pixels, dtype=np.float64).reshape(fh, fw, 4)[:, :, :3]
bpy.data.images.remove(img)


def srgb8(v):
    v = np.clip(v, 0.0, 1.0)
    return np.where(v <= 0.0031308, v * 12.92, (1.055 * (v ** (1.0 / 2.4)) - 0.055)) * 255.0


def load_rgb(path):
    i2 = bpy.data.images.load(path)
    w, h = i2.size[0], i2.size[1]
    arr = np.array(i2.pixels, dtype=np.float64).reshape(h, w, 4)[:, :, :3]
    bpy.data.images.remove(i2)
    return w, h, arr


rw, rh, ref = load_rgb(os.path.join(OUT, 'fixed_camera_reference.png'))
bw, bh, baked = load_rgb(os.path.join(OUT, 'fixed_camera_baked.png'))
aw, ah, atlas = load_rgb(os.path.join(OUT, 'atlas_walls.png'))

# 3. Barycentric exact-UV machinery on the packed wall.
cam_obj = scene.camera
cam = cam_obj.data
deps = bpy.context.evaluated_depsgraph_get()
frame = cam.view_frame(scene=scene)
matw = cam_obj.matrix_world
W, H = 1920, 1080


def camera_ray(px, py):
    cw = [matw @ Vector(c) for c in frame]
    tl, tr, br, bl = cw[3], cw[0], cw[1], cw[2]
    u = (px + 0.5) / W
    v = (py + 0.5) / H
    top = tl.lerp(tr, u)
    bot = bl.lerp(br, u)
    point = top.lerp(bot, v)
    origin = cam_obj.matrix_world.translation
    return origin, (point - origin).normalized()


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


def one(px, py, label):
    origin, direction = camera_ray(px, py)
    pre = packed_eval.ray_cast(inv_wo @ origin, (inv_wrot @ direction).normalized())
    row = {'label': label, 'px': px, 'py': py, 'hit': bool(pre[0]),
           'fresh_8bit': [round(float(v), 1) for v in srgb8(fresh[py, px])]}
    if pre[0]:
        uv = exact_uv(pre[3], pre[1])
        tx = int((uv.x % 1.0) * aw) % aw
        ty = int((uv.y % 1.0) * ah) % ah
        row['uv'] = [round(float(uv.x), 5), round(float(uv.y), 5)]
        row['atlas_8bit'] = [round(float(v), 1) for v in srgb8(atlas[ty, tx])]
        row['fresh_minus_atlas'] = round(float(np.max(np.abs(srgb8(fresh[py, px]) - srgb8(atlas[ty, tx])))), 2)
    row['recorded_baked_8bit'] = [round(float(v), 1) for v in srgb8(baked[py, px])]
    row['ref_8bit'] = [round(float(v), 1) for v in srgb8(ref[py, px])]
    return row


PIXELS = [
    (652, 41, 'neutral-center'),
    (998, 626, 'interior-center'),
    (650, 540, 'wall-mid-bright'),
    (974, 602, 'interior-corner-tl'),
]

report = {
    'object_state': state,
    'fresh_path': FRESH,
    'pixels': [one(px, py, label) for (px, py, label) in PIXELS],
}

print('[FRESH-BAKE-CHECK] ' + json.dumps(report, indent=2))