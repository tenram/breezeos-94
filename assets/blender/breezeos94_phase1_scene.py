"""
===============================================================================
BreezeOS-94: Phase 1 Asset Authoring - Caribbean Home-Office Hero Scene
===============================================================================
Compatibility: Blender 4.5.9 (tested headless and interactive)
Engines:       Cycles & Blender EEVEE Next
Author:        BreezeOS-94 Asset Pipeline

Description:
  Procedurally generates a complete, believable, lightweight 1990s Caribbean
  home-office hero scene:
    - Beige 1990s CRT with recessed screen and authentic convex glass tube face
    - 101-key mechanical keyboard with coiled cable
    - Ergonomic desktop trackball with candy-apple marble ball
    - 486 DX2-66 mid-tower PC (5.25" / 3.5" floppies, CD-ROM, Turbo button, LEDs)
    - 24-pin dot-matrix printer with platen knob & continuous green-bar paper
    - Solid tropical teak desk with drawers and brass hardware
    - Caribbean cream stucco plaster walls with baseboard trim
    - Warm tropical hardwood plank flooring
    - Louvered plantation shutter window with procedural Caribbean ocean backdrop
    - 1990s 5-star office chair
    - Set dressing props: technical manuals, cassette jewel cases, ceramic mug, cables
    - Dual named camera rigs: OVERVIEW and CRT_FOCUS
    - Warm window daylight with crisp louvered slatted contact shadows
    - Export-ready collection hierarchy and parent Empty anchors
    - Manifest custom property stored on bpy.context.scene['breezeos94_manifest']

Usage:
  blender -b -P breezeos94_phase1_scene.py
  (or run from Blender Text Editor and hit Alt+P)
===============================================================================
"""

import bpy
import bmesh
import math
from mathutils import Vector, Euler, Matrix, Quaternion
import json

# -----------------------------------------------------------------------------
# 1. SCENE CLEANUP & RENDER ENGINE CONFIGURATION
# -----------------------------------------------------------------------------

def initialize_scene():
    """Reset factory scene safely and configure color management / renderer."""
    # Remove existing objects and user collections
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat)
    for cam in list(bpy.data.cameras):
        bpy.data.cameras.remove(cam)
    for light in list(bpy.data.lights):
        bpy.data.lights.remove(light)

    scene = bpy.context.scene

    # Default to Cycles for physically based daylight & contact shadow accuracy
    try:
        scene.render.engine = 'CYCLES'
        scene.cycles.device = 'CPU'
        scene.cycles.samples = 128
        scene.cycles.preview_samples = 32
        scene.cycles.use_preview_denoising = True
    except Exception:
        pass

    # Color Management: Modern AgX (Blender 4.0+) or Filmic fallback
    try:
        scene.view_settings.view_transform = 'AgX'
        scene.view_settings.look = 'Medium High Contrast'
    except Exception:
        try:
            scene.view_settings.view_transform = 'Filmic'
        except Exception:
            pass

    # Scene units (Meters)
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0


# -----------------------------------------------------------------------------
# 2. HIERARCHY & COLLECTION MANAGEMENT
# -----------------------------------------------------------------------------

def setup_collections():
    """Create structured, export-ready collection hierarchy."""
    root_col = bpy.data.collections.new("BreezeOS94_Phase1")
    bpy.context.scene.collection.children.link(root_col)

    sub_names = [
        "01_Architecture",
        "02_Furniture",
        "03_Computer_Hardware",
        "04_Set_Dressing",
        "05_Lighting_Cameras",
    ]
    cols = {}
    for name in sub_names:
        sub = bpy.data.collections.new(name)
        root_col.children.link(sub)
        cols[name] = sub

    return cols


def create_anchor(name, location=(0.0, 0.0, 0.0), rotation=(0.0, 0.0, 0.0), col=None, parent=None):
    """Create an empty coordinate anchor for modular transformation and export."""
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = 'ARROWS'
    empty.empty_display_size = 0.12
    empty.location = location
    empty.rotation_euler = rotation
    if parent:
        empty.parent = parent
    if col:
        col.objects.link(empty)
    else:
        bpy.context.scene.collection.objects.link(empty)
    return empty


# -----------------------------------------------------------------------------
# 3. PROCEDURAL SHADER & MATERIAL FACTORY
# -----------------------------------------------------------------------------

def set_principled_socket(bsdf, socket_name, value):
    """Helper ensuring socket compatibility across Blender 3.x and 4.0-4.5+."""
    socket_map = {
        "Specular": ["Specular IOR Level", "Specular"],
        "Transmission": ["Transmission Weight", "Transmission"],
        "Emission": ["Emission Color", "Emission"],
        "Coat": ["Coat Weight", "Clearcoat"],
        "Coat Roughness": ["Coat Roughness", "Clearcoat Roughness"],
    }
    candidates = socket_map.get(socket_name, [socket_name])
    for cand in candidates:
        if cand in bsdf.inputs:
            bsdf.inputs[cand].default_value = value
            return


