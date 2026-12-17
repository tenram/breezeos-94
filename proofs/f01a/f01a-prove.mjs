// F01A — Phase 1 Blender asset-authoring proof (real artifacts only).
//
// Asserts, with real files, that the Blender pipeline produced a reusable
// source scene, real renders, and a manifest that satisfies the runtime
// contract (Contract-Specification.md §9/§11, Master-Plan F01A).
//
// Machine checks only. It never accepts a fabricated file: every artifact is
// validated by magic bytes, expected dimensions, and the shared runtime
// contract module.
//
// Run (from the project root):
//   node proofs/f01a/f01a-prove.mjs [outDir] [runtimeManifestPath]
// Exit 0 = GREEN (all F01A checks pass). Exit 1 = RED.

import { readFileSync, statSync, openSync, readSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import {
  planAssetLoading,
  validateAssetManifest,
} from '../../src/runtime/assetManifest.ts';

const OUT = process.argv[2] ?? 'assets/blender/out';
const RUNTIME_MANIFEST_PATH = process.argv[3] ?? join(OUT, 'breezeos94-asset-manifest.json');

const results = [];
const record = (id, name, passed, measured) => results.push({ id, name, passed, measured });

function readBytes(path, n) {
  const b = Buffer.alloc(n);
  const fd = openSync(path, 'r');
  try {
    const r = readSync(fd, b, 0, n, 0);
    return b.subarray(0, r);
  } finally {
    closeSync(fd);
  }
}

function pngDims(buf) {
  if (buf.length < 24) return null;
  // PNG: 8-byte signature, IHDR length+type, then width/height as BE u32.
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  return [w, h];
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// ---- 1. .blend source -----------------------------------------------------
try {
  const blendPath = join(OUT, 'breezeos94_phase1.blend');
  const head = readBytes(blendPath, 7).toString('latin1');
  const size = statSync(blendPath).size;
  const pass = head === 'BLENDER' && size > 100_000;
  record('A1', '.blend saved and is a real Blender file', pass, `magic=${JSON.stringify(head)}, ${size} bytes`);
} catch {
  record('A1', '.blend saved and is a real Blender file', false, 'unreadable or missing');
}

// ---- 2. Real renders ------------------------------------------------------
for (const [id, file, cam] of [
  ['A2', 'render_overview.png', 'CAM_OVERVIEW'],
  ['A3', 'render_crt_focus.png', 'CAM_CRT_FOCUS'],
]) {
  try {
    const path = join(OUT, file);
    const head = readBytes(path, 8);
    const dims = pngDims(readBytes(path, 24));
    const size = statSync(path).size;
    const pass = head.equals(PNG_MAGIC) && dims !== null && dims[0] === 1280 && dims[1] === 720 && size > 10_000;
    record(id, `${cam} render is real (1280x720 PNG)`, pass, `${size} bytes, dims ${dims ? dims.join('x') : 'unparsed'}`);
  } catch {
    record(id, `${cam} render is real (1280x720 PNG)`, false, 'unreadable or missing');
  }
}

// ---- 3. Authoring manifest -------------------------------------------------
try {
  const raw = readFileSync(join(OUT, 'breezeos94_manifest.json'), 'utf8');
  const m = JSON.parse(raw);
  const pass =
    m.project === 'BreezeOS-94' &&
    Array.isArray(m.anchors) &&
    m.anchors.length >= 8 &&
    Array.isArray(m.camera_rigs?.poses) === false &&
    typeof m.camera_rigs === 'object' &&
    Object.keys(m.camera_rigs.poses).length === 2 &&
    m.export_ready === true;
  record('A4', 'authoring manifest embedded and exported', pass, `anchors=${Array.isArray(m.anchors) ? m.anchors.length : 'na'}, cameras=${m.camera_rigs ? Object.keys(m.camera_rigs.poses).length : 'na'}, export_ready=${m.export_ready}`);
} catch {
  record('A4', 'authoring manifest embedded and exported', false, 'unreadable or invalid JSON');
}

// ---- 4. Runtime manifest validates + both renders plan real ----------------
{
  const runtimeManifest = runManifestChecks();
  record('A5', 'runtime manifest validates against the shared contract', runtimeManifest.valid, runtimeManifest.error ?? `assets=${runtimeManifest.plan?.length}`);
  record('A6', 'both real renders load as real at the manifest boundary', runtimeManifest.planReal, runtimeManifest.plan?.map((p) => `${p.id}:${p.state}`).join(', ') ?? 'no plan');
}

function runManifestChecks() {
  try {
    const raw = readFileSync(RUNTIME_MANIFEST_PATH, 'utf8');
    const parsed = validateAssetManifest(JSON.parse(raw));
    if (!parsed.ok) return { valid: false, error: parsed.errors.join('; ') };
    const present = new Set(['render_overview.png', 'render_crt_focus.png']);
    const plan = planAssetLoading(parsed.manifest, present);
    const planReal = plan.every((p) => p.state === 'real');
    return { valid: true, plan, planReal };
  } catch (e) {
    return { valid: false, error: e.message };
  }
}

// ---- Verdict ---------------------------------------------------------------
const fails = results.filter((r) => !r.passed);
console.log('F01A Blender asset-authoring proof');
console.log(`Output dir: ${OUT}`);
console.log('');
for (const r of results) {
  console.log(`  ${r.passed ? 'PASS' : 'FAIL'}  ${r.id}  ${r.name}`);
  console.log(`        measured: ${r.measured}`);
}
console.log('');
if (fails.length === 0) {
  console.log('GREEN: real .blend, real renders, and a contract-valid manifest exist.');
  process.exit(0);
}
console.log(`RED: ${fails.length} F01A check(s) failed. Real artifacts required for a Blender PASS.`);
process.exit(1);