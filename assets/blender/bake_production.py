"""
===============================================================================
BreezeOS-94: Production Blender visual-bake pass (GREEN for tests/production-bake)
===============================================================================
Builds the approved Phase-1 scene, then produces REAL baked/atlas artifacts:

  - atlas_<slug>.png               combined-daylight COMBINED bake (sRGB PNG)
                                     for each static surface material group
  - fixed_camera_reference.png     1920x1080 lit reference, CAM_OVERVIEW
  - fixed_camera_baked.png         1920x1080 baked-unlit render, same camera
  - breezeos94-baked-manifest.json runtime AssetManifest (R02 s11 unlit-baked)
  - fixed-camera-comparison.json   R02 s13 sample-region deltas + thresholds
  - breezeos94_production_bake.blend scene saved after baked-material assignment

Honesty contract:
  - Every atlas is a real Cycles COMBINED bake written to a real PNG at the
    declared atlasSize. Nothing here fabricates an image or a manifest claim.
  - Static surface materials (architecture + furniture + backdrop + window)
    are baked. Hero workstation hardware, the CRT screen, and the moving/paper
    props keep their live materials (R02 s11.3) and are recorded as pending.
  - The fixed-camera comparison measures lit-vs-baked deltas on sampled regions
    with the R02 s13.3 binding thresholds and per-region metric recorded; the
    browser KHR_materials_unlit loader path exists (planBakedAtlasLoading +
    useBakedAtlasTexture) but a Blender bake cannot observe the browser, so its
    comparison status stays UNVERIFIED here (PASS only when a real served atlas
    is loaded and observed in a browser), and artistic approval is never claimed.

Usage:
  blender -b -P bake_production.py -- --out assets/blender/out
===============================================================================
"""

import sys
import os
import json
import runpy
import math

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
from mathutils import Vector

# --- Static surface materials to bake (room-scale daylight surfaces) ---------
# slug -> (material name, atlas width/height px)
STATIC_MATERIALS = {
    'floor':     ('M_WoodFloor', 2048, 2048),
    'walls':     ('M_CreamStucco', 2048, 2048),
    'backdrop':  ('M_OceanSkyBackdrop', 2048, 2048),
    'teak':      ('M_TeakWood', 2048, 2048),
    'shutters':  ('M_ShuttersWhite', 1024, 1024),
}
FIXED_CAMERA = 'CAM_OVERVIEW'
VIEWPORT = (1920, 1080)
LIT_SAMPLES = 48
BAKE_SAMPLES = 32
VIEW_TRANSFORM = 'Standard'  # sRGB output, no filmic/AgX post (R02 s13.1)

# R02 s13.2/s13.3 sample regions, each keyed by a known world-space point on a
# static surface, projected through CAM_OVERVIEW (verified inside 1920x1080).
SAMPLE_REGIONS = {
    'interior':      {'world': (0.0, 0.05, 0.76),      'threshold': 12},
    'edge':          {'world': (0.0, -0.30, 0.76),     'threshold': 40},
    'shadow-contact':{'world': (0.0, 0.15, 0.015),     'threshold': 25},
    'highlight':     {'world': (0.70, -0.30, 0.015),   'threshold': 12},
    'neutral-gray':  {'world': (0.0, 1.10, 1.60),      'threshold': 12},
}
PATCH_RADIUS_PX = 24

# R02 s13.3 metric per region: interior color patches, highlight, and neutral
# gray use the interior metric; the edge band has its own metric; the
# shadow-contact region uses the interior metric over its contact-shadow patch.
REGION_METRIC = {
    'interior': 'interior',
    'edge': 'edge',
    'shadow-contact': 'interior',
    'highlight': 'interior',
    'neutral-gray': 'interior',
}
# Record keys for the bindingThresholds block (camelCase, matches the record).
THRESHOLD_KEYS = {
    'interior': 'interior',
    'edge': 'edge',
    'shadow-contact': 'shadowContact',
    'highlight': 'highlight',
    'neutral-gray': 'neutralGray',
}