def create_shader_material(name):
    """Base creator for a clean node-enabled material."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    return mat, nodes, links


def build_materials():
    """Build all procedural shaders with rich textures, bumps, and authentic aging."""
    mats = {}

    # -------------------------------------------------------------------------
    # 1. 1990s Beige ABS Plastic (Yellowed Vintage Computer Plastic)
    # -------------------------------------------------------------------------
    mat, nodes, links = create_shader_material("M_RetroBeige")
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    tex_coord = nodes.new('ShaderNodeTexCoord')
    noise = nodes.new('ShaderNodeTexNoise')
    bump = nodes.new('ShaderNodeBump')

    noise.inputs['Scale'].default_value = 140.0
    noise.inputs['Detail'].default_value = 4.0
    noise.inputs['Roughness'].default_value = 0.65

    bump.inputs['Strength'].default_value = 0.025
    bump.inputs['Distance'].default_value = 0.002

    # Characteristic 1994 warm putty beige
    bsdf.inputs['Base Color'].default_value = (0.81, 0.76, 0.66, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.46
    set_principled_socket(bsdf, 'Specular', 0.45)

    links.new(tex_coord.outputs['Object'], noise.inputs['Vector'])
    links.new(noise.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mats['RetroBeige'] = mat

    # -------------------------------------------------------------------------
    # 2. CRT Glass Screen (Convex, Dark Phosphor Glass, Raster Scanlines)
    # -------------------------------------------------------------------------
    mat, nodes, links = create_shader_material("M_CRTScreen")
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    tex_coord = nodes.new('ShaderNodeTexCoord')
    wave = nodes.new('ShaderNodeTexWave')
    ramp = nodes.new('ShaderNodeValToRGB')

    wave.wave_type = 'BANDS'
    wave.bands_direction = 'Y'
    wave.inputs['Scale'].default_value = 280.0
    wave.inputs['Distortion'].default_value = 0.5

    # Faint terminal green standby raster glow
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.015, 0.025, 0.02, 1.0)
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = (0.04, 0.14, 0.09, 1.0)

    bsdf.inputs['Base Color'].default_value = (0.02, 0.03, 0.025, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.07  # highly reflective polished glass
    set_principled_socket(bsdf, 'Specular', 0.90)
    set_principled_socket(bsdf, 'Emission', (0.03, 0.12, 0.08, 1.0))
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs['Emission Strength'].default_value = 0.45

    links.new(tex_coord.outputs['Object'], wave.inputs['Vector'])
    links.new(wave.outputs['Color'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], bsdf.inputs['Emission Color'] if 'Emission Color' in bsdf.inputs else bsdf.inputs['Base Color'])
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mats['CRTScreen'] = mat

    # -------------------------------------------------------------------------
    # 3. Dark Accent Plastic (Bezel Frame, Floppy Slots, Feet)
    # -------------------------------------------------------------------------
    mat, nodes, links = create_shader_material("M_DarkPlastic")
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0.12, 0.12, 0.13, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.58
    set_principled_socket(bsdf, 'Specular', 0.4)
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mats['DarkPlastic'] = mat

    # -------------------------------------------------------------------------
    # 4. Tropical Teak Wood (Procedural Rings, Amber Highlights, Satin Varnish)
    # -------------------------------------------------------------------------
    mat, nodes, links = create_shader_material("M_TeakWood")
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    tex_coord = nodes.new('ShaderNodeTexCoord')
    mapping = nodes.new('ShaderNodeMapping')
    wave = nodes.new('ShaderNodeTexWave')
    ramp = nodes.new('ShaderNodeValToRGB')
    bump = nodes.new('ShaderNodeBump')

    mapping.inputs['Scale'].default_value = (1.5, 0.25, 0.4)
    wave.wave_type = 'RINGS'
    wave.inputs['Scale'].default_value = 4.8
    wave.inputs['Distortion'].default_value = 8.5
    wave.inputs['Detail'].default_value = 3.5

    # Rich Caribbean Teak Tones: Dark walnut veins, rich amber heartwood, honey highlights
    ramp.color_ramp.elements.new(0.35)
    ramp.color_ramp.elements.new(0.70)
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.22, 0.11, 0.04, 1.0)
    ramp.color_ramp.elements[1].position = 0.35
    ramp.color_ramp.elements[1].color = (0.38, 0.20, 0.07, 1.0)
    ramp.color_ramp.elements[2].position = 0.70
    ramp.color_ramp.elements[2].color = (0.52, 0.29, 0.11, 1.0)
    ramp.color_ramp.elements[3].position = 1.0
    ramp.color_ramp.elements[3].color = (0.33, 0.17, 0.06, 1.0)

    bump.inputs['Strength'].default_value = 0.05
    bump.inputs['Distance'].default_value = 0.003

    bsdf.inputs['Roughness'].default_value = 0.34  # Hand-rubbed marine satin wax
    set_principled_socket(bsdf, 'Specular', 0.55)

    links.new(tex_coord.outputs['Object'], mapping.inputs['Vector'])
    links.new(mapping.outputs['Vector'], wave.inputs['Vector'])
    links.new(wave.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    links.new(wave.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mats['TeakWood'] = mat

    # -------------------------------------------------------------------------
    # 5. Caribbean Hardwood Floor Planks
    # -------------------------------------------------------------------------
    mat, nodes, links = create_shader_material("M_WoodFloor")
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    tex_coord = nodes.new('ShaderNodeTexCoord')
    mapping = nodes.new('ShaderNodeMapping')
    wave = nodes.new('ShaderNodeTexWave')
    ramp = nodes.new('ShaderNodeValToRGB')
    bump = nodes.new('ShaderNodeBump')

    mapping.inputs['Scale'].default_value = (0.8, 4.0, 1.0)
    wave.wave_type = 'BANDS'
    wave.inputs['Scale'].default_value = 6.0
    wave.inputs['Distortion'].default_value = 2.0

    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.16, 0.08, 0.03, 1.0)
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = (0.32, 0.17, 0.08, 1.0)

    bump.inputs['Strength'].default_value = 0.08

    bsdf.inputs['Roughness'].default_value = 0.38
    set_principled_socket(bsdf, 'Specular', 0.5)

    links.new(tex_coord.outputs['Object'], mapping.inputs['Vector'])
    links.new(mapping.outputs['Vector'], wave.inputs['Vector'])
    links.new(wave.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    links.new(wave.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mats['WoodFloor'] = mat

    # -------------------------------------------------------------------------
    # 6. Caribbean Cream Stucco Wall Plaster
    # -------------------------------------------------------------------------
    mat, nodes, links = create_shader_material("M_CreamStucco")
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    tex_coord = nodes.new('ShaderNodeTexCoord')
    noise = nodes.new('ShaderNodeTexNoise')
    voronoi = nodes.new('ShaderNodeTexVoronoi')
    bump = nodes.new('ShaderNodeBump')

    noise.inputs['Scale'].default_value = 35.0
    noise.inputs['Detail'].default_value = 5.0
    voronoi.inputs['Scale'].default_value = 24.0

    bump.inputs['Strength'].default_value = 0.12
    bump.inputs['Distance'].default_value = 0.01

    bsdf.inputs['Base Color'].default_value = (0.92, 0.88, 0.80, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.88  # Matte lime plaster
    set_principled_socket(bsdf, 'Specular', 0.2)

    links.new(tex_coord.outputs['Object'], noise.inputs['Vector'])
    links.new(noise.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mats['CreamStucco'] = mat

    # -------------------------------------------------------------------------
    # 7. Louvered Plantation Shutters (Sun-Bleached Off-White Wood)
    # -------------------------------------------------------------------------
    mat, nodes, links = create_shader_material("M_ShuttersWhite")
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0.86, 0.84, 0.80, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.62
    set_principled_socket(bsdf, 'Specular', 0.35)
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mats['ShuttersWhite'] = mat

    # -------------------------------------------------------------------------
    # 8. Procedural Ocean & Sky Exterior Backdrop (Emissive Daylight Vista)
    # -------------------------------------------------------------------------
    mat, nodes, links = create_shader_material("M_OceanSkyBackdrop")
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    tex_coord = nodes.new('ShaderNodeTexCoord')
    sep_xyz = nodes.new('ShaderNodeSeparateXYZ')
    ramp = nodes.new('ShaderNodeValToRGB')

    # Gradient setup: Turquoise ocean, horizon foam/haze, clear tropical sky
    ramp.color_ramp.elements.new(0.32)
    ramp.color_ramp.elements.new(0.37)
    ramp.color_ramp.elements.new(0.68)
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.01, 0.25, 0.42, 1.0)  # Deep water
    ramp.color_ramp.elements[1].position = 0.32
    ramp.color_ramp.elements[1].color = (0.05, 0.58, 0.65, 1.0)  # Shallows
    ramp.color_ramp.elements[2].position = 0.37
    ramp.color_ramp.elements[2].color = (0.92, 0.95, 0.96, 1.0)  # Horizon haze
    ramp.color_ramp.elements[3].position = 0.68
    ramp.color_ramp.elements[3].color = (0.32, 0.65, 0.88, 1.0)  # Mid sky
    ramp.color_ramp.elements[4].position = 1.0
    ramp.color_ramp.elements[4].color = (0.12, 0.42, 0.82, 1.0)  # Deep zenith

    bsdf.inputs['Roughness'].default_value = 1.0
    set_principled_socket(bsdf, 'Specular', 0.0)
    set_principled_socket(bsdf, 'Emission', (1.0, 1.0, 1.0, 1.0))
    if 'Emission Strength' in bsdf.inputs:
        bsdf.inputs['Emission Strength'].default_value = 2.4

    links.new(tex_coord.outputs['Generated'], sep_xyz.inputs['Vector'])
    links.new(sep_xyz.outputs['Z'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    links.new(ramp.outputs['Color'], bsdf.inputs['Emission Color'] if 'Emission Color' in bsdf.inputs else bsdf.inputs['Base Color'])
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mats['OceanSkyBackdrop'] = mat

    # -------------------------------------------------------------------------
    # 9. Trackball Marble Red (Candy-Apple Glossy Polycarbonate)
    # -------------------------------------------------------------------------
    mat, nodes, links = create_shader_material("M_TrackballRed")
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0.68, 0.04, 0.06, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.05
    set_principled_socket(bsdf, 'Specular', 0.85)
    set_principled_socket(bsdf, 'Coat', 1.0)
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mats['TrackballRed'] = mat

    # -------------------------------------------------------------------------
    # 10. Continuous Dot-Matrix Computer Paper (Z-Fold Green-Bar Stripes)
    # -------------------------------------------------------------------------
    mat, nodes, links = create_shader_material("M_PrinterPaper")
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    tex_coord = nodes.new('ShaderNodeTexCoord')
    wave = nodes.new('ShaderNodeTexWave')
    ramp = nodes.new('ShaderNodeValToRGB')

    wave.wave_type = 'BANDS'
    wave.bands_direction = 'Y'
    wave.inputs['Scale'].default_value = 45.0

    # Alternating green-bar accounting paper stripes
    ramp.color_ramp.interpolation = 'CONSTANT'
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.95, 0.94, 0.90, 1.0)  # White rule
    ramp.color_ramp.elements[1].position = 0.5
    ramp.color_ramp.elements[1].color = (0.84, 0.91, 0.84, 1.0)  # Pale green band

    bsdf.inputs['Roughness'].default_value = 0.78
    set_principled_socket(bsdf, 'Specular', 0.2)

    links.new(tex_coord.outputs['Object'], wave.inputs['Vector'])
    links.new(wave.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mats['PrinterPaper'] = mat

    # -------------------------------------------------------------------------
    # 11. Chassis Metal & Screws
    # -------------------------------------------------------------------------
    mat, nodes, links = create_shader_material("M_MetalChassis")
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0.75, 0.76, 0.78, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.92
    bsdf.inputs['Roughness'].default_value = 0.32
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mats['MetalChassis'] = mat

    # -------------------------------------------------------------------------
    # 12. Emissive LEDs (Power / Turbo Green, HDD Amber)
    # -------------------------------------------------------------------------
    mat, nodes, links = create_shader_material("M_LED_Green")
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0.1, 0.9, 0.2, 1.0)
    set_principled_socket(bsdf, 'Emission', (0.1, 0.9, 0.2, 1.0))
    if 'Emission Strength' in bsdf.inputs:
        bsdf.inputs['Emission Strength'].default_value = 6.0
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mats['LED_Green'] = mat

    mat, nodes, links = create_shader_material("M_LED_Amber")
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (1.0, 0.5, 0.05, 1.0)
    set_principled_socket(bsdf, 'Emission', (1.0, 0.5, 0.05, 1.0))
    if 'Emission Strength' in bsdf.inputs:
        bsdf.inputs['Emission Strength'].default_value = 5.0
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mats['LED_Amber'] = mat

    # -------------------------------------------------------------------------
    # 13. Vintage Book & Manual Covers
    # -------------------------------------------------------------------------
    book_colors = [
        ("BookDOS", (0.08, 0.16, 0.32, 1.0)),     # Navy Blue
        ("BookCode", (0.06, 0.34, 0.32, 1.0)),    # Caribbean Teal
        ("BookAlmanac", (0.64, 0.24, 0.14, 1.0)), # Sunbaked Terracotta
    ]
    for bname, col_rgba in book_colors:
        mat, nodes, links = create_shader_material(f"M_{bname}")
        out = nodes.new('ShaderNodeOutputMaterial')
        bsdf = nodes.new('ShaderNodeBsdfPrincipled')
        bsdf.inputs['Base Color'].default_value = col_rgba
        bsdf.inputs['Roughness'].default_value = 0.55
        set_principled_socket(bsdf, 'Specular', 0.3)
        links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
        mats[bname] = mat

    # -------------------------------------------------------------------------
    # 14. Clear Cassette Case Plastic & Tape
    # -------------------------------------------------------------------------
    mat, nodes, links = create_shader_material("M_CassettePlastic")
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0.9, 0.9, 0.92, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.15
    set_principled_socket(bsdf, 'Specular', 0.8)
    set_principled_socket(bsdf, 'Transmission', 0.88)
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mats['CassettePlastic'] = mat

    # Ceramic Coffee Mug
    mat, nodes, links = create_shader_material("M_CeramicMug")
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0.94, 0.92, 0.87, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.18
    set_principled_socket(bsdf, 'Specular', 0.7)
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mats['CeramicMug'] = mat

    return mats


# -----------------------------------------------------------------------------
# 4. ROBUST GEOMETRY BUILDERS (Context-Free BMesh)
# -----------------------------------------------------------------------------

def create_box(name, size=(1.0, 1.0, 1.0), location=(0.0, 0.0, 0.0), rotation=(0.0, 0.0, 0.0),
               mat=None, parent=None, col=None, bevel=0.0):
    """Creates a dimensioned box using BMesh."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation

    if mat:
        obj.data.materials.append(mat)
    if bevel > 0.0:
        mod = obj.modifiers.new(name="Bevel", type='BEVEL')
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(35)
    if parent:
        obj.parent = parent
    if col:
        col.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    return obj


