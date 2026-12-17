// Imported room layer — RED/GREEN contract tests (visual-reset slice).
//
// Focused on the loader URL/fallback contract:
//   - The serving URL resolves to the real, verifiable GLB (no fabrication).
//   - The REAL asset parses with three-stdlib's GLTFLoader — the exact loader
//     the browser uses — yielding the expected mesh set (the whole room).
//   - `resolveRoomLayer` is the explicit fallback contract: 'imported' only
//     when the loader reports 'ready'; 'loading' and 'error' keep the
//     procedural room. This is "fallback only when the loader fails".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GLTFLoader } from 'three-stdlib';
import { parseAssetManifest } from '../src/runtime/assetManifest.ts';
import {
  IMPORTED_ROOM_URL,
  PHASE1_ROOM_MODEL_ID,
  resolveImportedRoomUrl,
  resolveRoomLayer,
  type ImportedRoomStatus,
} from '../src/runtime/importedRoom.ts';

const OUT = 'assets/blender/out';
const PUBLIC_GLB = join('public', 'assets', 'blender', 'out', 'breezeos94_phase1.glb');
const BAKED_MANIFEST = join('public', OUT, 'breezeos94-baked-manifest.json');

function loadBakedManifest() {
  const parsed = parseAssetManifest(readFileSync(BAKED_MANIFEST, 'utf8'));
  assert.ok(parsed.ok, 'baked manifest parses');
  return parsed.ok ? parsed.manifest : null;
}

// Load the real GLB through the exact loader the browser component uses and
// return the parsed scene's mesh/anchor census.
function parseRealGlb() {
  const buf = readFileSync(PUBLIC_GLB);
  return new Promise<{ meshes: number; anchors: string[]; hasKeyMeshes: boolean }>((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.parse(
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
      '',
      (gltf) => {
        const anchors: string[] = [];
        let meshes = 0;
        let hasFloor = false;
        let hasDesk = false;
        let hasCrt = false;
        gltf.scene.traverse((o) => {
          if (o.name.startsWith('ANCHOR_')) anchors.push(o.name);
          if ((o as { isMesh?: boolean }).isMesh) meshes += 1;
          if (o.name === 'Floor_Hardwood') hasFloor = true;
          if (o.name === 'Desk_Top') hasDesk = true;
          if (o.name === 'CRT_Case_Main') hasCrt = true;
        });
        resolve({ meshes, anchors, hasKeyMeshes: hasFloor && hasDesk && hasCrt });
      },
      reject
    );
  });
}

test('the imported room URL resolves to the REAL verified GLB (no fabrication)', () => {
  assert.equal(IMPORTED_ROOM_URL, '/assets/blender/out/breezeos94_phase1.glb');
  const manifest = loadBakedManifest();
  const model = manifest.assets.find((a) => a.id === PHASE1_ROOM_MODEL_ID && a.kind === 'model');
  assert.ok(model, 'baked manifest declares the phase1-room model');
  assert.equal(model.locator, 'breezeos94_phase1.glb');
  // The resolver must yield the SAME URL the component mounts.
  assert.equal(resolveImportedRoomUrl(manifest, '/assets/blender/out'), IMPORTED_ROOM_URL);
  // And that URL must be the real, servable asset.
  assert.ok(existsSync(PUBLIC_GLB), 'the public GLB file exists at the loader URL');
  const magic = readFileSync(PUBLIC_GLB).subarray(0, 4).toString('ascii');
  assert.equal(magic, 'glTF', 'file starts with the glTF magic header');
});

test('the manifest model entry and the fixed default URL agree', () => {
  // Fallback-path resolver: no manifest (e.g. fetch failed) -> fixed default.
  assert.equal(resolveImportedRoomUrl(null, '/assets/blender/out'), IMPORTED_ROOM_URL);
  // A manifest without the model entry also falls back to the fixed default —
  // never a fabricated alternative locator.
  const empty = { assets: [{ id: 'other', kind: 'texture', locator: 'x.png', provenance: '', rights: '', dimensions: null, orientation: null, materials: [], dependencies: [], exportSettings: {}, anchors: [], variants: [] }] };
  assert.equal(resolveImportedRoomUrl(empty, '/assets/blender/out'), IMPORTED_ROOM_URL);
});

test('the real GLB parses with three-stdlib GLTFLoader as a complete room', async () => {
  const { meshes, anchors, hasKeyMeshes } = await parseRealGlb();
  assert.ok(meshes >= 200, `room GLB carries the full modeled room (got ${meshes} meshes)`);
  assert.ok(
    ['ANCHOR_ROOM', 'ANCHOR_TEAK_DESK', 'ANCHOR_CRT_MONITOR', 'ANCHOR_486_TOWER'].every((a) =>
      anchors.includes(a)
    ),
    `anchor empties are present: ${anchors.sort().join(', ')}`
  );
  assert.ok(hasKeyMeshes, 'floor, desk top and CRT case meshes are present by name');
});

test('resolveRoomLayer: imported only on ready — fallback only when the loader fails', () => {
  // ready -> the imported GLB is the primary layer.
  const ready: ImportedRoomStatus = { state: 'ready', url: IMPORTED_ROOM_URL, meshCount: 242 };
  assert.equal(resolveRoomLayer(ready), 'imported');
  // loading -> procedural (not ready yet, no fabricated claim).
  const loading: ImportedRoomStatus = { state: 'loading', url: IMPORTED_ROOM_URL };
  assert.equal(resolveRoomLayer(loading), 'procedural');
  // error -> the procedural room is the explicit fallback.
  const error: ImportedRoomStatus = { state: 'error', url: IMPORTED_ROOM_URL, message: '404' };
  assert.equal(resolveRoomLayer(error), 'procedural');
  // Failure-only fallback: never 'imported' for anything but ready.
  const others: ImportedRoomStatus[] = [loading, error];
  for (const s of others) {
    assert.notEqual(resolveRoomLayer(s), 'imported', `state ${s.state} must not be imported`);
  }
});