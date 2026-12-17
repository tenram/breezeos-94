// F01A-B — Production Blender visual-bake proof (real atlases, no fabrication).
//
// Extends the F01A authoring proof onto the production-bake lane. Asserts with
// real files that bake_production.py wrote:
//   1. A baked manifest exists and validates against the shared runtime
//      contract, carrying >=1 unlit-baked binding (R02 §11).
//   2. Every unlit-baked binding records the full bake metadata: unlit binding,
//      sRGB channels, static-baked illumination, safe atlas locator, positive
//      atlasSize, texture set, and provenance naming the Blender source.
//   3. Every claimed atlas is a real PNG at exactly the declared dimensions
//      (no fabricated locator), with real baked pixels.
//   4. The fixed-camera reference pair is exactly 1920x1080 (R02 §13.1) and the
//      comparison record captures sample regions, thresholds, and measured
//      deltas — machine-measured lit-vs-baked only, no artistic approval.
//
// Run (from the project root):
//   node proofs/f01a/f01a-bake-prove.mjs
// Exit 0 = GREEN. Exit 1 = RED.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { isSafeLocator, validateAssetManifest } from '../../src/runtime/assetManifest.ts';

const OUT = 'assets/blender/out';
const MANIFEST = join(OUT, 'breezeos94-baked-manifest.json');
const REFERENCE = join(OUT, 'fixed_camera_reference.png');
const BAKED = join(OUT, 'fixed_camera_baked.png');
const COMPARISON = join(OUT, 'fixed-camera-comparison.json');
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const results = [];
const record = (id, name, passed, measured) => results.push({ id, name, passed, measured });