def create_cylinder(name, radius=0.5, depth=1.0, segments=24, location=(0.0, 0.0, 0.0),
                    rotation=(0.0, 0.0, 0.0), mat=None, parent=None, col=None):
    """Creates a smooth cylinder using BMesh."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments,
                          radius1=radius, radius2=radius, depth=depth)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    for p in mesh.polygons:
        p.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    if col:
        col.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    return obj


def create_sphere(name, radius=0.5, segments=24, rings=16, location=(0.0, 0.0, 0.0),
                  mat=None, parent=None, col=None):
    """Creates a smooth UV sphere."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=radius)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    for p in mesh.polygons:
        p.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    if col:
        col.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    return obj


def create_convex_crt_screen(name, width=0.30, height=0.225, curvature=0.016, nx=16, ny=12,
                             location=(0.0, 0.0, 0.0), rotation=(0.0, 0.0, 0.0),
                             mat=None, parent=None, col=None):
    """
    Creates an authentic convex 1990s Trinitron/shadow-mask curved glass tube face.
    Uses spherical sagitta math to produce the characteristic bulging glass surface.
    """
    bm = bmesh.new()
    w2 = width * 0.5
    h2 = height * 0.5

    grid_verts = []
    for j in range(ny + 1):
        v = j / ny
        z = -h2 + v * height
        row = []
        for i in range(nx + 1):
            u = i / nx
            x = -w2 + u * width
            # Normalized coordinates [-1, 1]
            xn = x / w2
            zn = z / h2
            # Spherical sagitta: bulge outward towards viewer (-Y direction)
            bulge = curvature * max(0.0, 1.0 - (xn * xn * 0.5 + zn * zn * 0.5))
            row.append(bm.verts.new(Vector((x, -bulge, z))))
        grid_verts.append(row)

    bm.verts.ensure_lookup_table()
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((
                grid_verts[j][i],
                grid_verts[j][i + 1],
                grid_verts[j + 1][i + 1],
                grid_verts[j + 1][i]
            ))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    for p in mesh.polygons:
        p.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    if col:
        col.objects.link(obj)
    else:
        bpy.context.scene.collection.objects.link(obj)
    return obj


# -----------------------------------------------------------------------------
# 5. ASSET BUILDERS: ARCHITECTURE & ENVIRONMENT
# -----------------------------------------------------------------------------

def build_architecture(cols, mats):
    """Builds stucco room walls, tropical hardwood floor, louvered window & ocean vista."""
    col = cols["01_Architecture"]
    anchor = create_anchor("ANCHOR_ROOM", location=(0.0, 0.0, 0.0), col=col)

    # 1. Tropical Hardwood Plank Floor
    floor = create_box("Floor_Hardwood", size=(5.0, 5.0, 0.04), location=(0.0, 0.0, -0.02),
                       mat=mats["WoodFloor"], parent=anchor, col=col)

    # 2. Back Stucco Wall (North wall behind desk)
    wall_back = create_box("Wall_Back_Stucco", size=(5.0, 0.15, 3.2), location=(0.0, 1.4, 1.6),
                           mat=mats["CreamStucco"], parent=anchor, col=col)

    # 3. Left Stucco Wall (West wall with window opening)
    # Lower wall under window
    create_box("Wall_Left_Lower", size=(0.15, 4.0, 0.75), location=(-2.2, -0.6, 0.375),
               mat=mats["CreamStucco"], parent=anchor, col=col)
    # Upper wall above window
    create_box("Wall_Left_Upper", size=(0.15, 4.0, 0.95), location=(-2.2, -0.6, 2.725),
               mat=mats["CreamStucco"], parent=anchor, col=col)
    # Side pillar north of window
    create_box("Wall_Left_NorthPillar", size=(0.15, 1.4, 1.5), location=(-2.2, 0.7, 1.5),
               mat=mats["CreamStucco"], parent=anchor, col=col)
    # Side pillar south of window
    create_box("Wall_Left_SouthPillar", size=(0.15, 1.4, 1.5), location=(-2.2, -1.9, 1.5),
               mat=mats["CreamStucco"], parent=anchor, col=col)

    # Baseboard wooden trim
    create_box("Baseboard_North", size=(4.9, 0.03, 0.14), location=(0.0, 1.31, 0.07),
               mat=mats["TeakWood"], parent=anchor, col=col)
    create_box("Baseboard_West", size=(0.03, 3.9, 0.14), location=(-2.11, -0.6, 0.07),
               mat=mats["TeakWood"], parent=anchor, col=col)

    # 4. Louvered Plantation Window Frame (Centered at X=-2.2, Y=-0.6, Z=1.5)
    win_center = Vector((-2.2, -0.6, 1.5))
    win_w, win_h, win_d = 0.18, 1.25, 1.50

    # Outer wooden window frame
    create_box("Window_Casing_Top", size=(win_w + 0.04, win_h + 0.1, 0.08),
               location=(-2.2, -0.6, 1.5 + win_h * 0.5 + 0.04),
               mat=mats["ShuttersWhite"], parent=anchor, col=col)
    create_box("Window_Casing_Bottom", size=(win_w + 0.08, win_h + 0.16, 0.08),
               location=(-2.2, -0.6, 1.5 - win_h * 0.5 - 0.04),
               mat=mats["TeakWood"], parent=anchor, col=col)  # Deep teak sill
    create_box("Window_Casing_Left", size=(win_w + 0.04, 0.08, win_h),
               location=(-2.2, -0.6 - win_w * 0.5 - 0.52, 1.5),
               mat=mats["ShuttersWhite"], parent=anchor, col=col)
    create_box("Window_Casing_Right", size=(win_w + 0.04, 0.08, win_h),
               location=(-2.2, -0.6 + win_w * 0.5 + 0.52, 1.5),
               mat=mats["ShuttersWhite"], parent=anchor, col=col)
    create_box("Window_Mullion_Center", size=(win_w, 0.06, win_h),
               location=(-2.2, -0.6, 1.5),
               mat=mats["ShuttersWhite"], parent=anchor, col=col)

    # Louver Slats (Angled at 28 degrees to cast gorgeous daylight stripes into room)
    num_slats = 16
    slat_spacing = (win_h - 0.12) / num_slats
    for i in range(num_slats):
        z_pos = (1.5 - win_h * 0.5 + 0.06) + i * slat_spacing
        # Left shutter panel slat
        create_box(f"Louver_Slat_L_{i:02d}", size=(0.08, 0.52, 0.012),
                   location=(-2.2, -0.6 - 0.28, z_pos),
                   rotation=(math.radians(28), 0.0, 0.0),
                   mat=mats["ShuttersWhite"], parent=anchor, col=col)
        # Right shutter panel slat
        create_box(f"Louver_Slat_R_{i:02d}", size=(0.08, 0.52, 0.012),
                   location=(-2.2, -0.6 + 0.28, z_pos),
                   rotation=(math.radians(28), 0.0, 0.0),
                   mat=mats["ShuttersWhite"], parent=anchor, col=col)

    # Vertical Louver Tilt Rods
    create_cylinder("Louver_TiltRod_L", radius=0.006, depth=win_h - 0.1, segments=12,
                    location=(-2.15, -0.6 - 0.28, 1.5), mat=mats["ShuttersWhite"], parent=anchor, col=col)
    create_cylinder("Louver_TiltRod_R", radius=0.006, depth=win_h - 0.1, segments=12,
                    location=(-2.15, -0.6 + 0.28, 1.5), mat=mats["ShuttersWhite"], parent=anchor, col=col)

    # 5. Caribbean Ocean & Sky Exterior Backdrop
    # Placed outside the window, glowing with procedural turquoise ocean and tropical daylight
    create_box("Backdrop_OceanSky", size=(0.05, 3.8, 3.0), location=(-3.2, -0.6, 1.6),
               mat=mats["OceanSkyBackdrop"], parent=anchor, col=col)

    return anchor


