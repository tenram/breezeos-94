// Production-bake remediation — closed gaps for the D16 bake pass.
//
// Two measured gaps from loop-runs/production-bake/loop-report.md are closed
// here with RED-first contract tests:
//
//   (a) The required browser loader path for the unlit-baked manifest/atlas
//       entries. The browser must consume the atlas referenced by each
//       unlit-baked material (R02 §11.1/§11.2): resolve the recorded atlas
//       locator, interpret it as sRGB, in the recorded texture set, and go
//       'real' only when the atlas file is actually present. `planBakedAtlasLoading`
//       is that decision core, imported by the loader (roomAssetLoader.ts).
//   (b) The comparison regions remain EXPLICITLY measured: the record must
//       declare the §13.3 binding thresholds and each region's metric, and
//       every region's status must derive from its measured deltas — a measured
//       FAIL is never relabeled PASS, a threshold is never relaxed. As of this
//       remediation the measured gaps for shadow-contact and highlight are
//       CLOSED (the baked frame's stale-object sampling was fixed). The
//       neutral-gray gap was later CLOSED by the D18 bake fix (keeping the
//       material-less BakedInPlace_* leftovers render-hidden during each bake)
//       without touching the threshold — it now measures within its binding
//       value. This file asserts the honest derived statuses and untouched
//       thresholds, never a relaxed value.
//
// These tests are RED first: `planBakedAtlasLoading` does not exist yet, and
// the fixed-camera comparison record does not yet record `bindingThresholds`
// or a per-region `metric`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  isSafeLocator,
  parseAssetManifest,
  planAssetLoading,
  planBakedAtlasLoading,
  resolveAssetUrl,
  validateAssetManifest,
  type AssetManifest,
  type BakedMaterial,
  type LiveMaterial,
} from '../src/runtime/assetManifest.ts';

const OUT = 'assets/blender/out';
const BAKED_MANIFEST = join(OUT, 'breezeos94-baked-manifest.json');
const COMPARISON = join(OUT, 'fixed-camera-comparison.json');
const ASSET_BASE = '/assets/blender/out';

function bakedManifest(): AssetManifest {
  const parsed = validateAssetManifest(JSON.parse(readFileSync(BAKED_MANIFEST, 'utf8')));
  assert.equal(parsed.ok, true, parsed.ok ? '' : parsed.errors.join('; '));
  return (parsed as { ok: true; manifest: AssetManifest }).manifest;
}

function unlitBakedMaterials(manifest: AssetManifest): BakedMaterial[] {
  const mats: BakedMaterial[] = [];
  for (const entry of manifest.assets) {
    for (const m of entry.materials) {
      if (m.binding === 'unlit-baked') mats.push(m);
    }
  }
  return mats;
}

// Files that really exist on disk (what an HTTP probe over the serving origin
// would confirm for the loader): every entry locator plus every baked atlas.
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

// (a) Browser loader path for unlit-baked manifest/atlas entries -------------

test('planBakedAtlasLoading resolves every real baked-manifest material to its atlas as sRGB in the recorded texture set', () => {
  const manifest = bakedManifest();
  const present = realPresentFiles(manifest);
  const plan = planBakedAtlasLoading(manifest, present);

  const mats = unlitBakedMaterials(manifest);
  assert.ok(mats.length >= 1, 'prereq: at least one unlit-baked material');
  assert.equal(plan.length, mats.length, 'one loader-plan entry per unlit-baked material');

  for (const mat of mats) {
    const mine = plan.find((p) => p.materialName === mat.materialName);
    assert.ok(mine, `loader plan covers material ${mat.materialName}`);
    if (!mine) continue;
    assert.equal(mine.atlas, mat.atlas, `plan fetches the recorded atlas for ${mat.materialName}`);
    assert.equal(mine.colorSpace, 'sRGB', `plan interprets ${mat.materialName} as sRGB (R02 §11.1)`);
    assert.equal(mine.textureSet, mat.textureSet, `plan carries the recorded texture set for ${mat.materialName}`);
    assert.equal(mine.state, 'real', `every real baked atlas must plan real (atlas present on disk)`);
  }
});