function pngDims(buf) {
  if (buf.length < 24) return null;
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

function assertPng(path) {
  try {
    const buf = readFileSync(path);
    if (!buf.subarray(0, 8).equals(PNG_MAGIC)) return { ok: false, size: null };
    return { ok: true, size: pngDims(buf), bytes: buf.length };
  } catch {
    return { ok: false, size: null };
  }
}

// ---- 1. Baked manifest validates and declares unlit-baked bindings ----------
let parsed = null;
try {
  const v = validateAssetManifest(JSON.parse(readFileSync(MANIFEST, 'utf8')));
  if (!v.ok) {
    record('PB1', 'baked manifest validates against the shared contract', false, v.errors.join('; '));
  } else {
    parsed = v.manifest;
    const baked = parsed.assets.filter((a) => a.materials.some((m) => m.binding === 'unlit-baked'));
    record('PB1', 'baked manifest validates and carries unlit-baked assets', baked.length >= 1, `assets=${parsed.assets.length}, unlit-baked=${baked.length}`);
  }
} catch (e) {
  record('PB1', 'baked manifest validates against the shared contract', false, e.message);
}

// ---- 2. Bake metadata completeness ------------------------------------------
if (parsed) {
  const baked = parsed.assets.filter((a) => a.materials.some((m) => m.binding === 'unlit-baked'));
  let allFields = true;
  let detail = [];
  for (const entry of baked) {
    for (const m of entry.materials) {
      if (m.binding !== 'unlit-baked') continue;
      const ok =
        m.binding === 'unlit-baked' &&
        typeof m.atlas === 'string' && isSafeLocator(m.atlas) &&
        Number.isInteger(m.atlasSize?.widthPx) && m.atlasSize.widthPx > 0 &&
        Number.isInteger(m.atlasSize?.heightPx) && m.atlasSize.heightPx > 0 &&
        typeof m.textureSet === 'string' && m.textureSet.trim() !== '' &&
        m.channels?.color === 'sRGB' &&
        m.illumination === 'static-baked' &&
        entry.provenance.includes('breezeos94_phase1_scene.py');
      if (!ok) allFields = false;
      detail.push(`${m.materialName}:${m.binding}/${m.channels?.color}/${m.illumination}`);
    }
  }
  record('PB2', 'unlit-baked metadata is complete (sRGB/static-baked/atlas/textureSet/provenance)', allFields, detail.join('; '));
}

// ---- 3. Atlas provenance: files real at declared size -----------------------
if (parsed) {
  let allReal = true;
  let detail = [];
  for (const entry of parsed.assets) {
    for (const m of entry.materials) {
      if (m.binding !== 'unlit-baked') continue;
      const png = assertPng(join(OUT, m.atlas));
      const sizeOk = png.ok && png.size && png.size[0] === m.atlasSize.widthPx && png.size[1] === m.atlasSize.heightPx && png.bytes > 1024;
      if (!sizeOk) allReal = false;
      detail.push(`${m.atlas}: ${png.ok ? png.size[0] + 'x' + png.size[1] + ' ' + png.bytes + 'B' : 'missing'}`);
    }
  }
  record('PB3', 'every claimed atlas is a real PNG at the declared atlasSize', allReal, detail.join('; '));
}

// ---- 4. Fixed-camera reference dimensions + comparison record ---------------
{
  const ref = assertPng(REFERENCE);
  const bak = assertPng(BAKED);
  const dimsOk = ref.ok && bak.ok && ref.size && bak.size && ref.size[0] === 1920 && ref.size[1] === 1080 && bak.size[0] === 1920 && bak.size[1] === 1080;
  record('PB4', 'fixed-camera reference + baked pair are real 1920x1080 PNGs', dimsOk, `ref=${ref.ok ? ref.size[0] + 'x' + ref.size[1] : 'missing'}, baked=${bak.ok ? bak.size[0] + 'x' + bak.size[1] : 'missing'}`);
}

{
  let ok = false;
  let detail = '';
  try {
    const rec = JSON.parse(readFileSync(COMPARISON, 'utf8'));
    const hasRegions = Array.isArray(rec.sampleRegions) && rec.sampleRegions.length >= 5 &&
      rec.sampleRegions.every((r) => Array.isArray(r.bounds) && typeof r.interiorThreshold === 'number' && Array.isArray(r.measuredDelta) && typeof r.measuredDelta[0] === 'number');
    // R02 s13.3: binding thresholds always carry a number; each region records
    // its metric (interior color patches / edge band / shadow contact).
    const hasThresholds = rec.bindingThresholds && typeof rec.bindingThresholds === 'object' &&
      ['interior', 'edge', 'shadowContact', 'highlight', 'neutralGray'].every((k) => typeof rec.bindingThresholds[k] === 'number');
    const hasMetrics = Array.isArray(rec.sampleRegions) && rec.sampleRegions.every((r) => r.metric === 'interior' || r.metric === 'edge');
    const cameraOk = Array.isArray(rec.camera?.position) && Array.isArray(rec.camera?.target) && typeof rec.camera?.lens_mm === 'number';
    // Browser loader comparison honesty: PASS only with observed browser
    // evidence, otherwise UNVERIFIED — never a bare claim.
    const loader = rec.browserLoaderComparison || {};
    const loaderHonest =
      (loader.status === 'PASS' && loader.observed && Array.isArray(loader.observed.decodedPx)) ||
      (loader.status === 'UNVERIFIED' && !loader.observed);
    ok = hasRegions && hasThresholds && hasMetrics && cameraOk && loaderHonest && rec.artisticApproval === false &&
      rec.colorPath === 'sRGB' && rec.postProcessing === false;
    detail = `regions=${rec.sampleRegions?.length}, thresholds=${hasThresholds ? 'recorded' : 'missing'}, loader=${loader.status}, approval=${String(rec.artisticApproval)}`;
  } catch (e) {
    detail = e.message;
  }
  record('PB5', 'fixed-camera comparison record is machine-measured and honest', ok, detail);
}

// ---- Verdict ---------------------------------------------------------------
const fails = results.filter((r) => !r.passed);
console.log('F01A-B production Blender visual-bake proof');
console.log(`Baked manifest: ${MANIFEST}`);
console.log('');
for (const r of results) {
  console.log(`  ${r.passed ? 'PASS' : 'FAIL'}  ${r.id}  ${r.name}`);
  console.log(`        measured: ${r.measured}`);
}
console.log('');
if (fails.length === 0) {
  console.log('GREEN: real baked atlases, unlit-baked metadata, and 1920x1080 fixed-camera reference exists.');
  console.log('Limits: measured lit-vs-baked deltas record PASS/FAIL per region; browser KHR_materials_unlit comparison is PASS-with-evidence or honestly UNVERIFIED.');
  process.exit(0);
}
console.log(`RED: ${fails.length} production-bake check(s) failed.`);
process.exit(1);