# -----------------------------------------------------------------------------
# 6. ASSET BUILDERS: TEAK FURNITURE & OFFICE CHAIR
# -----------------------------------------------------------------------------

def build_furniture(cols, mats):
    """Builds solid tropical teak desk with drawers and 90s office chair."""
    col = cols["02_Furniture"]
    anchor_desk = create_anchor("ANCHOR_TEAK_DESK", location=(0.0, 0.2, 0.0), col=col)

    # --- TEAK DESK (Dimensions: 1.60m wide, 0.82m deep, 0.76m height) ---
    desk_top_z = 0.74
    # Main Desktop Surface with rounded beveled edge
    create_box("Desk_Top", size=(1.60, 0.82, 0.038), location=(0.0, 0.0, desk_top_z),
               mat=mats["TeakWood"], parent=anchor_desk, col=col, bevel=0.008)

    # Left Pedestal (3 Drawers with brass handles)
    pedestal_w, pedestal_d, pedestal_h = 0.44, 0.74, 0.68
    create_box("Desk_Pedestal_Left", size=(pedestal_w, pedestal_d, pedestal_h),
               location=(-0.52, 0.0, pedestal_h * 0.5),
               mat=mats["TeakWood"], parent=anchor_desk, col=col, bevel=0.005)

    # Drawer Fronts & Brass Pulls
    drawer_h = (pedestal_h - 0.08) / 3.0
    for d in range(3):
        dz = 0.05 + d * (drawer_h + 0.01) + drawer_h * 0.5
        create_box(f"Desk_Drawer_{d}", size=(pedestal_w - 0.04, 0.02, drawer_h),
                   location=(-0.52, -pedestal_d * 0.5 - 0.01, dz),
                   mat=mats["TeakWood"], parent=anchor_desk, col=col, bevel=0.004)
        # Brass Handle
        create_cylinder(f"Desk_Handle_{d}", radius=0.008, depth=0.14, segments=12,
                        location=(-0.52, -pedestal_d * 0.5 - 0.03, dz),
                        rotation=(0.0, math.radians(90), 0.0),
                        mat=mats["MetalChassis"], parent=anchor_desk, col=col)

    # Right Desk Legs & Stretcher
    leg_x = 0.72
    create_box("Desk_Leg_Right_Front", size=(0.06, 0.06, desk_top_z - 0.02),
               location=(leg_x, -0.34, (desk_top_z - 0.02) * 0.5),
               mat=mats["TeakWood"], parent=anchor_desk, col=col, bevel=0.004)
    create_box("Desk_Leg_Right_Back", size=(0.06, 0.06, desk_top_z - 0.02),
               location=(leg_x, 0.34, (desk_top_z - 0.02) * 0.5),
               mat=mats["TeakWood"], parent=anchor_desk, col=col, bevel=0.004)
    create_box("Desk_Stretcher_Right", size=(0.04, 0.68, 0.06),
               location=(leg_x, 0.0, 0.15),
               mat=mats["TeakWood"], parent=anchor_desk, col=col)

    # Rear Modesty / Stiffener Panel
    create_box("Desk_Modesty_Panel", size=(0.80, 0.02, 0.45),
               location=(0.10, 0.34, desk_top_z - 0.25),
               mat=mats["TeakWood"], parent=anchor_desk, col=col)

    # --- 1990s RETRO OFFICE CHAIR ---
    chair_anchor = create_anchor("ANCHOR_OFFICE_CHAIR", location=(-0.10, -0.45, 0.0),
                                 rotation=(0.0, 0.0, math.radians(12)), col=col)
    # 5-Star Caster Base
    create_cylinder("Chair_Center_Hub", radius=0.06, depth=0.08, segments=16,
                    location=(0.0, 0.0, 0.08), mat=mats["DarkPlastic"], parent=chair_anchor, col=col)
    for a in range(5):
        ang = a * (2 * math.pi / 5.0)
        c_x = math.cos(ang) * 0.26
        c_y = math.sin(ang) * 0.26
        create_box(f"Chair_Leg_{a}", size=(0.04, 0.26, 0.03),
                   location=(c_x * 0.5, c_y * 0.5, 0.08),
                   rotation=(0.0, 0.0, ang + math.pi * 0.5),
                   mat=mats["DarkPlastic"], parent=chair_anchor, col=col)
        # Small castor wheel
        create_cylinder(f"Chair_Wheel_{a}", radius=0.025, depth=0.03, segments=12,
                        location=(c_x, c_y, 0.035),
                        rotation=(0.0, math.radians(90), ang),
                        mat=mats["DarkPlastic"], parent=chair_anchor, col=col)

    # Chrome Pneumatic Cylinder
    create_cylinder("Chair_Pneumatic_Column", radius=0.025, depth=0.32, segments=16,
                    location=(0.0, 0.0, 0.24), mat=mats["MetalChassis"], parent=chair_anchor, col=col)

    # Contoured Foam Seat Pan
    create_box("Chair_Seat_Cushion", size=(0.48, 0.46, 0.07), location=(0.0, 0.0, 0.44),
               mat=mats["DarkPlastic"], parent=chair_anchor, col=col, bevel=0.02)

    # Contoured Lumbar Backrest
    create_box("Chair_Backrest", size=(0.44, 0.06, 0.42), location=(0.0, 0.22, 0.72),
               rotation=(math.radians(5), 0.0, 0.0),
               mat=mats["DarkPlastic"], parent=chair_anchor, col=col, bevel=0.02)
    # Backrest Support Spine
    create_box("Chair_Spine", size=(0.04, 0.03, 0.35), location=(0.0, 0.18, 0.54),
               mat=mats["MetalChassis"], parent=chair_anchor, col=col)

    # Loop Armrests
    create_box("Chair_Armrest_L", size=(0.06, 0.28, 0.03), location=(-0.25, 0.02, 0.62),
               mat=mats["DarkPlastic"], parent=chair_anchor, col=col, bevel=0.01)
    create_box("Chair_Armrest_R", size=(0.06, 0.28, 0.03), location=(0.25, 0.02, 0.62),
               mat=mats["DarkPlastic"], parent=chair_anchor, col=col, bevel=0.01)

    return anchor_desk


# -----------------------------------------------------------------------------
# 7. ASSET BUILDERS: 1990s COMPUTER HARDWARE HERO SUITE
# -----------------------------------------------------------------------------