test('planBakedAtlasLoading never plans a baked atlas real when the atlas file is absent', () => {
  const manifest = bakedManifest();
  const mats = unlitBakedMaterials(manifest);
  assert.ok(mats.length >= 1);
  const first = mats[0];

  // Present set contains the entry locators but NOT the atlas file.
  const present = new Set(manifest.assets.map((a) => a.locator).filter((l) => presentNoAtlas(manifest, l, first.atlas)));
  const plan = planBakedAtlasLoading(manifest, present);
  const mine = plan.find((p) => p.materialName === first.materialName);
  assert.ok(mine, 'plan must cover the first material');
  if (!mine) return;
  assert.equal(mine.state, 'fallback', 'absent atlas must never plan real (no fabrication)');
  if (mine.state === 'fallback') assert.equal(mine.reason, 'missing-atlas');
});

function presentNoAtlas(manifest: AssetManifest, locator: string, absentAtlas: string): boolean {
  return existsSync(join(OUT, locator)) && locator !== absentAtlas;
}

test('the loader path serves the baked atlases at the same URLs the browser fetches', () => {
  const manifest = bakedManifest();
  const mats = unlitBakedMaterials(manifest);
  assert.ok(mats.length >= 1);
  for (const mat of mats) {
    assert.equal(isSafeLocator(mat.atlas), true, `${mat.atlas} must be a safe manifest-relative locator`);
    const url = resolveAssetUrl(ASSET_BASE, mat.atlas);
    assert.equal(url, `${ASSET_BASE}/${mat.atlas}`, `loader URL shape for ${mat.materialName}`);
    const onDisk = existsSync(join(OUT, mat.atlas));
    assert.equal(onDisk, true, `served atlas ${url} must exist on disk under ${OUT}`);
  }
});

test('planBakedAtlasLoading and planAssetLoading agree: a baked entry is real only when its atlas is present', () => {
  const manifest = bakedManifest();
  const full = realPresentFiles(manifest);
  const assetPlan = planAssetLoading(manifest, full);
  const atlasPlan = planBakedAtlasLoading(manifest, full);
  assert.ok(assetPlan.length >= 1 && atlasPlan.length >= 1);
  const realAtlas = atlasPlan.every((p) => p.state === 'real');
  const realAssets = assetPlan.every((p) => p.state === 'real');
  assert.equal(realAtlas, realAssets, 'per-atlas real state matches the per-asset real state on the full present set');
});

// (b) The three binding-failing comparison regions remain explicitly measured --

// R02 §13.3 binding thresholds (a threshold always carries a number; a
// post-reference calibration does not make them optional).
const BINDING_THRESHOLDS = { interior: 12, edge: 40, shadowContact: 25, highlight: 12, neutralGray: 12 };

// §13.3 metric per region: interior color patches, highlight, and neutral gray
// use the interior metric; the edge band has its own metric; shadow contact
// uses the interior metric over its contact-shadow patch.
const REGION_METRIC: Record<string, 'interior' | 'edge'> = {
  'interior': 'interior',
  'edge': 'edge',
  'shadow-contact': 'interior',
  'highlight': 'interior',
  'neutral-gray': 'interior',
};

function comparisonRecord(): any {
  return JSON.parse(readFileSync(COMPARISON, 'utf8'));
}

test('fixed-camera record records the §13.3 binding thresholds and each region metric', () => {
  const rec = comparisonRecord();
  assert.deepEqual(rec.bindingThresholds, BINDING_THRESHOLDS, 'binding thresholds are recorded, never optional');

  assert.ok(Array.isArray(rec.sampleRegions) && rec.sampleRegions.length >= 5);
  for (const r of rec.sampleRegions) {
    assert.equal(typeof r.metric, 'string', `region ${r.name} records its §13.3 metric`);
    assert.equal(r.metric, REGION_METRIC[r.name], `region ${r.name} uses the ${REGION_METRIC[r.name]} metric`);
  }
});

