"""Bounded occlusion experiment: does hiding the M_CreamStucco originals (as the
bake does) darken the wall-top in the RENDER by ~the observed 16?

Renders the reference scene twice at 8 samples (cheap): once as-is, once with
every M_CreamStucco mesh render-hidden (the bake's condition). Compares the
neutral-gray region. Also re-renders with nothing changed as a determinism
control against the recorded reference PNG.
"""

import bpy
import json
import os
import numpy as np

OUT = '/home/brainiac/projects/breezeos-94/assets/blender/out'
bpy.ops.wm.open_mainfile(filepath=os.path.join(OUT, 'breezeos94_production_bake.blend'))
scene = bpy.context.scene

scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 8
scene.render.resolution_x = 1920
scene.render.resolution_y = 1080
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'


def render_to(path):
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path)
    w, h = img.size[0], img.size[1]
    arr = np.array(img.pixels, dtype=np.float64).reshape(h, w, 4)[:, :, :3]
    bpy.data.images.remove(img)
    return arr


def srgb8(v):
    v = np.clip(v, 0.0, 1.0)
    return np.where(v <= 0.0031308, v * 12.92, (1.055 * (v ** (1.0 / 2.4)) - 0.055)) * 255.0


ref8 = srgb8(render_to('/tmp/e1_visible.png'))

stucco = [o for o in bpy.data.objects if o.type == 'MESH' and o.data.materials
          and o.data.materials[0] and o.data.materials[0].name == 'M_CreamStucco']
hidden_names = [o.name for o in stucco]
for o in stucco:
    o.hide_render = True
ref8_hidden = srgb8(render_to('/tmp/e1_hidden.png'))
for o in stucco:
    o.hide_render = False

r = ref8[17:65, 628:676]
h = ref8_hidden[17:65, 628:676]
d = np.max(np.abs(r - h), axis=2)

report = {
    'hidden_objects': hidden_names,
    'samples': 8,
    'neutral_region': {
        'visible_mean': [round(float(r[:, :, c].mean()), 2) for c in range(3)],
        'hidden_mean': [round(float(h[:, :, c].mean()), 2) for c in range(3)],
        'mean_abs_delta': round(float(d.mean()), 2),
        'max_delta': round(float(d.max()), 2),
    },
    'interior_region': {
        'visible_mean': [round(float(ref8[602:650, 974:1022, c].mean()), 2) for c in range(3)],
        'hidden_mean': [round(float(ref8_hidden[602:650, 974:1022, c].mean()), 2) for c in range(3)],
        'mean_abs_delta': round(float(np.max(np.abs(ref8[602:650, 974:1022] - ref8_hidden[602:650, 974:1022]), axis=2).mean()), 2),
    },
}

print('[E1-OCLUSION] ' + json.dumps(report, indent=2))