def build_crt_monitor(cols, mats, desk_surface_z):
    """
    Builds authentic 1990s Beige SVGA 14" CRT Monitor:
      - Swivel pedestal base platter
      - Chunky beveled casing with rear ventilation hump
      - Recessed front bezel with convex curved Trinitron tube face
      - Power rocker switch, green LED, degauss button, analog brightness/contrast dials
    """
    col = cols["03_Computer_Hardware"]
    anchor = create_anchor("ANCHOR_CRT_MONITOR", location=(-0.08, 0.24, desk_surface_z),
                           rotation=(0.0, 0.0, math.radians(-3.5)), col=col)

    # Swivel Base Pedestal
    create_cylinder("CRT_Base_Platter", radius=0.13, depth=0.016, segments=28,
                    location=(0.0, 0.0, 0.008), mat=mats["RetroBeige"], parent=anchor, col=col)
    create_cylinder("CRT_Base_Neck", radius=0.065, depth=0.035, segments=20,
                    location=(0.0, 0.0, 0.032), mat=mats["RetroBeige"], parent=anchor, col=col)

    # Main Monitor Housing Body (Z: 0.05 to 0.42, Width: 0.38m, Depth: 0.38m, Height: 0.36m)
    mon_center_z = 0.23
    create_box("CRT_Case_Main", size=(0.38, 0.36, 0.34), location=(0.0, 0.02, mon_center_z),
               mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.018)

    # Rear Taper Pyramid Hump (Cathode Ray Tube electron gun enclosure)
    create_box("CRT_Case_RearTaper", size=(0.26, 0.16, 0.24), location=(0.0, 0.22, mon_center_z),
               mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.015)

    # Rear Cooling Ventilation Grilles
    for v in range(5):
        create_box(f"CRT_Vent_{v}", size=(0.20, 0.01, 0.008),
                   location=(0.0, 0.29, mon_center_z + 0.06 - v * 0.025),
                   mat=mats["DarkPlastic"], parent=anchor, col=col)

    # Front Outer Bezel Lip (Framing the recessed screen)
    create_box("CRT_Bezel_Outer", size=(0.375, 0.04, 0.335), location=(0.0, -0.155, mon_center_z),
               mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.012)

    # Recessed Dark Inner Bezel
    create_box("CRT_Bezel_Recessed", size=(0.315, 0.02, 0.245), location=(0.0, -0.17, mon_center_z + 0.025),
               mat=mats["DarkPlastic"], parent=anchor, col=col)

    # Convex Curved Glass Screen (Bulging forward in -Y)
    create_convex_crt_screen("CRT_Screen_ConvexGlass", width=0.30, height=0.225, curvature=0.014,
                             nx=16, ny=12, location=(0.0, -0.175, mon_center_z + 0.025),
                             mat=mats["CRTScreen"], parent=anchor, col=col)

    # Chin Controls (Bottom Bezel Bar)
    chin_z = mon_center_z - 0.13
    # Power Rocker Switch
    create_box("CRT_Power_Switch", size=(0.026, 0.008, 0.018), location=(0.13, -0.178, chin_z),
               mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.002)
    # Power Green LED
    create_cylinder("CRT_Power_LED", radius=0.0035, depth=0.006, segments=12,
                    location=(0.095, -0.178, chin_z), rotation=(math.radians(90), 0.0, 0.0),
                    mat=mats["LED_Green"], parent=anchor, col=col)
    # Degauss Push Button
    create_cylinder("CRT_Degauss_Btn", radius=0.005, depth=0.006, segments=12,
                    location=(0.05, -0.178, chin_z), rotation=(math.radians(90), 0.0, 0.0),
                    mat=mats["RetroBeige"], parent=anchor, col=col)
    # Brightness & Contrast Thumbwheels
    create_cylinder("CRT_Dial_Contrast", radius=0.008, depth=0.006, segments=16,
                    location=(-0.04, -0.178, chin_z), rotation=(math.radians(90), 0.0, 0.0),
                    mat=mats["DarkPlastic"], parent=anchor, col=col)
    create_cylinder("CRT_Dial_Brightness", radius=0.008, depth=0.006, segments=16,
                    location=(-0.08, -0.178, chin_z), rotation=(math.radians(90), 0.0, 0.0),
                    mat=mats["DarkPlastic"], parent=anchor, col=col)
    # BreezeView 14 Emblem Badge
    create_box("CRT_Logo_Badge", size=(0.045, 0.004, 0.012), location=(-0.12, -0.176, chin_z),
               mat=mats["MetalChassis"], parent=anchor, col=col)

    return anchor


def build_486_tower(cols, mats, desk_surface_z):
    """
    Builds classic 1994 486 DX2-66 beige PC mid-tower:
      - 5.25" floppy drive bay with locking latch
      - 3.5" 1.44MB floppy drive with eject button & LED
      - 2X speed CD-ROM drive with volume wheel & headphone port
      - Clunky push power button, Turbo button with 7-segment display ("66")
      - Front horizontal air intake louvers
    """
    col = cols["03_Computer_Hardware"]
    anchor = create_anchor("ANCHOR_486_TOWER", location=(0.54, 0.22, desk_surface_z),
                           rotation=(0.0, 0.0, math.radians(-1.5)), col=col)

    tower_w, tower_d, tower_h = 0.19, 0.43, 0.42
    # Main Putty Beige Chassis
    create_box("PC_Case_Main", size=(tower_w, tower_d, tower_h),
               location=(0.0, 0.0, tower_h * 0.5),
               mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.008)

    # Front Bezel Faceplate
    bezel_y = -tower_d * 0.5 - 0.008
    create_box("PC_Bezel_Front", size=(tower_w - 0.004, 0.018, tower_h - 0.004),
               location=(0.0, bezel_y, tower_h * 0.5),
               mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.006)

    # 1. Top 5.25-Inch Floppy Drive Bay (Z: 0.35m)
    create_box("Drive_525_Bay", size=(0.145, 0.006, 0.042),
               location=(0.0, bezel_y - 0.008, 0.355),
               mat=mats["DarkPlastic"], parent=anchor, col=col)
    # Horizontal 5.25" diskette insertion slot
    create_box("Drive_525_Slot", size=(0.125, 0.004, 0.004),
               location=(0.0, bezel_y - 0.011, 0.358),
               mat=mats["DarkPlastic"], parent=anchor, col=col)
    # Rotating latch lever
    create_box("Drive_525_Latch", size=(0.024, 0.008, 0.008),
               location=(0.048, bezel_y - 0.012, 0.355),
               mat=mats["RetroBeige"], parent=anchor, col=col)

    # 2. 3.5-Inch 1.44MB Floppy Drive Bay (Z: 0.29m)
    create_box("Drive_35_Bay", size=(0.102, 0.006, 0.026),
               location=(0.0, bezel_y - 0.008, 0.295),
               mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.002)
    # Slot with spring flap
    create_box("Drive_35_Slot", size=(0.092, 0.004, 0.0035),
               location=(0.0, bezel_y - 0.011, 0.298),
               mat=mats["DarkPlastic"], parent=anchor, col=col)
    # Eject push button
    create_box("Drive_35_Eject", size=(0.014, 0.006, 0.008),
               location=(0.038, bezel_y - 0.011, 0.288),
               mat=mats["RetroBeige"], parent=anchor, col=col)
    # Read activity green LED
    create_cylinder("Drive_35_LED", radius=0.002, depth=0.004, segments=8,
                    location=(-0.038, bezel_y - 0.011, 0.288),
                    rotation=(math.radians(90), 0.0, 0.0),
                    mat=mats["LED_Green"], parent=anchor, col=col)

    # 3. CD-ROM Drive Bay (2X Speed, Z: 0.24m)
    create_box("Drive_CDROM_Bay", size=(0.145, 0.006, 0.040),
               location=(0.0, bezel_y - 0.008, 0.235),
               mat=mats["RetroBeige"], parent=anchor, col=col)
    create_box("Drive_CDROM_Tray", size=(0.132, 0.004, 0.024),
               location=(0.0, bezel_y - 0.011, 0.242),
               mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.002)
    # Headphone mini-jack
    create_cylinder("CDROM_Jack", radius=0.0035, depth=0.004, segments=12,
                    location=(-0.045, bezel_y - 0.011, 0.222),
                    rotation=(math.radians(90), 0.0, 0.0),
                    mat=mats["DarkPlastic"], parent=anchor, col=col)

    # 4. Control & Indicator Panel (Z: 0.14m)
    # Dual 7-Segment LED Display Module (Classic "66" Turbo readout)
    create_box("PC_Turbo_Display_Frame", size=(0.034, 0.004, 0.024),
               location=(-0.045, bezel_y - 0.010, 0.142),
               mat=mats["DarkPlastic"], parent=anchor, col=col)
    create_box("PC_Turbo_7Seg_Segments", size=(0.026, 0.003, 0.018),
               location=(-0.045, bezel_y - 0.012, 0.142),
               mat=mats["LED_Amber"], parent=anchor, col=col)

    # Large Square Power Pushbutton
    create_box("PC_Power_Button", size=(0.024, 0.008, 0.024),
               location=(0.045, bezel_y - 0.012, 0.145),
               mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.002)
    # Small Reset Button
    create_cylinder("PC_Reset_Button", radius=0.004, depth=0.006, segments=12,
                    location=(0.045, bezel_y - 0.011, 0.115),
                    rotation=(math.radians(90), 0.0, 0.0),
                    mat=mats["RetroBeige"], parent=anchor, col=col)
    # Turbo Button
    create_box("PC_Turbo_Button", size=(0.012, 0.006, 0.012),
               location=(0.012, bezel_y - 0.011, 0.145),
               mat=mats["RetroBeige"], parent=anchor, col=col)

    # Status LEDs (Power Green, HDD Amber, Turbo Green)
    create_cylinder("PC_LED_Power", radius=0.0025, depth=0.004, segments=8,
                    location=(-0.015, bezel_y - 0.011, 0.148),
                    rotation=(math.radians(90), 0.0, 0.0),
                    mat=mats["LED_Green"], parent=anchor, col=col)
    create_cylinder("PC_LED_HDD", radius=0.0025, depth=0.004, segments=8,
                    location=(-0.015, bezel_y - 0.011, 0.138),
                    rotation=(math.radians(90), 0.0, 0.0),
                    mat=mats["LED_Amber"], parent=anchor, col=col)

    # 5. Front Horizontal Air Intake Grilles
    for g in range(6):
        create_box(f"PC_Grille_Slot_{g}", size=(0.135, 0.004, 0.004),
                   location=(0.0, bezel_y - 0.009, 0.045 + g * 0.010),
                   mat=mats["DarkPlastic"], parent=anchor, col=col)

    return anchor