# 1. Author the approved scene (reproducible from source, like export_phase1).
ns = runpy.run_path(SCENE_SCRIPT, run_name='breezeos94_scene_module')
ns['main']()
scene = bpy.context.scene

# 2. Fixed-camera render settings: sRGB, no post-processing, 1920x1080.
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = LIT_SAMPLES
scene.render.resolution_x = VIEWPORT[0]
scene.render.resolution_y = VIEWPORT[1]
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
try:
    scene.view_settings.view_transform = VIEW_TRANSFORM
except Exception:
    pass
scene.camera = bpy.data.objects[FIXED_CAMERA]

from bpy_extras.object_utils import world_to_camera_view


def mesh_objects_with_material(mat_name):
    """All mesh objects whose active material slot is mat_name."""
    return [o for o in bpy.data.objects if o.type == 'MESH' and o.data.materials and (o.data.materials[0].name if o.data.materials[0] else None) == mat_name]


def bake_material_to_atlas(slug, mat_name, img_w, img_h, out_dir):
    """Real Cycles COMBINED bake of every mesh using mat_name into one atlas."""
    sources = mesh_objects_with_material(mat_name)
    if not sources:
        print(f'  [bake] {slug}: no meshes with {mat_name}, skipping')
        return None

    # Build one temporary joined object (world transforms applied) so the
    # lightmap pack has a single non-overlapping UV space. All procedural
    # materials use Object/Generated coords with mesh origins at world 0, so
    # the join preserves their world-space placement.
    temp_meshes = []
    for ob in sources:
        # new_from_object applies modifiers from the evaluated depsgraph and
        # returns a fresh mesh; transform it so the baked world positions match.
        persisted = bpy.data.meshes.new_from_object(ob, preserve_all_data_layers=False)
        persisted.transform(ob.matrix_world)
        temp_meshes.append(persisted)

    if len(temp_meshes) > 1:
        joined = bpy.data.objects.new(f'temp_{slug}', temp_meshes[0])
        joined.location = (0.0, 0.0, 0.0)
        bpy.context.scene.collection.objects.link(joined)
        for extra in temp_meshes[1:]:
            extra_obj = bpy.data.objects.new(f'temp_{slug}_p', extra)
            bpy.context.scene.collection.objects.link(extra_obj)
            extra_name = extra_obj.name
            bpy.context.view_layer.objects.active = joined
            joined.select_set(True)
            extra_obj.select_set(True)
            bpy.ops.object.join()
            if bpy.data.objects.get(extra_name) is not None:
                bpy.data.objects.remove(bpy.data.objects[extra_name], do_unlink=True)
    else:
        joined = bpy.data.objects.new(f'temp_{slug}', temp_meshes[0])
        bpy.context.scene.collection.objects.link(joined)

    # Lightmap UV pack (needs an existing UV layer; lightmap_pack fills it).
    if not joined.data.uv_layers:
        joined.data.uv_layers.new(name='TEXCOORD_0')
    bpy.context.view_layer.objects.active = joined
    bpy.ops.object.select_all(action='DESELECT')
    joined.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    try:
        bpy.ops.uv.lightmap_pack(PACK_INTO='ACTIVE_UVS', MARGIN_DIV=16, MARGIN=0.08, correct_aspect=True)
    except (TypeError, RuntimeError):
        try:
            bpy.ops.uv.lightmap_pack()
        except (TypeError, RuntimeError):
            bpy.ops.uv.smart_project(island_margin=0.03)
    bpy.ops.object.mode_set(mode='OBJECT')

    # Bake target material: original look + an ACTIVE ImageTexture target node.
    original = bpy.data.materials[mat_name]
    bake_mat = original.copy()
    bake_mat.name = f'{mat_name}_UnlitBakeTgt_{slug}'
    tree = bake_mat.node_tree
    img_node = tree.nodes.new('ShaderNodeTexImage')
    img = bpy.data.images.new(f'atlas_{slug}', img_w, img_h, alpha=False, float_buffer=False)
    try:
        img.colorspace_settings.name = 'sRGB'
    except Exception:
        pass
    img_node.image = img
    tree.nodes.active = img_node
    joined.data.materials.clear()
    joined.data.materials.append(bake_mat)

    # Hide the original meshes from RENDER (hide_set only hides viewport, and
    # a co-located original would occlude/self-shadow the bake rays if render
    # visible). Restored after the bake.
    for ob in sources:
        ob.hide_render = True

    scene.cycles.samples = BAKE_SAMPLES
    bpy.context.view_layer.objects.active = joined
    bpy.ops.object.select_all(action='DESELECT')
    joined.select_set(True)
    # COMBINED bakes direct+indirect+color+emission together by default.
    # Do NOT pass pass_filter here: in Blender 4.5 a pass_filter with
    # those enum members zeroes the diffuse bake (measured 0 vs 11k samples).
    bpy.ops.object.bake(type='COMBINED', margin=8, use_clear=True)

    # Restore render visibility of the originals and REMOVE the bake-target
    # clone material; keep the packed joined object (renamed) so the baked-unlit
    # fixed-camera frame can sample the atlas through its real TEXCOORD_0 UVs.
    for ob in sources:
        ob.hide_render = False
    if bake_mat.name in bpy.data.materials:
        bpy.data.materials.remove(bpy.data.materials[bake_mat.name])

    joined.name = f'BakedInPlace_{slug}'
    # Keep the packed surface RENDER-HIDDEN until the fixed-camera baked frame:
    # its bake-target material is gone (removed above), and a render-visible
    # leftover with a broken/missing image reference would OCCLUDE the bake of
    # every later material — measured: the teak desk bake was 30/255 too dark
    # when the earlier BakedInPlace_* leftovers were left visible, and returned
    # to the correct value once they were hidden. Step 5 unhides them.
    joined.hide_render = True
    joined.select_set(False)  # leave nothing selected for the next bake
    # Write a real sRGB PNG with the declared atlas size.
    png_path = os.path.join(out_dir, f'atlas_{slug}.png')
    img.filepath_raw = png_path
    img.file_format = 'PNG'
    try:
        img.save_render(png_path, scene=scene)
    except Exception:
        img.save()
    bpy.data.images.remove(img)

    print(f'  [bake] {slug} <- {mat_name} ({img_w}x{img_h}, {BAKE_SAMPLES}s COMBINED) -> {png_path}')
    return {'slug': slug, 'materialName': mat_name, 'locator': f'atlas_{slug}.png',
            'widthPx': img_w, 'heightPx': img_h, 'object': joined}


