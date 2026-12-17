// Production Blender visual-bake pass — contract tests (RED-first).
//
// What this proofs (Contract-Specification.md §11, §13; Master-Plan A04/F01):
//   1. A production bake manifest exists under assets/blender/out, validates
//      against the shared runtime contract, and carries at least one
//      'unlit-baked' material binding with the full R02 §11 baked metadata:
//      atlas locator, atlasSize (positive ints), textureSet, channels.color
//      'sRGB', illumination 'static-baked'.
//   2. Atlas provenance is real, never fabricated: every referenced atlas file
//      exists on disk as a genuine PNG whose pixel dimensions exactly equal the
//      declared atlasSize and whose asset entry records a non-empty provenance.
//   3. The fixed-camera reference contract (§13.1) is honored: a 1920x1080
//      reference render exists (real PNG, sRGB, no post) plus the matching
//      baked-unlit render at the same camera; the camera pose is recorded by
//      position and target with identical lens intrinsics.
//   4. A fixed-camera comparison record records the sample regions (§13.2),
//      binding thresholds (§13.3), and measured deltas, and records the browser
//      KHR_materials_unlit loader comparison honestly: PASS only after a real
//      served atlas is loaded and observed in a browser, otherwise UNVERIFIED.
//
// These tests start RED: none of the production artifacts exist yet. They go
// GREEN only when bake_production.py writes real files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  isSafeLocator,
  validateAssetManifest,
  type AssetManifest,
  type BakedMaterial,
} from '../src/runtime/assetManifest.ts';

const OUT = 'assets/blender/out';
const BAKED_MANIFEST = join(OUT, 'breezeos94-baked-manifest.json');
const FIXED_REFERENCE = join(OUT, 'fixed_camera_reference.png');
const FIXED_BAKED = join(OUT, 'fixed_camera_baked.png');
const COMPARISON = join(OUT, 'fixed-camera-comparison.json');

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const FIXED_CAMERA_PX = [1920, 1080];