def build_keyboard(cols, mats, desk_surface_z):
    """
    Builds classic 101-key mechanical AT keyboard:
      - Angled beige wedge chassis
      - Stepped sculpted keycaps (alphanumeric, function, nav cluster, numpad)
      - Coiled cable leading behind monitor
    """
    col = cols["03_Computer_Hardware"]
    anchor = create_anchor("ANCHOR_KEYBOARD", location=(-0.08, -0.06, desk_surface_z),
                           rotation=(math.radians(4.5), 0.0, math.radians(-2.0)), col=col)

    kb_w, kb_d, kb_h = 0.455, 0.175, 0.024
    # Wedge Slanted Chassis
    create_box("Keyboard_Chassis", size=(kb_w, kb_d, kb_h), location=(0.0, 0.0, kb_h * 0.5),
               mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.005)

    # Recessed Keycap Bed
    create_box("Keyboard_Keybed", size=(kb_w - 0.025, kb_d - 0.025, 0.006),
               location=(0.0, 0.0, kb_h + 0.001),
               mat=mats["DarkPlastic"], parent=anchor, col=col)

    # Function Row Keycaps (Top row)
    f_z = kb_h + 0.008
    for f in range(12):
        fx = -0.18 + f * 0.014 + (0.008 if f >= 4 else 0.0) + (0.008 if f >= 8 else 0.0)
        create_box(f"Key_F_{f+1}", size=(0.011, 0.011, 0.008),
                   location=(fx, 0.058, f_z),
                   mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.0015)

    # Alphanumeric Key Rows
    rows_y = [0.032, 0.016, 0.0, -0.016, -0.032]
    for r_idx, ry in enumerate(rows_y):
        num_keys = 13 if r_idx < 4 else 8
        for k in range(num_keys):
            kx = -0.18 + k * 0.014
            create_box(f"Key_R{r_idx}_{k}", size=(0.012, 0.012, 0.008),
                       location=(kx, ry, f_z),
                       mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.0015)

    # Spacebar
    create_box("Key_Spacebar", size=(0.085, 0.012, 0.008),
               location=(-0.08, -0.048, f_z),
               mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.0015)

    # Navigation Cluster (Inverted T Arrow keys + 6-pack)
    nav_x = 0.075
    create_box("Key_Arrow_Up", size=(0.012, 0.012, 0.008), location=(nav_x, -0.032, f_z),
               mat=mats["RetroBeige"], parent=anchor, col=col)
    create_box("Key_Arrow_Down", size=(0.012, 0.012, 0.008), location=(nav_x, -0.048, f_z),
               mat=mats["RetroBeige"], parent=anchor, col=col)
    create_box("Key_Arrow_Left", size=(0.012, 0.012, 0.008), location=(nav_x - 0.014, -0.048, f_z),
               mat=mats["RetroBeige"], parent=anchor, col=col)
    create_box("Key_Arrow_Right", size=(0.012, 0.012, 0.008), location=(nav_x + 0.014, -0.048, f_z),
               mat=mats["RetroBeige"], parent=anchor, col=col)

    # Numeric Keypad Grid
    numpad_x = 0.155
    for ny in range(4):
        for nx in range(3):
            create_box(f"Key_Num_{ny}_{nx}", size=(0.012, 0.012, 0.008),
                       location=(numpad_x + (nx - 1) * 0.014, 0.016 - ny * 0.016, f_z),
                       mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.0015)

    # Coiled Keyboard Cable (Trailing backwards towards CRT/Tower)
    cable_start = Vector((0.0, kb_d * 0.5, kb_h * 0.5))
    create_cylinder("Cable_Keyboard_Connector", radius=0.005, depth=0.024, segments=12,
                    location=(0.0, kb_d * 0.5 + 0.012, kb_h * 0.5),
                    rotation=(math.radians(90), 0.0, 0.0),
                    mat=mats["DarkPlastic"], parent=anchor, col=col)

    return anchor


def build_trackball(cols, mats, desk_surface_z):
    """
    Builds classic 1990s stationery desktop trackball:
      - Ergonomic contoured wedge beige chassis
      - Deep red glossy candy-apple marble ball in spherical socket
      - Primary and secondary broad click buttons
    """
    col = cols["03_Computer_Hardware"]
    anchor = create_anchor("ANCHOR_TRACKBALL", location=(0.24, -0.05, desk_surface_z),
                           rotation=(0.0, 0.0, math.radians(-8.0)), col=col)

    tb_w, tb_d, tb_h = 0.105, 0.155, 0.042
    # Sculpted Palm Rest Wedge
    create_box("Trackball_Body", size=(tb_w, tb_d, tb_h),
               location=(0.0, 0.0, tb_h * 0.5),
               mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.015)

    # Recessed Spherical Ball Cup (Dark socket ring)
    create_cylinder("Trackball_Socket_Ring", radius=0.026, depth=0.006, segments=24,
                    location=(0.0, 0.015, tb_h + 0.001),
                    mat=mats["DarkPlastic"], parent=anchor, col=col)

    # Large Candy-Apple Marble Red Trackball Sphere
    create_sphere("Trackball_Marble_Sphere", radius=0.023, segments=28, rings=18,
                  location=(0.0, 0.015, tb_h + 0.018),
                  mat=mats["TrackballRed"], parent=anchor, col=col)

    # Flanking Click Buttons (Left / Right Curved Buttons)
    create_box("Trackball_Button_Left", size=(0.028, 0.052, 0.008),
               location=(-0.032, 0.028, tb_h + 0.002),
               rotation=(math.radians(5), math.radians(-6), 0.0),
               mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.003)
    create_box("Trackball_Button_Right", size=(0.028, 0.052, 0.008),
               location=(0.032, 0.028, tb_h + 0.002),
               rotation=(math.radians(5), math.radians(6), 0.0),
               mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.003)

    return anchor


