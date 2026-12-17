// Imported-room material pass contract tests (visual-reset material pass).
//
// Honesty checks on the authored-map layer:
//   - The GLB's flat-color materials map to real authored layers by name.
//   - projectWorldUvs adds a uv attribute on mesh geometry that carries
//     POSITION + NORMAL (the exported GLB has no TEXCOORD_0), values in [0,1].
//   - The honest note makes the "no bake fidelity" boundary explicit: the GLB
//     export dropped TEXCOORD_0, so the served baked atlases are not applied.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  IMPORTED_MATERIAL_HONESTY_NOTE,
  IMPORTED_MATERIAL_LAYERS,
  importedLayerForMaterial,
  projectWorldUvs,
} from '../src/runtime/importedRoomMaterials.ts';

test('every GLB material name that needs a map resolves to an authored layer', () => {
  // Names taken directly from the exported breezeos94_phase1.glb material list.
  const materialToLayer = {
    M_WoodFloor: 'floor',
    M_CreamStucco: 'stucco',
    M_TeakWood: 'teak',
    M_OceanSkyBackdrop: 'backdrop',
    M_CRTScreen: 'crt-screen',
  };
  for (const [name, layer] of Object.entries(materialToLayer)) {
    assert.equal(importedLayerForMaterial(name), layer, name);
  }
  // The exported GLB also carries materials that stay flat-colored on purpose.
  assert.equal(importedLayerForMaterial('M_RetroBeige'), null);
  assert.equal(importedLayerForMaterial('M_DarkPlastic'), null);
  assert.equal(importedLayerForMaterial('M_LED_Green'), null);
});

test('projectWorldUvs fills [0,1] UVs on a UV-less mesh', () => {
  // A 1x1 quad facing +Z (like the imported backdrop / wall planes).
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    -1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0,
  ]), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([
    0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1,
  ]), 3));
  assert.equal(geo.getAttribute('uv'), undefined, 'precondition: no uv on export');

  projectWorldUvs(geo, new THREE.Matrix4().makeTranslation(0, 0, -1.4));

  const uv = geo.getAttribute('uv');
  assert.ok(uv, 'uv attribute added');
  assert.equal(uv.count, 4);
  const values = Array.from(uv.array as ArrayLike<number>);
  for (const v of values) assert.ok(v >= 0 && v <= 1, `uv value in range: ${v}`);
  // Horizontal spread across the quad (dominant +Z normal -> u=x, v=y).
  assert.equal(values[0], 0); // corner (-1,0) -> u 0
  assert.equal(values[2], 1); // corner (1,0) -> u 1
});

test('projectWorldUvs is idempotent (does not overwrite an existing uv set)', () => {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const before = geo.getAttribute('uv').array.slice();
  projectWorldUvs(geo, new THREE.Matrix4());
  assert.deepEqual(Array.from(geo.getAttribute('uv').array as ArrayLike<number>), Array.from(before));
});

test('the honest note names the exact bake-fidelity boundary', () => {
  assert.match(IMPORTED_MATERIAL_HONESTY_NOTE, /no bake fidelity/i);
  assert.match(IMPORTED_MATERIAL_HONESTY_NOTE, /TEXCOORD_0/i);
  assert.ok(Object.keys(IMPORTED_MATERIAL_LAYERS).length >= 5);
});