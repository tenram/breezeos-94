"""Ground-truth renderer UV reading for the packed wall.

Replaces (in memory only) the packed wall's material with a pure UV->color
emissive ramp (R=U, G=V), renders 1920x1080 at 1 sample, and reads back the
exact UV the RENDERER uses for chosen screen pixels. Then samples the walls
atlas at those renderer UVs and compares to the reference and recorded baked
frame.

This decides between:
  A) baked frame faithfully samples the atlas; the neutral-gray FAIL is a real
     bake mismatch (atlas texel itself differs from the reference),
  B) the baked frame's atlas sampling path maps wrong UVs (sampling bug).

No writes to the project; the UV probe render goes to /tmp.
"""

import bpy
import json
import os
import numpy as np

OUT = '/home/brainiac/projects/breezeos-94/assets/blender/out'
UVRAMP = '/tmp/uv_ramp_probe.png'
bpy.ops.wm.open_mainfile(filepath=os.path.join(OUT, 'breezeos94_production_bake.blend'))
scene = bpy.context.scene

packed = bpy.data.objects['BakedInPlace_walls']

# In-memory UV ramp material on a COPY of the packed object so we never mutate
# the packed surface itself.
copy = packed.copy()
copy.data = packed.data.copy()
scene.collection.objects.link(copy)

probe = bpy.data.materials.new('UV_RAMP_PROBE')
probe.use_nodes = True
t = probe.node_tree
t.nodes.clear()
out = t.nodes.new('ShaderNodeOutputMaterial')
emis = t.nodes.new('ShaderNodeEmission')
texc = t.nodes.new('ShaderNodeTexCoord')
uv = texc.outputs['UV']
mul = t.nodes.new('ShaderNodeVectorMath')
mul.operation = 'MULTIPLY'
mul.inputs[1].default_value = (1.0, 1.0, 1.0)
t.links.new(uv, mul.inputs[0])
t.links.new(mul.outputs[0], emis.inputs['Color'])
t.links.new(emis.outputs['Emission'], out.inputs['Surface'])
copy.data.materials.clear()
copy.data.materials.append(probe)
# Keep the original packed surface from occluding the copy.
packed.hide_render = True

scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 1
scene.render.resolution_x = 1920
scene.render.resolution_y = 1080
scene.render.filepath = UVRAMP
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
bpy.ops.render.render(write_still=True)

img = bpy.data.images.load(UVRAMP)
w, h = img.size[0], img.size[1]
uv_img = np.array(img.pixels, dtype=np.float64).reshape(h, w, 4)[:, :, :3]
bpy.data.images.remove(img)


def srgb8(v):
    v = np.clip(v, 0.0, 1.0)
    return np.where(v <= 0.0031308, v * 12.92, (1.055 * (v ** (1.0 / 2.4)) - 0.055)) * 255.0


def load_rgb(path):
    i2 = bpy.data.images.load(path)
    w, h = i2.size[0], i2.size[1]
    return w, h, np.array(i2.pixels, dtype=np.float64).reshape(h, w, 4)[:, :, :3]


rw, rh, ref = load_rgb(os.path.join(OUT, 'fixed_camera_reference.png'))
bw, bh, baked = load_rgb(os.path.join(OUT, 'fixed_camera_baked.png'))
aw, ah, atlas = load_rgb(os.path.join(OUT, 'atlas_walls.png'))

PIXELS = [(652, 41, 'neutral-center'), (998, 626, 'interior-center'),
          (650, 540, 'wall-mid-bright'), (974, 602, 'interior-corner-tl'),
          (644, 41, 'neutral-approx')]

report = {'samples': 1, 'path': UVRAMP}
for (px, py, label) in PIXELS:
    u = float(uv_img[py, px, 0])
    v = float(uv_img[py, px, 1])
    tx = int(np.clip(u, 0.0, 0.999999) * aw) % aw
    ty = int(np.clip(v, 0.0, 0.999999) * ah) % ah
    texel = srgb8(atlas[ty, tx])
    report[label] = {
        'px_py': [px, py],
        'renderer_uv': [round(u, 4), round(v, 4)],
        'texel_xy': [tx, ty],
        'atlas_texel_8bit': [round(float(c), 1) for c in texel],
        'ref_8bit': [round(float(c), 1) for c in srgb8(ref[py, px])],
        'recorded_baked_8bit': [round(float(c), 1) for c in srgb8(baked[py, px])],
        'ref_vs_atlas_max': round(float(np.max(np.abs(srgb8(ref[py, px]) - texel))), 2),
        'baked_vs_atlas_max': round(float(np.max(np.abs(srgb8(baked[py, px]) - texel))), 2),
    }

print('[UV-RAMP-PROBE] ' + json.dumps(report, indent=2))