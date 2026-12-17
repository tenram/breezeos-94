"""
===============================================================================
BreezeOS-94: Phase 1 headless export driver (F01A)
===============================================================================
Builds the Caribbean home-office hero scene, renders both approved camera
rigs, saves the .blend source, and emits:

  - breezeos94_manifest.json          raw authoring manifest (Blender custom prop)
  - breezeos94-asset-manifest.json    runtime AssetManifest (Contract §9 / §11)
  - render_overview.png               real Cycles render, CAM_OVERVIEW
  - render_crt_focus.png              real Cycles render, CAM_CRT_FOCUS
  - breezeos94_phase1.blend           saved scene source

Usage:
  blender -b -P export_phase1.py -- --out assets/blender/out

The scene content lives in breezeos94_phase1_scene.py; this driver only
configures the headless render, saving, and manifest emission. It never
fabricates images or manifest claims: every runtime entry points at a real
file this run produced.
===============================================================================
"""

import sys
import os
import json
import runpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
SCENE_SCRIPT = os.path.join(SCRIPT_DIR, "breezeos94_phase1_scene.py")

OUT_DIR = None
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for i, arg in enumerate(argv):
    if arg == '--out' and i + 1 < len(argv):
        OUT_DIR = argv[i + 1]
if OUT_DIR is None:
    OUT_DIR = os.path.join(SCRIPT_DIR, 'out')
if not os.path.isabs(OUT_DIR):
    OUT_DIR = os.path.normpath(os.path.join(os.getcwd(), OUT_DIR))
os.makedirs(OUT_DIR, exist_ok=True)

# --- Load Blender after argv normalization ---------------------------------
import bpy

# 1. Author the approved scene (runs main() from the scene module).
ns = runpy.run_path(SCENE_SCRIPT, run_name='breezeos94_scene_module')
ns['main']()

scene = bpy.context.scene

# 2. Proof render settings: Cycles CPU, 64 samples, 1280x720 PNG.
RES_X, RES_Y = 1280, 720
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 64
scene.render.resolution_x = RES_X
scene.render.resolution_y = RES_Y
scene.render.image_settings.file_format = 'PNG'

CAMERA_ID = {
    'CAM_OVERVIEW': ('overview-render', 'render_overview'),
    'CAM_CRT_FOCUS': ('crt-focus-render', 'render_crt_focus'),
}
MATERIAL_BINDING = {
    'CAM_OVERVIEW': {'materialName': 'Window_Backdrop', 'binding': 'lit-live', 'textureSet': None, 'illumination': 'scene-lights'},
    'CAM_CRT_FOCUS': {'materialName': 'CRT_Screen', 'binding': 'lit-live', 'textureSet': None, 'illumination': 'scene-lights'},
}

rendered = {}
for cam_name in ('CAM_OVERVIEW', 'CAM_CRT_FOCUS'):
    cam_obj = bpy.data.objects.get(cam_name)
    if cam_obj is None:
        raise SystemExit(f'pipeline failed: camera {cam_name} missing after scene build')
    asset_id, stem = CAMERA_ID[cam_name]
    scene.camera = cam_obj
    scene.render.filepath = os.path.join(OUT_DIR, stem)
    bpy.ops.render.render(write_still=True)
    rendered[cam_name] = {'id': asset_id, 'file': stem + '.png'}

# 3. Save the .blend source.
blend_path = os.path.join(OUT_DIR, 'breezeos94_phase1.blend')
bpy.ops.wm.save_as_mainfile(filepath=blend_path)

# 4. Emit the raw authoring manifest (straight from the Blender custom prop).
manifest_raw = scene.get('breezeos94_manifest')
if not manifest_raw:
    raise SystemExit('pipeline failed: scene manifest custom property missing after scene build')
authoring = json.loads(manifest_raw)
authoring_path = os.path.join(OUT_DIR, 'breezeos94_manifest.json')
with open(authoring_path, 'w', encoding='utf-8') as f:
    json.dump(authoring, f, indent=2)

# 5. Emit the runtime AssetManifest. Every locator is a real file this run wrote.
entries = []
for cam_name, info in rendered.items():
    cam_obj = bpy.data.objects[cam_name]
    entries.append({
        'id': info['id'],
        'kind': 'texture',
        'locator': info['file'],
        'provenance': (
            f'BreezeOS-94 Blender source assets/blender/breezeos94_phase1_scene.py '
            f'({cam_name}, Cycles CPU, 64 samples, AgX)'
        ),
        'rights': 'project-internal procedural original — BreezeOS-94',
        'dimensions': [RES_X, RES_Y],
        'orientation': None,
        'materials': [MATERIAL_BINDING[cam_name]],
        'dependencies': ['breezeos94_manifest.json'],
        'exportSettings': {
            'engine': scene.render.engine,
            'samples': str(scene.cycles.samples),
            'device': 'CPU',
            'viewTransform': scene.view_settings.view_transform,
            'resolution': f'{RES_X}x{RES_Y}',
            'image_format': 'PNG',
            'camera': cam_name,
            'lens_mm': str(cam_obj.data.lens),
        },
        'anchors': [],
        'variants': ['proof-720p'],
    })

runtime = {'assets': entries}
runtime_path = os.path.join(OUT_DIR, 'breezeos94-asset-manifest.json')
with open(runtime_path, 'w', encoding='utf-8') as f:
    json.dump(runtime, f, indent=2)

result = {
    'status': 'PASS',
    'blend': blend_path,
    'renders': {k: v['file'] for k, v in rendered.items()},
    'authoring_manifest': authoring_path,
    'runtime_manifest': runtime_path,
    'assets': len(entries),
}
print('[F01A-PIPELINE] ' + json.dumps(result, indent=2))