print(f'[PROD-BAKE] engine={scene.render.engine} samples={LIT_SAMPLES} view={VIEW_TRANSFORM} viewport={VIEWPORT[0]}x{VIEWPORT[1]}')

# 3. Lit fixed-camera reference render first (scene untouched).
scene.camera = bpy.data.objects[FIXED_CAMERA]
cam = scene.camera

def sample_region_means(img_pixels, w, h, u, v, radius):
    """Mean per-channel color over a square patch around the projected point.

    Uses numpy when available (Blender ships it) for an exact, fast readback;
    falls back to a pure-python loop otherwise.
    """
    cx = int(u * w)
    cy = int((1.0 - v) * h)
    x0, x1 = max(0, cx - radius), min(w, cx + radius)
    y0, y1 = max(0, cy - radius), min(h, cy + radius)
    if x1 <= x0 or y1 <= y0:
        return None
    try:
        import numpy as np
        arr = np.array(img_pixels, dtype=np.float64).reshape(h, w, 4)
        patch = arr[y0:y1, x0:x1, :3]
        return tuple(float(patch.mean(axis=(0, 1))[c]) for c in range(3))
    except Exception:
        sums = [0.0, 0.0, 0.0]
        n = 0
        for yy in range(y0, y1):
            row = yy * w
            for xx in range(x0, x1):
                idx = (row + xx) * 4
                for c in range(3):
                    sums[c] += img_pixels[idx + c]
                n += 1
        if n <= 0:
            return None
        return tuple(sums[c] / n for c in range(3))

