// Imported-room material pass: map the GLB's flat-color materials onto real
// authored texture layers, and generate the UVs those layers need.
//
// Honesty boundary (matches the task: "do not claim bake fidelity if not"):
// the exported `breezeos94_phase1.glb` carries NO images and NO TEXCOORD_0 UV
// attribute on any primitive (verified by inspection of the GLB JSON), so the
// served baked atlases (bound to TEXCOORD_0 in the baked manifest) are NOT
// UV-compatible with the imported meshes. This module therefore uses the
// EQUIVALENT AUTHORED maps the procedural room already serves (honey-oak
// floor, lime-washed stucco, teak wood, Caribbean beach) and generates a
// box/planar projection UV set per mesh so those maps display. No Blender
// lightmap pixel reprojection is claimed, and no glTF/UV fabrication happens
// on disk — the UVs are authored at load time in the browser.
import * as THREE from 'three';

// The GLB materials that carry a real authored map, keyed by the exact
// material names exported in breezeos94_phase1.glb.
export type ImportedMaterialLayer =
  | 'floor'
  | 'stucco'
  | 'teak'
  | 'backdrop'
  | 'crt-screen';

export const IMPORTED_MATERIAL_LAYERS: Record<string, ImportedMaterialLayer> = {
  M_WoodFloor: 'floor',
  M_CreamStucco: 'stucco',
  M_TeakWood: 'teak',
  M_OceanSkyBackdrop: 'backdrop',
  M_CRTScreen: 'crt-screen',
};

export const IMPORTED_MATERIAL_HONESTY_NOTE =
  'equivalent authored maps via load-time box-projection UVs; the GLB export dropped TEXCOORD_0, so the served baked atlases are not UV-applied; no bake fidelity is claimed';

// Generate a `uv` attribute by projecting the geometry's world-space positions
// along each vertex's dominant face normal (box/planar projection), normalized
// per axis over the mesh's own world-space extent. Per-face axis selection
// keeps tileable maps aligned on flat surfaces (floor = top-down, walls and
// the backdrop = face-on, desk = box faces) without any per-mesh authoring.
// Idempotent: skips geometry that already carries a uv attribute.
export function projectWorldUvs(
  geometry: THREE.BufferGeometry,
  matrixWorld: THREE.Matrix4
): void {
  if (geometry.getAttribute('uv')) return;
  const pos = geometry.getAttribute('position');
  const nor = geometry.getAttribute('normal');
  if (!pos || !nor) return;
  const count = pos.count;
  const m = matrixWorld.elements;

  const px = new Float32Array(count);
  const py = new Float32Array(count);
  const pz = new Float32Array(count);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < count; i++) {
    const lx = pos.getX(i), ly = pos.getY(i), lz = pos.getZ(i);
    const wx = m[0] * lx + m[4] * ly + m[8] * lz + m[12];
    const wy = m[1] * lx + m[5] * ly + m[9] * lz + m[13];
    const wz = m[2] * lx + m[6] * ly + m[10] * lz + m[14];
    px[i] = wx; py[i] = wy; pz[i] = wz;
    if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
    if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
    if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
  }
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;
  const spanZ = maxZ - minZ || 1;
  const nx = (v: number) => (v - minX) / spanX;
  const ny = (v: number) => (v - minY) / spanY;
  const nz = (v: number) => (v - minZ) / spanZ;

  const uv = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    let u = 0, v = 0;
    if (ay >= ax && ay >= az) {
      u = nx(px[i]); v = nz(pz[i]); // top/bottom faces: planar top-down
    } else if (ax >= az) {
      u = nz(pz[i]); v = ny(py[i]); // +/-X faces: planar side
    } else {
      u = nx(px[i]); v = ny(py[i]); // +/-Z faces: planar side
    }
    uv[i * 2] = Math.max(0, Math.min(1, u));
    uv[i * 2 + 1] = Math.max(0, Math.min(1, v));
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

// Which layer a mesh's material name maps to, if any.
export function importedLayerForMaterial(materialName: string): ImportedMaterialLayer | null {
  if (IMPORTED_MATERIAL_LAYERS[materialName]) return IMPORTED_MATERIAL_LAYERS[materialName];
  if (/floor|hardwood/i.test(materialName)) return 'floor';
  if (/stucco|wall|cream/i.test(materialName)) return 'stucco';
  if (/teak|desk|drawer|wood/i.test(materialName)) return 'teak';
  if (/backdrop|ocean|sky|window/i.test(materialName)) return 'backdrop';
  if (/crt.*screen|screen.*crt/i.test(materialName)) return 'crt-screen';
  return null;
}