function pngDims(buf: Buffer): [number, number] | null {
  if (buf.length < 24) return null;
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

function isPng(path: string): [boolean, [number, number] | null] {
  try {
    const buf = readFileSync(path);
    if (!buf.subarray(0, 8).equals(PNG_MAGIC)) return [false, null];
    const dims = pngDims(buf);
    return [true, dims];
  } catch {
    return [false, null];
  }
}

let bakedManifest: AssetManifest | null = null;
let bakedErrors: string[] = [];
try {
  if (existsSync(BAKED_MANIFEST)) {
    const parsed = validateAssetManifest(JSON.parse(readFileSync(BAKED_MANIFEST, 'utf8')));
    if (parsed.ok) bakedManifest = parsed.manifest;
    else bakedErrors = parsed.errors;
  }
} catch (e) {
  bakedErrors = [(e as Error).message + ''];
}

function bakedMaterials(): BakedMaterial[] {
  if (!bakedManifest) return [];
  const mats: BakedMaterial[] = [];
  for (const entry of bakedManifest.assets) {
    for (const m of entry.materials) {
      if (m.binding === 'unlit-baked') mats.push(m);
    }
  }
  return mats;
}

test('a production bake manifest exists and validates against the shared contract', () => {
  assert.equal(existsSync(BAKED_MANIFEST), true, `missing ${BAKED_MANIFEST}`);
  assert.equal(bakedManifest !== null, true, bakedErrors.join('; ') || 'manifest invalid');
  assert.ok(bakedManifest && bakedManifest.assets.length >= 1, 'must declare at least one baked asset');
});

test('baked materials carry every R02 §11 field: unlit binding, sRGB, static-baked, atlas, textureSet', () => {
  assert.ok(bakedManifest, 'prereq: baked manifest');
  const mats = bakedMaterials();
  assert.ok(mats.length >= 1, 'at least one unlit-baked material binding required');
  for (const m of mats) {
    assert.equal(m.binding, 'unlit-baked');
    assert.equal(typeof m.atlas, 'string');
    assert.ok(isSafeLocator(m.atlas), `atlas ${m.atlas} must be a safe manifest-relative locator`);
    assert.ok(Number.isInteger(m.atlasSize.widthPx) && m.atlasSize.widthPx > 0, 'atlasSize.widthPx positive int');
    assert.ok(Number.isInteger(m.atlasSize.heightPx) && m.atlasSize.heightPx > 0, 'atlasSize.heightPx positive int');
    assert.ok(typeof m.textureSet === 'string' && m.textureSet.trim() !== '', 'textureSet non-empty');
    assert.equal(m.channels.color, 'sRGB');
    assert.equal(m.illumination, 'static-baked');
  }
});

test('atlas provenance is real: every claimed atlas exists as a PNG at the declared size', () => {
  assert.ok(bakedManifest, 'prereq: baked manifest');
  const mats = bakedMaterials();
  assert.ok(mats.length >= 1);
  for (const m of mats) {
    const path = join(OUT, m.atlas);
    const [ok, dims] = isPng(path);
    assert.equal(ok, true, `atlas ${m.atlas} must be a real PNG on disk`);
    assert.equal(dims && dims[0], m.atlasSize.widthPx, `atlas ${m.atlas} width matches declared atlasSize`);
    assert.equal(dims && dims[1], m.atlasSize.heightPx, `atlas ${m.atlas} height matches declared atlasSize`);
    assert.ok(statSync(path).size > 1024, `atlas ${m.atlas} must carry real baked pixels (>1 KB)`);
  }
});

test('baked asset entries record provenance and factory binding per atlas', () => {
  assert.ok(bakedManifest, 'prereq: baked manifest');
  const baked = bakedManifest.assets.filter((a) =>
    a.materials.some((m) => m.binding === 'unlit-baked')
  );
  assert.ok(baked.length >= 1);
  for (const entry of baked) {
    assert.ok(entry.provenance.includes('breezeos94_phase1_scene.py'), `provenance names the source: ${entry.provenance}`);
    assert.equal(entry.kind, 'texture');
    assert.ok((entry.dimensions as [number, number])?.length === 2, 'atlas asset carries Vec2 dimensions');
  }
});

test('fixed-camera reference renders exist at exactly 1920x1080 (R02 §13.1 viewport)', () => {
  for (const [path, label] of [
    [FIXED_REFERENCE, 'reference'],
    [FIXED_BAKED, 'baked-unlit'],
  ] as const) {
    const [ok, dims] = isPng(path);
    assert.equal(ok, true, `${label} fixed-camera render must be a real PNG at ${path}`);
    assert.deepEqual(dims, FIXED_CAMERA_PX, `${label} fixed-camera render must be 1920x1080`);
    assert.ok(statSync(path).size > 10_000, `${label} render must carry real content (>10 KB)`);
  }
});

test('fixed-camera comparison record captures sample regions, thresholds, and measured deltas', () => {
  assert.equal(existsSync(COMPARISON), true, `missing ${COMPARISON}`);
  const rec = JSON.parse(readFileSync(COMPARISON, 'utf8'));

  assert.deepEqual(rec.viewport, { width: 1920, height: 1080, dpr: 1 });
  assert.ok(typeof rec.camera === 'object' && Array.isArray(rec.camera.position) && Array.isArray(rec.camera.target), 'camera pose recorded by position and target');
  assert.equal(typeof rec.camera.lens_mm, 'number');
  assert.equal(rec.colorPath, 'sRGB');
  assert.equal(rec.postProcessing, false);

  assert.ok(Array.isArray(rec.sampleRegions) && rec.sampleRegions.length >= 5, 'subjects: interior, edge, shadow-contact, highlight, neutral gray');
  const names = rec.sampleRegions.map((r: { name: string }) => r.name);
  for (const n of ['interior', 'edge', 'shadow-contact', 'highlight', 'neutral-gray']) {
    assert.ok(names.includes(n), `sample region ${n} recorded`);
  }
  for (const r of rec.sampleRegions) {
    assert.ok(Array.isArray(r.bounds) && r.bounds.length === 4, `region ${r.name} records pixel bounds`);
    assert.ok(typeof r.interiorThreshold === 'number', `region ${r.name} records a numeric threshold`);
    assert.ok(Array.isArray(r.measuredDelta) && r.measuredDelta.length === 3, `region ${r.name} records measured per-channel delta`);
  }

  const loader = rec.browserLoaderComparison;
  assert.ok(loader && typeof loader === 'object', 'browser loader comparison recorded');
  // Honest rule: PASS only after a real served atlas is loaded and observed in
  // a browser (with recorded evidence); otherwise the state stays UNVERIFIED.
  // A loader comparison is never claimed without that observation.
  if (loader.status === 'PASS') {
    assert.ok(loader.observed, 'PASS must carry observed browser evidence');
    assert.equal(typeof loader.observed.atlas, 'string', 'observed atlas named');
    assert.ok(Array.isArray(loader.observed.decodedPx) && loader.observed.decodedPx.length === 2, 'observed decoded dimensions recorded');
  } else {
    assert.equal(loader.status, 'UNVERIFIED', 'browser loader comparison is PASS-with-evidence or UNVERIFIED, never a bare claim');
  }
  assert.equal(rec.artisticApproval, false, 'no artistic approval may be claimed by a machine pass');
});