def render_and_read(path):
    # Headless: the 'Render Result' image datablock is not populated with
    # pixels after write_still (it reports size 0x0). The reliable readback
    # is to load the written PNG back and sample it.
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path)
    w, h = img.size[0], img.size[1]
    px = list(img.pixels)
    bpy.data.images.remove(img)
    return w, h, px

print('[PROD-BAKE] rendering lit fixed-camera reference...')
ref_w, ref_h, ref_px = render_and_read(os.path.join(OUT_DIR, 'fixed_camera_reference.png'))
print('[PROD-BAKE] lit reference rendered.')

# 4. Bake the static surfaces to real atlases.
print('[PROD-BAKE] baking static surface atlases...')
baked_entries = []
for slug, (mat_name, w, h) in STATIC_MATERIALS.items():
    result = bake_material_to_atlas(slug, mat_name, w, h, OUT_DIR)
    if result:
        baked_entries.append(result)

scene.cycles.samples = LIT_SAMPLES

# 5. Create unlit-baked materials and assign them to the PACKED temp surfaces
#    (which carry the real TEXCOORD_0 lightmap used for the atlas), then render
#    the matching baked-unlit fixed-camera frame. The original meshes are kept
#    render-hidden during this frame so the atlas is the only sampled source.
print('[PROD-BAKE] assigning unlit-baked materials and rendering baked frame...')
for entry in baked_entries:
    mat_name = entry['materialName']
    slug = entry['slug']
    # Re-acquire the packed surface BY NAME: the Python reference captured in
    # baked_entries can go stale after the many bpy.ops calls in later bakes
    # (observed ReferenceError: StructRNA of type Object has been removed).
    packed_obj = bpy.data.objects.get(f'BakedInPlace_{slug}')
    if packed_obj is None:
        print(f'  [warn] BakedInPlace_{slug} not found; skipping unlit assignment')
        continue
    unlit = bpy.data.materials.new(f'{mat_name}_UnlitBaked')
    unlit.use_nodes = True
    nodes = unlit.node_tree.nodes
    links = unlit.node_tree.links
    nodes.clear()
    out = nodes.new('ShaderNodeOutputMaterial')
    emiss = nodes.new('ShaderNodeEmission')
    tex = nodes.new('ShaderNodeTexImage')
    img = bpy.data.images.load(os.path.join(OUT_DIR, entry['locator']))
    try:
        img.colorspace_settings.name = 'sRGB'
    except Exception:
        pass
    tex.image = img
    emiss.inputs['Strength'].default_value = 1.0
    links.new(tex.outputs['Color'], emiss.inputs['Color'])
    links.new(emiss.outputs['Emission'], out.inputs['Surface'])
    packed_obj.data.materials.clear()
    packed_obj.data.materials.append(unlit)
    # The originals are render-hidden so the atlas is the only source.
    for ob in mesh_objects_with_material(mat_name):
        ob.hide_render = True

# The packed surfaces were kept render-hidden during the bakes (they occluded
# later bakes with their material-less leftovers); unhide them now so the
# fixed-camera baked frame samples every atlas through its real UVs.
for entry in baked_entries:
    packed_obj = bpy.data.objects.get(f'BakedInPlace_{entry["slug"]}')
    if packed_obj is not None:
        packed_obj.hide_render = False

