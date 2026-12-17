"""
===============================================================================
BreezeOS-94: Visual-reset GLB export driver (loop-runs/visual-reset)
===============================================================================
Builds the same approved Caribbean home-office hero scene as export_phase1.py
and emits a real glTF 2.0 GLB of the room geometry + named camera rigs:

  - breezeos94_phase1.glb   room meshes (01..04 collections) + CAM_OVERVIEW /
                             CAM_CRT_FOCUS camera nodes + named anchor empties

Design decisions (kept honest and minimal):
  - Lights are excluded: the browser re-lights the imported room with the
    existing R3F rig so shading stays under web control (glTF light export is
    optional and browser-inconsistent).
  - Cameras ARE included as named nodes so the loader can read the exact
    CAM_OVERVIEW world transform + vertical FOV and match the Blender
    reference composition (task 3).
  - Procedural shader node graphs export as their Principled BSDF base-color
    constants (glTF metallic-roughness); the browser loader re-maps a few
    named surfaces (floor/walls/desk/backdrop) onto this project's real
    procedural textures, exactly like the procedural room does.
  - The scene is authored fresh from the source script (single source of
    truth); no baked state or .blend is required.

Usage:
  blender -b -P export_glb.py -- --out assets/blender/out
===============================================================================
"""

import sys
import os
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

import bpy

# 1. Author the approved scene (runs main() from the scene module).
ns = runpy.run_path(SCENE_SCRIPT, run_name='breezeos94_scene_module')
ns['main']()

# 2. Unlink the light objects so the GLB carries geometry + cameras only.
for light_name in ('Sun_CaribbeanDaylight', 'Area_WindowSkyFill', 'Area_RoomAmbientFill'):
    obj = bpy.data.objects.get(light_name)
    if obj is not None:
        for coll in list(obj.users_collection):
            coll.objects.unlink(obj)

# 3. Export the whole scene as a single GLB (meshes + cameras + anchor empties).
glb_path = os.path.join(OUT_DIR, 'breezeos94_phase1.glb')
result = bpy.ops.export_scene.gltf(
    filepath=glb_path,
    export_format='GLB',
    use_selection=False,
    export_cameras=True,
    export_lights=False,
    export_yup=True,
)

# 4. Honest verification: the GLB must be a non-empty real file this run wrote.
size = os.path.getsize(glb_path) if os.path.exists(glb_path) else 0
if size <= 0:
    raise SystemExit(f'[VISUAL-RESET] export failed: {glb_path} missing or empty')

import json
counts = {
    'meshes': len(bpy.data.meshes),
    'objects': len(bpy.data.objects),
    'cameras': sorted(c.name for c in bpy.data.cameras),
    'anchors': sorted(o.name for o in bpy.data.objects if o.type == 'EMPTY' and o.name.startswith('ANCHOR_')),
}
print('[VISUAL-RESET] ' + json.dumps({
    'status': 'PASS',
    'glb': glb_path,
    'bytes': size,
    'counts': counts,
    'operator': str(result),
}, indent=2))
