// Baked-room material layer — RED-first contract tests.
//
// Wires the D17 verified baked-atlas path (`planBakedAtlasLoading` +
// `useBakedAtlasTexture`) onto REAL browser room surfaces through an OPTIONAL
// layer that activates ONLY when both preconditions hold:
//
//   (1) the real atlas is present (loader plan says `real`), AND
//   (2) the target surface has a compatible UV surface (a real UV attribute
//       in the recorded texture set TEXCOORD_0).
//
// Otherwise the procedural fallback stays explicit with a recorded reason.
// Honesty boundaries enforced here:
//   - The layer only touches DECLARED surfaces (a registry mapping a room
//     mesh to a baked material). It never auto-applies an atlas to arbitrary
//     geometry, and it never plans a lit-live material (CRT screen slot).
//   - A `real` plan records the UV-fidelity note: the atlas maps through the
//     surface's own TEXCOORD_0 UV attribute and is NOT a Blender-lightmap
//     pixel reprojection. No glTF/UV mapping is fabricated, and no visual
//     composition approval is claimed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import {
  planBakedAtlasLoading,
  validateAssetManifest,
  type AssetManifest,
} from '../src/runtime/assetManifest.ts';
import {
  BAKED_ROOM_UV_FIDELITY_NOTE,
  hasUvSurface,
  planBakedRoomMaterials,
  type BakedRoomMaterialPlan,
  type BakedRoomSurfaceSpec,
} from '../src/runtime/bakedRoomMaterial.ts';
import { bakedUnlitMaterial } from '../src/components/room/roomAssetLoader.ts';

const OUT = 'assets/blender/out';
const BAKED_MANIFEST = join(OUT, 'breezeos94-baked-manifest.json');

function bakedManifest(): AssetManifest {
  const parsed = validateAssetManifest(JSON.parse(readFileSync(BAKED_MANIFEST, 'utf8')));
  assert.equal(parsed.ok, true, parsed.ok ? '' : parsed.errors.join('; '));
  return (parsed as { ok: true; manifest: AssetManifest }).manifest;
}

function realPresentFiles(manifest: AssetManifest): Set<string> {
  const present = new Set<string>();
  for (const entry of manifest.assets) {
    if (existsSync(join(OUT, entry.locator))) present.add(entry.locator);
    for (const m of entry.materials) {
      if (m.binding === 'unlit-baked' && existsSync(join(OUT, m.atlas))) present.add(m.atlas);
    }
  }
  return present;
}

const WALL = { surfaceId: 'room-back-wall', materialName: 'M_CreamStucco' } as const;
const FLOOR = { surfaceId: 'room-floor', materialName: 'M_WoodFloor' } as const;
const UV = (count = 4) => ({ count });

test('hasUvSurface is true only when the geometry carries a real UV attribute', () => {
  assert.equal(hasUvSurface({ count: 4 }), true, 'a surface with UVs qualifies');
  assert.equal(hasUvSurface({ count: 0 }), false, 'zero UVs is not a compatible UV surface');
  assert.equal(hasUvSurface(null), false, 'null geometry is not a UV surface');
  assert.equal(hasUvSurface(undefined), false, 'missing geometry is not a UV surface');
});

test('planBakedRoomMaterials activates a registered surface only when the atlas is real AND the surface has a UV surface', () => {
  const manifest = bakedManifest();
  const present = realPresentFiles(manifest);
  const plan = planBakedRoomMaterials(manifest, present, [WALL, FLOOR], { 'room-back-wall': UV(), 'room-floor': UV() });

  const wall = plan.find((p) => p.surfaceId === 'room-back-wall');
  const floor = plan.find((p) => p.surfaceId === 'room-floor');
  assert.ok(wall && floor, 'both registered surfaces are planned');
  assert.equal(wall?.state, 'real', 'back wall (M_CreamStucco) activates with the real walls atlas');
  assert.equal(floor?.state, 'real', 'floor (M_WoodFloor) activates with the real floor atlas');
  assert.equal(wall?.atlas, 'atlas_walls.png', 'the wall plan carries the recorded atlas');
  assert.equal(floor?.atlas, 'atlas_floor.png', 'the floor plan carries the recorded atlas');
});

test('a surface without a UV attribute falls back with reason no-uv-surface (never fabricated)', () => {
  const manifest = bakedManifest();
  const present = realPresentFiles(manifest);
  const plan = planBakedRoomMaterials(manifest, present, [WALL], { 'room-back-wall': null });
  const wall = plan[0];
  assert.equal(wall?.state, 'fallback', 'no UV attribute => explicit fallback');
  assert.equal(wall?.reason, 'no-uv-surface');
});