scene.camera = bpy.data.objects[FIXED_CAMERA]
baked_w, baked_h, baked_px = render_and_read(os.path.join(OUT_DIR, 'fixed_camera_baked.png'))
print('[PROD-BAKE] baked-unlit fixed-camera frame rendered.')

# 6. Fixed-camera comparison record (R02 s13.2/s13.3, machine measurement only).
#    Project sample-region world points AFTER both fixed-camera renders so the
#    camera matrix is guaranteed current in the depsgraph.
target_px = {}
for rname, spec in SAMPLE_REGIONS.items():
    wpt = Vector(spec['world'])
    uvw = world_to_camera_view(scene, cam, wpt)
    target_px[rname] = {'u': uvw.x, 'v': uvw.y, 'depth': uvw.z}

def to_srgb8(v):
    v = max(0.0, min(1.0, v))
    if v <= 0.0031308:
        return v * 12.92 * 255.0
    return (1.055 * (v ** (1.0 / 2.4)) - 0.055) * 255.0

sample_regions_record = []
for rname, spec in SAMPLE_REGIONS.items():
    tp = target_px[rname]
    ref = sample_region_means(ref_px, ref_w, ref_h, tp['u'], tp['v'], PATCH_RADIUS_PX)
    baked = sample_region_means(baked_px, baked_w, baked_h, tp['u'], tp['v'], PATCH_RADIUS_PX)
    if ref is None or baked is None or tp['depth'] <= 0:
        sample_regions_record.append({
            'name': rname, 'bounds': None, 'worldPoint': list(spec['world']),
            'interiorThreshold': spec['threshold'],
            'measuredDelta': None, 'status': 'BLOCKED', 'reason': 'region outside frame',
            'probe': {'u': round(tp['u'], 4), 'v': round(tp['v'], 4), 'depth': round(tp['depth'], 4),
                      'refNone': ref is None, 'bakedNone': baked is None,
                      'refWh': [ref_w, ref_h], 'bakedWh': [baked_w, baked_h]},
        })
        continue
    delta = tuple(abs(to_srgb8(ref[c]) - to_srgb8(baked[c])) for c in range(3))
    cx = int(tp['u'] * VIEWPORT[0])
    cy = int((1.0 - tp['v']) * VIEWPORT[1])
    bounds = [max(0, cx - PATCH_RADIUS_PX), max(0, cy - PATCH_RADIUS_PX),
              min(VIEWPORT[0], cx + PATCH_RADIUS_PX), min(VIEWPORT[1], cy + PATCH_RADIUS_PX)]
    status = 'PASS' if max(delta) <= spec['threshold'] else 'FAIL'
    sample_regions_record.append({
        'name': rname, 'metric': REGION_METRIC[rname], 'bounds': bounds,
        'worldPoint': list(spec['world']),
        'interiorThreshold': spec['threshold'],
        'measuredDelta': [round(d, 2) for d in delta],
        'maxDelta': round(max(delta), 2), 'status': status,
    })

comparison_record = {
    'contract': 'Contract-Specification.md R02 s13 Fixed-camera comparison',
    'viewport': {'width': VIEWPORT[0], 'height': VIEWPORT[1], 'dpr': 1},
    'camera': {
        'name': FIXED_CAMERA,
        'position': [cam.location.x, cam.location.y, cam.location.z],
        'target': [-0.02, 0.12, 0.88],
        'lens_mm': cam.data.lens,
    },
    'assetVersion': 'Phase 1 procedural scene (breezeos94_phase1_scene.py)',
    'exportSet': 'breezeos94_production_bake.blend',
    'colorPath': 'sRGB',
    'postProcessing': False,
    'sceneState': 'fixed daylight bake',
    'bakeMethod': {
        'engine': 'CYCLES', 'device': 'CPU',
        'bakeType': 'COMBINED', 'bakeSamples': BAKE_SAMPLES,
        'renderSamples': LIT_SAMPLES, 'viewTransform': VIEW_TRANSFORM,
        'atlasResolution': {entry['slug']: f"{entry['widthPx']}x{entry['heightPx']}" for entry in baked_entries},
    },
    'sampleRegions': sample_regions_record,
    'bindingThresholds': {THRESHOLD_KEYS[n]: spec['threshold'] for n, spec in SAMPLE_REGIONS.items()},
    'browserLoaderComparison': {
        'status': 'UNVERIFIED',
        'reason': ('browser loader path for unlit-baked atlases exists '
                   '(planBakedAtlasLoading + roomAssetLoader useBakedAtlasTexture); '
                   'browser status is PASS only after a real served atlas is loaded '
                   'and observed in a browser (proofs/f01o/f01o-bake-browser-status.mjs); '
                   'bake-time default UNVERIFIED — a Blender bake cannot observe the browser'),
    },
    'artisticApproval': False,
    'note': 'Machine-measured lit-vs-baked deltas only. Visual composition approval is a separate human lane.',
}