test('every comparison region stays explicitly measured; statuses derive from measured deltas, never relaxed or relabeled', () => {
  const rec = comparisonRecord();
  assert.ok(rec.bindingThresholds, 'prereq: binding thresholds recorded');
  const recordedThresholds = rec.bindingThresholds as typeof BINDING_THRESHOLDS;
  const regions = Object.fromEntries(rec.sampleRegions.map((r: any) => [r.name, r]));

  for (const name of ['interior', 'edge', 'shadow-contact', 'highlight', 'neutral-gray']) {
    const r = regions[name];
    assert.ok(r, `region ${name} recorded`);
    const threshold = recordedThresholds[regionThresholdKey(name)];
    assert.equal(threshold, BINDING_THRESHOLDS[regionThresholdKey(name)], `${name} recorded threshold matches the §13.3 binding value (never relaxed)`);
    assert.ok(Array.isArray(r.measuredDelta) && r.measuredDelta.length === 3 && r.measuredDelta.every((d: number) => typeof d === 'number'), `${name} records measured per-channel deltas`);
    assert.equal(r.maxDelta, Math.max(...r.measuredDelta), `${name} maxDelta matches the measured per-channel max`);
    assert.equal(r.interiorThreshold, threshold, `${name} threshold is not relaxed`);
    // A status must always be the honest consequence of the measured delta vs
    // its binding threshold — a measured FAIL is never relabeled PASS and a
    // measured PASS is never relabeled FAIL.
    assert.equal(r.status, r.maxDelta <= threshold ? 'PASS' : 'FAIL', `${name} status must derive from the measured delta vs its threshold`);
  }

  // The remediation (re-acquiring the packed surfaces by name fixed the baked
  // frame's stale-object sampling) closed the measured gap for shadow-contact
  // and highlight — both now measure within their binding thresholds. The
  // D18 bake fix (keeping the material-less BakedInPlace_* leftovers
  // render-hidden during each bake) closed the neutral-gray gap: it now
  // measures within its binding threshold too, without relaxing the threshold.
  const neutral = regions['neutral-gray'];
  assert.equal(neutral.status, 'PASS', 'neutral-gray now measures PASS within its binding threshold (bake fixed, threshold untouched)');
  assert.ok(neutral.maxDelta <= recordedThresholds.neutralGray, `neutral-gray measured maxDelta ${neutral.maxDelta} is within its binding threshold ${recordedThresholds.neutralGray}`);
  assert.ok(regions['shadow-contact'].status === 'PASS' && regions['shadow-contact'].maxDelta <= recordedThresholds.shadowContact, 'shadow-contact now measures PASS within threshold (measured, gap closed)');
  assert.ok(regions['highlight'].status === 'PASS' && regions['highlight'].maxDelta <= recordedThresholds.highlight, 'highlight now measures PASS within threshold (measured, gap closed)');
  assert.ok(regions['interior'].status === 'PASS' && regions['edge'].status === 'PASS', 'interior and edge stay PASS');
});

function regionThresholdKey(name: string): keyof typeof BINDING_THRESHOLDS {
  const map: Record<string, keyof typeof BINDING_THRESHOLDS> = {
    'interior': 'interior',
    'edge': 'edge',
    'shadow-contact': 'shadowContact',
    'highlight': 'highlight',
    'neutral-gray': 'neutralGray',
  };
  return map[name] ?? 'interior';
}

// The baked manifest parses through the shared contract the browser imports.
test('the real baked manifest parses through the shared contract used by the loader', () => {
  const parsed = parseAssetManifest(readFileSync(BAKED_MANIFEST, 'utf8'));
  assert.equal(parsed.ok, true, parsed.ok ? '' : parsed.errors.join('; '));
  if (parsed.ok) assert.ok(parsed.manifest.assets.length >= 1);
});

// Sanity fixture: a lit-live material is never part of the baked-atlas plan.
test('lit-live materials are excluded from the baked-atlas loader plan', () => {
  const live: LiveMaterial = { materialName: 'CRT_Screen', binding: 'lit-live', textureSet: null, illumination: 'scene-lights' };
  const m: AssetManifest = {
    assets: [{
      id: 'crt', kind: 'texture', locator: 'render_crt_focus.png', provenance: 'test', rights: 'test',
      dimensions: [1280, 720], orientation: null, materials: [live], dependencies: [],
      exportSettings: {}, anchors: [], variants: [],
    }],
  };
  const plan = planBakedAtlasLoading(m, new Set(['render_crt_focus.png']));
  assert.deepEqual(plan, []);
});