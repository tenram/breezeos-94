"""Bounded atlas probe: map the neutral-gray region's back-wall hit to the
walls-atlas texel and compare atlas texel vs reference render vs baked frame.

Casts a single bounded ray against the packed object BakedInPlace_walls to get
the TEXCOORD_0 UV of the hit face, then samples atlas_walls.png there.
"""

import bpy
import json
import os
from mathutils import Vector

OUT = '/home/brainiac/projects/breezeos-94/assets/blender/out'
bpy.ops.wm.open_mainfile(filepath=os.path.join(OUT, 'breezeos94_production_bake.blend'))
scene = bpy.context.scene
cam_obj = scene.camera
cam = cam_obj.data
deps = bpy.context.evaluated_depsgraph_get()

W, H = 1920, 1080
CENTER = (652, 41)


def camera_ray(px, py):
    frame = cam.view_frame(scene=scene)
    mat = cam_obj.matrix_world
    cw = [mat @ Vector(c) for c in frame]
    tl, tr, br, bl = cw[3], cw[0], cw[1], cw[2]
    u = (px + 0.5) / W
    v = (py + 0.5) / H
    top = tl.lerp(tr, u)
    bot = bl.lerp(br, u)
    origin = cam_obj.matrix_world.translation
    return origin, (top.lerp(bot, v) - origin).normalized()


origin, direction = camera_ray(*CENTER)
res = scene.ray_cast(deps, origin, direction)
world_hit = res[1]

packed = bpy.data.objects['BakedInPlace_walls']
packed_eval = packed.evaluated_get(deps)
local_origin = packed.matrix_world.inverted() @ origin
local_dir = (packed.matrix_world.inverted().to_3x3() @ direction).normalized()
pre = packed_eval.ray_cast(local_origin, local_dir)
local_hit = pre[1]
face_index = pre[3]

mesh = packed_eval.data
uv_layer = mesh.uv_layers['TEXCOORD_0']
loop_start = mesh.loops[mesh.polygons[face_index].loop_start]
uv = uv_layer.data[loop_start.index].uv
# Average over the face's loops for a stable texel.
import numpy as np
loops = list(range(mesh.polygons[face_index].loop_start, mesh.polygons[face_index].loop_start + mesh.polygons[face_index].loop_total))
uvs = np.array([[uv_layer.data[i].uv.x, uv_layer.data[i].uv.y] for i in loops])
uv_mean = uvs.mean(axis=0)

img = bpy.data.images.load(os.path.join(OUT, 'atlas_walls.png'))
aw, ah = img.size[0], img.size[1]
px = np.array(img.pixels, dtype=np.float64).reshape(ah, aw, 4)
tx = int((uv_mean[0] % 1.0) * aw)
ty = int((uv_mean[1] % 1.0) * ah)
texel = px[ty, tx, :3]


def srgb8(v):
    v = max(0.0, min(1.0, v))
    return v * 12.92 * 255.0 if v <= 0.0031308 else (1.055 * (v ** (1.0 / 2.4)) - 0.055) * 255.0


out = {
    'center_px': CENTER,
    'world_hit': [round(v, 3) for v in world_hit],
    'packed_local_hit': [round(v, 4) for v in local_hit],
    'face_index': face_index,
    'face_uv_mean': [round(float(v), 4) for v in uv_mean],
    'atlas_texel_8bit': [round(srgb8(v), 1) for v in texel],
    'atlas_size': [aw, ah],
}
print('[WALLS-ATLAS-PROBE] ' + json.dumps(out, indent=2))