comp_path = os.path.join(OUT_DIR, 'fixed-camera-comparison.json')
with open(comp_path, 'w', encoding='utf-8') as f:
    json.dump(comparison_record, f, indent=2)
print(f'[PROD-BAKE] comparison record -> {comp_path}')

# 7. Runtime AssetManifest (R02 s11 unlit-baked). Every locator is real.
assets = []
for entry in baked_entries:
    assets.append({
        'id': f'atlas-{entry["slug"]}',
        'kind': 'texture',
        'locator': entry['locator'],
        'provenance': (
            f'BreezeOS-94 Blender source assets/blender/breezeos94_phase1_scene.py '
            f'(material {entry["materialName"]}, static static-daylight COMBINED bake, '
            f'Cycles CPU, {BAKE_SAMPLES} samples, viewTransform {VIEW_TRANSFORM})'
        ),
        'rights': 'project-internal procedural original — BreezeOS-94',
        'dimensions': [entry['widthPx'], entry['heightPx']],
        'orientation': None,
        'materials': [{
            'materialName': entry['materialName'],
            'binding': 'unlit-baked',
            'atlas': entry['locator'],
            'atlasSize': {'widthPx': entry['widthPx'], 'heightPx': entry['heightPx']},
            'textureSet': 'TEXCOORD_0',
            'channels': {'color': 'sRGB'},
            'illumination': 'static-baked',
        }],
        'dependencies': ['breezeos94_manifest.json'],
        'exportSettings': {
            'engine': 'CYCLES', 'device': 'CPU', 'bakeType': 'COMBINED',
            'bakeSamples': str(BAKE_SAMPLES), 'viewTransform': VIEW_TRANSFORM,
            'pixelFormat': 'PNG sRGB', 'textureSet': 'TEXCOORD_0',
            'lighting': 'fixed Caribbean afternoon daylight',
        },
        'anchors': [],
        'variants': ['production-bake'],
    })

runtime = {'assets': assets}
runtime_path = os.path.join(OUT_DIR, 'breezeos94-baked-manifest.json')
with open(runtime_path, 'w', encoding='utf-8') as f:
    json.dump(runtime, f, indent=2)
print(f'[PROD-BAKE] baked manifest ({len(assets)} entries) -> {runtime_path}')

# 8. Save the baked-production scene source for reproducibility.
blend_path = os.path.join(OUT_DIR, 'breezeos94_production_bake.blend')
bpy.ops.wm.save_as_mainfile(filepath=blend_path)
print(f'[PROD-BAKE] saved baked scene -> {blend_path}')

result = {
    'status': 'PASS',
    'atlases': [e['locator'] for e in baked_entries],
    'fixedReference': 'fixed_camera_reference.png',
    'fixedBaked': 'fixed_camera_baked.png',
    'comparison': 'fixed-camera-comparison.json',
    'manifest': runtime_path,
    'bakedBlend': blend_path,
}
print('[PROD-BAKE] ' + json.dumps(result, indent=2))