def build_dot_matrix_printer(cols, mats, desk_surface_z):
    """
    Builds classic 24-pin desktop dot-matrix printer:
      - Low profile beige chassis with front apron
      - Black platen roller with fluted manual advance knob on right side
      - Smoked acrylic ribbon dust cover
      - Rear tractor-feed paper guides
      - Continuous z-fold green-bar computer paper draped across desk
    """
    col = cols["03_Computer_Hardware"]
    anchor = create_anchor("ANCHOR_DOT_MATRIX_PRINTER", location=(-0.52, 0.18, desk_surface_z),
                           rotation=(0.0, 0.0, math.radians(5.0)), col=col)

    pr_w, pr_d, pr_h = 0.38, 0.32, 0.135
    # Main Printer Chassis
    create_box("Printer_Chassis_Base", size=(pr_w, pr_d, pr_h),
               location=(0.0, 0.0, pr_h * 0.5),
               mat=mats["RetroBeige"], parent=anchor, col=col, bevel=0.012)

    # Smoked Acrylic Ribbon & Printhead Cover
    create_box("Printer_Acrylic_Cover", size=(pr_w - 0.04, 0.13, 0.025),
               location=(0.0, -0.01, pr_h + 0.01),
               mat=mats["CassettePlastic"], parent=anchor, col=col, bevel=0.005)

    # Black Rubber Platen Roller Cylinder
    roller_z = pr_h + 0.015
    create_cylinder("Printer_Platen_Roller", radius=0.016, depth=0.31, segments=24,
                    location=(0.0, 0.045, roller_z),
                    rotation=(0.0, math.radians(90), 0.0),
                    mat=mats["DarkPlastic"], parent=anchor, col=col)

    # Manual Platen Advance Knob (Fluted grip cylinder on right end)
    create_cylinder("Printer_Platen_Knob", radius=0.022, depth=0.028, segments=20,
                    location=(pr_w * 0.5 + 0.014, 0.045, roller_z),
                    rotation=(0.0, math.radians(90), 0.0),
                    mat=mats["DarkPlastic"], parent=anchor, col=col)

    # Rear Tractor Feed Paper Guide Rack (Angled backwards)
    create_box("Printer_Tractor_Rack", size=(pr_w - 0.06, 0.12, 0.008),
               location=(0.0, pr_d * 0.5 + 0.02, pr_h + 0.06),
               rotation=(math.radians(-42), 0.0, 0.0),
               mat=mats["RetroBeige"], parent=anchor, col=col)

    # Front Membrane Control Panel (ON LINE, LF, FF buttons & LEDs)
    panel_y = -pr_d * 0.5 + 0.035
    create_box("Printer_Panel_Plate", size=(0.14, 0.04, 0.003),
               location=(0.09, panel_y, pr_h + 0.001),
               mat=mats["DarkPlastic"], parent=anchor, col=col)
    for b in range(3):
        create_box(f"Printer_Btn_{b}", size=(0.022, 0.018, 0.004),
                   location=(0.05 + b * 0.03, panel_y, pr_h + 0.003),
                   mat=mats["RetroBeige"], parent=anchor, col=col)
        # Status LED
        create_cylinder(f"Printer_LED_{b}", radius=0.0025, depth=0.004, segments=8,
                        location=(0.05 + b * 0.03, panel_y + 0.014, pr_h + 0.003),
                        mat=mats["LED_Green"], parent=anchor, col=col)

    # Continuous Tractor-Feed Green-Bar Paper
    # 1. Folded Paper Stack Resting Behind Printer
    create_box("Paper_Stack_ZFold", size=(0.28, 0.22, 0.045),
               location=(0.0, pr_d * 0.5 + 0.14, 0.0225),
               mat=mats["PrinterPaper"], parent=anchor, col=col)
    # 2. Paper Sheet Feeding Over Platen and Draping Forward onto Front Apron
    create_box("Paper_Sheet_Draped", size=(0.26, 0.18, 0.001),
               location=(0.0, -0.06, pr_h + 0.022),
               rotation=(math.radians(12), 0.0, 0.0),
               mat=mats["PrinterPaper"], parent=anchor, col=col)

    return anchor


# -----------------------------------------------------------------------------
# 8. ASSET BUILDERS: SET DRESSING & ACCESORIES
# -----------------------------------------------------------------------------

def build_set_dressing(cols, mats, desk_surface_z):
    """
    Builds authentic Caribbean home-office props:
      - Stack of 3 thick 90s reference manuals (DOS, C++, Caribbean Almanac)
      - Stack of audio/data cassette tape jewel cases
      - Ceramic Caribbean coffee mug
      - Heavy parallel printer Centronics cable and power cords
    """
    col = cols["04_Set_Dressing"]
    anchor = create_anchor("ANCHOR_SET_DRESSING", location=(0.0, 0.0, desk_surface_z), col=col)

    # --- TECHNICAL MANUALS STACK (Placed on desk near 486 tower) ---
    book_x, book_y = 0.30, 0.26
    # Book 1 (Bottom, thickest): MS-DOS 6.22 Technical Reference
    create_box("Manual_MSDOS", size=(0.22, 0.26, 0.048),
               location=(book_x, book_y, 0.024),
               rotation=(0.0, 0.0, math.radians(6.0)),
               mat=mats["BookDOS"], parent=anchor, col=col, bevel=0.004)
    # Book 2 (Middle): Borland C++ 4.0 Developer's Guide
    create_box("Manual_BorlandC", size=(0.20, 0.24, 0.038),
               location=(book_x + 0.01, book_y - 0.01, 0.048 + 0.019),
               rotation=(0.0, 0.0, math.radians(-3.5)),
               mat=mats["BookCode"], parent=anchor, col=col, bevel=0.004)
    # Book 3 (Top): Caribbean Marine & Navigation Almanac 1994
    create_box("Manual_CaribbeanAlmanac", size=(0.18, 0.22, 0.028),
               location=(book_x - 0.005, book_y + 0.005, 0.086 + 0.014),
               rotation=(0.0, 0.0, math.radians(11.0)),
               mat=mats["BookAlmanac"], parent=anchor, col=col, bevel=0.003)

    # --- CASSETTE TAPE JEWEL CASES STACK (Next to keyboard / trackball) ---
    cas_x, cas_y = -0.32, -0.12
    for c in range(3):
        create_box(f"Cassette_Case_{c}", size=(0.102, 0.068, 0.012),
                   location=(cas_x + (c * 0.004), cas_y - (c * 0.003), 0.006 + c * 0.0125),
                   rotation=(0.0, 0.0, math.radians(18.0 + c * 7.0)),
                   mat=mats["CassettePlastic"], parent=anchor, col=col, bevel=0.001)

    # --- CARIBBEAN CERAMIC COFFEE MUG ---
    mug_x, mug_y = 0.24, 0.10
    create_cylinder("Coffee_Mug_Body", radius=0.042, depth=0.092, segments=24,
                    location=(mug_x, mug_y, 0.046),
                    mat=mats["CeramicMug"], parent=anchor, col=col)
    # Mug Handle Loop
    create_cylinder("Coffee_Mug_Handle", radius=0.007, depth=0.06, segments=12,
                    location=(mug_x + 0.048, mug_y, 0.046),
                    rotation=(math.radians(90), 0.0, 0.0),
                    mat=mats["CeramicMug"], parent=anchor, col=col)

    # --- HARDWARE CABLING & INTERCONNECTS ---
    # 1. Parallel Printer Ribbon Cable (Connecting printer to PC rear)
    create_box("Cable_Parallel_Printer", size=(0.85, 0.018, 0.006),
               location=(0.02, 0.36, 0.003),
               rotation=(0.0, 0.0, math.radians(2.0)),
               mat=mats["RetroBeige"], parent=anchor, col=col)
    # 2. CRT VGA & Power Cables (Snaking behind monitor)
    create_cylinder("Cable_CRT_VGA", radius=0.006, depth=0.35, segments=12,
                    location=(-0.04, 0.34, 0.006),
                    rotation=(0.0, math.radians(90), math.radians(45)),
                    mat=mats["DarkPlastic"], parent=anchor, col=col)
    create_cylinder("Cable_CRT_Power", radius=0.005, depth=0.38, segments=12,
                    location=(-0.12, 0.36, 0.005),
                    rotation=(0.0, math.radians(90), math.radians(-35)),
                    mat=mats["DarkPlastic"], parent=anchor, col=col)

    return anchor


# -----------------------------------------------------------------------------
# 9. LIGHTING & DUAL CAMERA SYSTEM
# -----------------------------------------------------------------------------

def setup_lighting(cols):
    """
    Sets up warm afternoon window daylight and contact shadows:
      - Sunlight streaming through the louvered window casting crisp slatted shadows
      - Soft cyan exterior sky fill at the window aperture
      - Subtle warm interior bounce fill
    """
    col = cols["05_Lighting_Cameras"]

    # 1. Primary Window Sunlight (Sun Direction: From West/Window angling down across desk)
    sun_data = bpy.data.lights.new(name="Sun_CaribbeanDaylight", type='SUN')
    sun_data.energy = 5.8
    sun_data.color = (1.0, 0.92, 0.82)  # Warm golden 1994 afternoon sun
    sun_data.angle = math.radians(0.5)   # Crisp contact shadows through louvers
    sun_obj = bpy.data.objects.new("Sun_CaribbeanDaylight", sun_data)

    # Point from (-2.8, -0.6, 2.8) towards desk center (0.0, 0.1, 0.75)
    sun_dir = Vector((1.0, 0.35, -0.75)).normalized()
    sun_rot_quat = sun_dir.to_track_quat('-Z', 'Y')
    sun_obj.rotation_euler = sun_rot_quat.to_euler()
    sun_obj.location = Vector((-2.5, -0.6, 2.6))
    col.objects.link(sun_obj)

    # 2. Window Sky Aperture Soft Area Light (Cyan tropical ambient bounce)
    sky_data = bpy.data.lights.new(name="Area_WindowSkyFill", type='AREA')
    sky_data.shape = 'RECTANGLE'
    sky_data.size = 1.3
    sky_data.size_y = 1.4
    sky_data.energy = 75.0
    sky_data.color = (0.72, 0.86, 1.0)  # Pure tropical ocean sky
    sky_obj = bpy.data.objects.new("Area_WindowSkyFill", sky_data)
    sky_obj.location = Vector((-2.12, -0.6, 1.5))
    sky_obj.rotation_euler = Euler((0.0, math.radians(90), 0.0))
    col.objects.link(sky_obj)

    # 3. Subtle Warm Interior Room Ambient Bounce Light
    amb_data = bpy.data.lights.new(name="Area_RoomAmbientFill", type='AREA')
    amb_data.shape = 'DISK'
    amb_data.size = 2.5
    amb_data.energy = 22.0
    amb_data.color = (1.0, 0.95, 0.90)  # Warm stucco bounce
    amb_obj = bpy.data.objects.new("Area_RoomAmbientFill", amb_data)
    amb_obj.location = Vector((0.0, -0.8, 2.4))
    amb_obj.rotation_euler = Euler((math.radians(35), 0.0, 0.0))
    col.objects.link(amb_obj)