test('a surface whose material has no unlit-baked atlas falls back with reason unmatched-material', () => {
  const manifest = bakedManifest();
  const present = realPresentFiles(manifest);
  const bogus: BakedRoomSurfaceSpec = { surfaceId: 'room-ceiling', materialName: 'M_NeverBaked' };
  const plan = planBakedRoomMaterials(manifest, present, [bogus], { 'room-ceiling': UV() });
  assert.equal(plan[0]?.state, 'fallback');
  assert.equal(plan[0]?.reason, 'unmatched-material', 'a material absent from the baked manifest is never promoted');
});

test('a surface whose atlas file is absent falls back with reason missing-atlas (no fabrication)', () => {
  const manifest = bakedManifest();
  // Present set contains entry locators but NOT the wall atlas.
  const noWalls = new Set<string>();
  for (const entry of manifest.assets) {
    if (existsSync(join(OUT, entry.locator))) noWalls.add(entry.locator);
  }
  noWalls.delete('atlas_walls.png');
  const plan = planBakedRoomMaterials(manifest, noWalls, [WALL], { 'room-back-wall': UV() });
  assert.equal(plan[0]?.state, 'fallback');
  assert.equal(plan[0]?.reason, 'missing-atlas', 'an absent atlas is never promoted to real');
});

test('the baked-room layer only touches declared surfaces (unregistered surfaces are not planned)', () => {
  const manifest = bakedManifest();
  const present = realPresentFiles(manifest);
  // Only the wall is registered; the floor (real atlas, real UVs) is NOT.
  const plan = planBakedRoomMaterials(manifest, present, [WALL], { 'room-back-wall': UV(), 'room-floor': UV() });
  assert.equal(plan.length, 1, 'exactly the declared surface is planned');
  assert.equal(plan[0]?.surfaceId, 'room-back-wall');
});

test('a real plan records the UV-fidelity honesty note (no Blender-lightmap reprojection claim)', () => {
  const manifest = bakedManifest();
  const present = realPresentFiles(manifest);
  const plan = planBakedRoomMaterials(manifest, present, [WALL], { 'room-back-wall': UV() });
  assert.equal(plan[0]?.state, 'real');
  assert.equal(plan[0]?.note, BAKED_ROOM_UV_FIDELITY_NOTE);
  assert.ok(BAKED_ROOM_UV_FIDELITY_NOTE.length > 0, 'the honesty note is present, not empty');
});

test('the layer never plans a lit-live material (CRT screen slot stays out of the baked-room layer)', () => {
  const manifest = bakedManifest();
  const present = realPresentFiles(manifest);
  const crtSpec: BakedRoomSurfaceSpec = { surfaceId: 'crt-screen', materialName: 'CRT_Screen' };
  const plan = planBakedRoomMaterials(manifest, present, [crtSpec], { 'crt-screen': UV() });
  assert.equal(plan[0]?.state, 'fallback', 'a lit-live surface is never baked-room real');
  assert.equal(plan[0]?.reason, 'unmatched-material', 'lit-live has no unlit-baked atlas binding');
});

test('bakedUnlitMaterial returns an unlit material: MeshBasicMaterial, toneMapped false, map set', () => {
  const tex = new THREE.Texture();
  const mat = bakedUnlitMaterial(tex);
  assert.ok(mat instanceof THREE.MeshBasicMaterial, 'unlit baked surface uses MeshBasicMaterial');
  assert.equal(mat.toneMapped, false, 'no browser lighting re-illuminates a static baked surface (R02 s11.1.4)');
  assert.equal(mat.map, tex, 'the real atlas is the map');
});

test('integration: the real baked manifest + real files + registered back wall/floor with real UVs plan real; CRT slot untouched', () => {
  const manifest = bakedManifest();
  const present = realPresentFiles(manifest);
  const plan = planBakedRoomMaterials(manifest, present, [WALL, FLOOR], { 'room-back-wall': UV(), 'room-floor': UV() });
  assert.equal(plan.length, 2);
  assert.ok(plan.every((p) => p.state === 'real'), 'both declared room surfaces plan real against the real artifacts');

  // The loader-path agreement: the baked-room layer reuses the same real/fallback
  // decision as the verified loader (planBakedAtlasLoading).
  const atlasPlan = planBakedAtlasLoading(manifest, present);
  const atlasByName = new Map(atlasPlan.map((p) => [p.materialName, p.state]));
  for (const p of plan) {
    assert.equal(p.state, atlasByName.get(p.materialName), `baked-room state agrees with the loader plan for ${p.materialName}`);
  }

  // CRT lit-live slot remains untouched by this layer: it is not a baked-room
  // surface, and the baked manifest's lit-live materials are never planned.
  const crtInBakedLayer = plan.some((p) => p.surfaceId.startsWith('crt'));
  assert.equal(crtInBakedLayer, false, 'CRT slot is outside the baked-room layer');
});
