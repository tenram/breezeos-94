// F01O-B — production-bake browser-loading status proof (honest).
//
// The F01O lane proves the browser loader path (src/runtime/assetManifest.ts,
// src/components/room/roomAssetLoader.ts) using the SHARED contract. This
// supplement records where the production-bake pass stands on that lane:
//   1. The baked manifest validates against the shared contract the browser
//      itself imports.
//   2. The browser unlit-baked loader path exists (planBakedAtlasLoading) and
//      resolves every REAL baked atlas to 'real' with the R02 §11 sRGB +
//      texture-set interpretation. Absence is never promoted to real.
//   3. The fixed-camera comparison record records the browser KHR_materials_unlit
//      status honestly: PASS only when a real served atlas was loaded and
//      observed in a browser (with evidence), otherwise UNVERIFIED.
//   4. The CRT screen-material slot remains on the documented lit-live path
//      (R02 §11.3), unchanged by the bake pass.
//
// Run (from the project root):
//   node proofs/f01o/f01o-bake-status.mjs
// Exit 0 = GREEN (honest status recorded, no fabricated reload claim).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { planBakedAtlasLoading, validateAssetManifest } from '../../src/runtime/assetManifest.ts';

const OUT = 'assets/blender/out';
const BAKED_MANIFEST = join(OUT, 'breezeos94-baked-manifest.json');
const RUNTIME_MANIFEST = join(OUT, 'breezeos94-asset-manifest.json');
const COMPARISON = join(OUT, 'fixed-camera-comparison.json');
const results = [];
const record = (id, name, passed, measured) => results.push({ id, name, passed, measured });

// 1. Baked manifest is consumable by the shared browser contract.
let baked = null;
try {
  const v = validateAssetManifest(JSON.parse(readFileSync(BAKED_MANIFEST, 'utf8')));
  if (!v.ok) {
    record('F1', 'baked manifest validates through the shared browser contract', false, v.errors.join('; '));
  } else {
    baked = v.manifest;
    const withAtlases = baked.assets.filter((a) => a.materials.some((m) => m.binding === 'unlit-baked'));
    record('F1', 'baked manifest validates through the shared browser contract', withAtlases.length >= 1, `assets=${baked.assets.length}, unlit-baked=${withAtlases.length}`);
  }
} catch (e) {
  record('F1', 'baked manifest validates through the shared browser contract', false, e.message);
}

// 2. The browser unlit-baked loader path resolves the REAL baked atlases.
if (baked) {
  const present = new Set();
  for (const entry of baked.assets) {
    if (existsSync(join(OUT, entry.locator))) present.add(entry.locator);
    for (const m of entry.materials) {
      if (m.binding === 'unlit-baked' && existsSync(join(OUT, m.atlas))) present.add(m.atlas);
    }
  }
  const plan = planBakedAtlasLoading(baked, present);
  const real = plan.filter((p) => p.state === 'real');
  const allReal =
    plan.length >= 1 &&
    real.length === plan.length &&
    plan.every((p) => p.colorSpace === 'sRGB' && typeof p.textureSet === 'string' && p.textureSet !== '');
  record('F2', 'loader path resolves every real baked atlas to real with sRGB + texture set', allReal, `${plan.length} baked materials -> ${real.length} real`);

  // No-fabrication guard: an absent atlas never plans real.
  const absent = planBakedAtlasLoading(baked, new Set());
  const guard = absent.every((p) => p.state === 'fallback' && p.reason === 'missing-atlas');
  record('F2b', 'absent baked atlas never plans real (no fabrication)', guard, `absent-set plan: ${absent.map((p) => `${p.materialName}:${p.state}`).join(', ')}`);
} else {
  record('F2', 'loader path resolves every real baked atlas to real with sRGB + texture set', false, 'prereq F1 failed');
  record('F2b', 'absent baked atlas never plans real (no fabrication)', false, 'prereq F1 failed');
}

// 3. Browser KHR_materials_unlit status is honest in the fixed-camera record.
try {
  const rec = JSON.parse(readFileSync(COMPARISON, 'utf8'));
  const loader = rec.browserLoaderComparison || {};
  const honest =
    (loader.status === 'PASS' && loader.observed && Array.isArray(loader.observed.decodedPx) && loader.observed.atlas) ||
    (loader.status === 'UNVERIFIED' && !loader.observed);
  record('F3', 'browser KHR_materials_unlit status is PASS-with-evidence or UNVERIFIED', honest, `status=${loader.status}, observed=${loader.observed ? 'yes' : 'no'}`);
} catch (e) {
  record('F3', 'browser KHR_materials_unlit status is PASS-with-evidence or UNVERIFIED', false, e.message);
}

// 4. CRT screen slot still serves the documented lit-live path (unchanged).
try {
  const rt = validateAssetManifest(JSON.parse(readFileSync(RUNTIME_MANIFEST, 'utf8')));
  const crt = rt.ok ? rt.manifest.assets.find((a) => a.id === 'crt-focus-render') : null;
  const loaderStillRuntime = rt.ok && crt !== undefined && crt.materials[0]?.binding === 'lit-live';
  record('F4', 'browser loader still serves the lit-live CRT slot (unchanged)', loaderStillRuntime, rt.ok ? 'runtime manifest valid; CRT binding=' + crt.materials[0].binding : 'runtime manifest invalid');
} catch (e) {
  record('F4', 'browser loader still serves the lit-live CRT slot (unchanged)', false, e.message);
}

// Verdict: honest status does not require the baked lane to be live in the
// browser; it requires that the browser status is recorded with evidence when
// claimed PASS and as UNVERIFIED otherwise.
const fails = results.filter((r) => !r.passed);
console.log('F01O-B production-bake browser-loading status');
console.log('');
for (const r of results) {
  console.log(`  ${r.passed ? 'PASS' : 'FAIL'}  ${r.id}  ${r.name}`);
  console.log(`        measured: ${r.measured}`);
}
console.log('');
if (fails.length === 0) {
  console.log('GREEN: baked manifest is shared-contract valid; browser loader path resolves the real baked atlases; KHR_materials_unlit status is PASS-with-evidence or UNVERIFIED.');
  process.exit(0);
}
console.log(`RED: ${fails.length} F01O-B check(s) failed.`);
process.exit(1);