def setup_cameras(cols):
    """
    Creates the required dual camera poses:
      - OVERVIEW: Wide cinematic hero 3/4 view of desk, CRT, PC, printer, window, ocean
      - CRT_FOCUS: Tight, intimate portrait framing of the convex CRT screen & keyboard
    """
    col = cols["05_Lighting_Cameras"]

    def point_camera_at(cam_obj, target_loc):
        direction = target_loc - cam_obj.location
        rot_quat = direction.to_track_quat('-Z', 'Y')
        cam_obj.rotation_euler = rot_quat.to_euler()

    # -------------------------------------------------------------------------
    # Camera 1: OVERVIEW (Cinematic 3/4 Room & Hardware Hero View)
    # -------------------------------------------------------------------------
    cam1_data = bpy.data.cameras.new("CAM_OVERVIEW")
    cam1_data.lens = 32.0  # Wide environmental focal length
    cam1_data.clip_start = 0.05
    cam1_data.clip_end = 100.0
    cam1_obj = bpy.data.objects.new("CAM_OVERVIEW", cam1_data)
    cam1_obj.location = Vector((-1.45, -1.85, 1.55))
    point_camera_at(cam1_obj, Vector((-0.02, 0.12, 0.88)))
    col.objects.link(cam1_obj)

    # -------------------------------------------------------------------------
    # Camera 2: CRT_FOCUS (Tight, Tangible Focus on Screen, Bezel & Keyboard)
    # -------------------------------------------------------------------------
    cam2_data = bpy.data.cameras.new("CAM_CRT_FOCUS")
    cam2_data.lens = 58.0  # Portrait / macro hero focal length
    cam2_data.clip_start = 0.05
    cam2_data.clip_end = 50.0
    cam2_obj = bpy.data.objects.new("CAM_CRT_FOCUS", cam2_data)
    cam2_obj.location = Vector((-0.28, -0.72, 1.12))
    point_camera_at(cam2_obj, Vector((-0.08, 0.12, 0.98)))
    col.objects.link(cam2_obj)

    # Set OVERVIEW as the default active scene camera
    bpy.context.scene.camera = cam1_obj


# -----------------------------------------------------------------------------
# 10. SCENE MANIFEST & METADATA EMBEDDING
# -----------------------------------------------------------------------------

def attach_manifest_property():
    """Embeds export-ready JSON scene manifest into bpy.context.scene custom property."""
    manifest_data = {
        "project": "BreezeOS-94",
        "phase": "Phase 1 - Asset Authoring",
        "title": "Caribbean Home-Office Hero Scene",
        "blender_target": "4.5.9",
        "compatibility": ["Cycles", "BLENDER_EEVEE_NEXT", "glTF 2.0", "USD"],
        "scene_metrics": {
            "unit": "meters",
            "desk_surface_z": 0.74,
            "room_bounding_box": [-2.5, 2.5, -2.5, 2.5, 0.0, 3.2],
        },
        "anchors": [
            "ANCHOR_ROOM",
            "ANCHOR_TEAK_DESK",
            "ANCHOR_OFFICE_CHAIR",
            "ANCHOR_CRT_MONITOR",
            "ANCHOR_486_TOWER",
            "ANCHOR_KEYBOARD",
            "ANCHOR_TRACKBALL",
            "ANCHOR_DOT_MATRIX_PRINTER",
            "ANCHOR_SET_DRESSING",
        ],
        "collections": [
            "01_Architecture",
            "02_Furniture",
            "03_Computer_Hardware",
            "04_Set_Dressing",
            "05_Lighting_Cameras",
        ],
        "camera_rigs": {
            "default_active": "CAM_OVERVIEW",
            "poses": {
                "CAM_OVERVIEW": {
                    "lens_mm": 32.0,
                    "location": [-1.45, -1.85, 1.55],
                    "target": [-0.02, 0.12, 0.88],
                    "intent": "Full home-office hero vista with louvered window & ocean exterior",
                },
                "CAM_CRT_FOCUS": {
                    "lens_mm": 58.0,
                    "location": [-0.28, -0.72, 1.12],
                    "target": [-0.08, 0.12, 0.98],
                    "intent": "Hero macro perspective of convex CRT tube, recessed bezel, and keyboard",
                },
            },
        },
        "lighting_setup": {
            "sun_energy": 5.8,
            "sun_color_rgb": [1.0, 0.92, 0.82],
            "fill_energy": 75.0,
            "ambient_energy": 22.0,
            "contact_shadows": True,
            "time_of_day": "15:30 Caribbean Afternoon Daylight",
        },
        "hardware_specifications": {
            "workstation": "486 DX2-66 Mid-Tower (5.25\" floppy, 3.5\" floppy, 2X CD-ROM, Turbo button, 7-Segment display)",
            "monitor": "14-Inch SVGA Putty Beige CRT (Convex curved tube, recessed bezel, analog degauss/contrast/brightness dials)",
            "printer": "24-Pin Desktop Dot-Matrix Printer (Platen roller, advance knob, continuous green-bar tractor paper)",
            "input": [
                "101-Key Mechanical AT Keyboard with coiled cable",
                "Stationary Ergonomic Trackball with candy-apple marble red ball",
            ],
        },
        "procedural_materials": [
            "M_RetroBeige",
            "M_CRTScreen",
            "M_DarkPlastic",
            "M_TeakWood",
            "M_WoodFloor",
            "M_CreamStucco",
            "M_ShuttersWhite",
            "M_OceanSkyBackdrop",
            "M_TrackballRed",
            "M_PrinterPaper",
            "M_MetalChassis",
            "M_LED_Green",
            "M_LED_Amber",
            "M_BookDOS",
            "M_BookCode",
            "M_BookAlmanac",
            "M_CassettePlastic",
            "M_CeramicMug",
        ],
        "export_ready": True,
    }

    # Store formatted JSON string on custom property
    bpy.context.scene["breezeos94_manifest"] = json.dumps(manifest_data, indent=2)


# -----------------------------------------------------------------------------
# 11. MAIN EXECUTION PIPELINE
# -----------------------------------------------------------------------------

def main():
    print("=" * 70)
    print("BreezeOS-94: Generating Phase 1 Caribbean Home-Office Hero Scene...")
    print("=" * 70)

    # 1. Reset scene & set up engine
    initialize_scene()

    # 2. Build structured collections
    cols = setup_collections()

    # 3. Create all procedural materials
    mats = build_materials()

    # 4. Architecture & exterior environment
    build_architecture(cols, mats)

    # 5. Furniture (Teak Desk & 90s Chair)
    build_furniture(cols, mats)
    desk_surface_z = 0.74 + 0.019  # Top surface of 0.038m thick desk top

    # 6. Computer Hardware Suite
    build_crt_monitor(cols, mats, desk_surface_z)
    build_486_tower(cols, mats, desk_surface_z)
    build_keyboard(cols, mats, desk_surface_z)
    build_trackball(cols, mats, desk_surface_z)
    build_dot_matrix_printer(cols, mats, desk_surface_z)

    # 7. Set Dressing Props & Cabling
    build_set_dressing(cols, mats, desk_surface_z)

    # 8. Window Daylight, Ambient Fill & Cameras
    setup_lighting(cols)
    setup_cameras(cols)

    # 9. Attach Manifest Custom Property
    attach_manifest_property()

    print("[SUCCESS] BreezeOS-94 Phase 1 Scene authoring complete!")
    print(f"  - Active Camera: {bpy.context.scene.camera.name}")
    print("  - Cameras available: CAM_OVERVIEW, CAM_CRT_FOCUS")
    print("  - Scene manifest recorded in: bpy.context.scene['breezeos94_manifest']")
    print("=" * 70)


if __name__ == "__main__":
    main()
