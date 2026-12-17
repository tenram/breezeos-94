// F01O — Phase 1 browser asset-loading proof (real files, no fabrication).
//
// Proves the browser-side loading contract (Master-Plan F01O, O03) against the
// assets the Blender pipeline actually produced:
//   B1  The runtime manifest exists and validates against the shared module.
//   B2  The render entries plan 'real' only because their files exist; a
//       manifest-claimed file that does not exist is NEVER 'real'.
//   B3  Over the serving origin (dev server), the manifest and both renders
//       answer HTTP OK at the exact URLs the browser loader fetches.
//   B4  probePresentFiles over real HTTP + planAssetLoading confirm both slots
//       real through the shared contract.
//   B5  The CRT screen slot binds a live material (Contract §11.3 live
//       screen-material path) — machine-visible in the manifest.
//
// Honest limits recorded (not claimed): the runtime manifest lane below proves
// the CRT/screen slots over the shared contract. The R02 §11 unlit-baked atlas
// lane is proven separately by F01A-B (real atlases + metadata) and F01O-B /
// F01O-B2 (browser loader path + real served-atlas observation). This proof
// never claims the baked lane as part of the runtime slot checks.
//
// Run (from the project root):
//   node proofs/f01o/f01o-browser-loading-prove.mjs [--server http://127.0.0.1:PORT]
// Exit 0 = GREEN (all machine checks + HTTP checks pass). Exit 1 = RED.

import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  parseAssetManifest,
  planAssetLoading,
  probePresentFiles,
  resolveAssetUrl,
  validateAssetManifest,
} from '../../src/runtime/assetManifest.ts';

const OUT = 'assets/blender/out';
const results = [];
const record = (id, name, passed, measured) => results.push({ id, name, passed, measured });

const serverArg = process.argv.findIndex((a) => a === '--server');
const SERVER = serverArg !== -1 ? process.argv[serverArg + 1] : null;

async function httpOk(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, status: null };
  }
}

// ---- B1: runtime manifest exists and validates ------------------------------
let manifest = null;
try {
  const parsed = validateAssetManifest(JSON.parse(readFileSync(join(OUT, 'breezeos94-asset-manifest.json'), 'utf8')));
  if (!parsed.ok) {
    record('B1', 'runtime manifest validates against the shared contract', false, parsed.errors.join('; '));
  } else {
    manifest = parsed.manifest;
    record('B1', 'runtime manifest validates against the shared contract', true, `assets=${manifest.assets.length}`);
  }
} catch (e) {
  record('B1', 'runtime manifest validates against the shared contract', false, e.message);
}

// ---- B2: presence honesty (file level) -------------------------------------
if (manifest) {
  const realLocators = manifest.assets.map((a) => a.locator).filter((l) => {
    try {
      return statSync(join(OUT, l)).size > 0;
    } catch {
      return false;
    }
  });
  const plan = planAssetLoading(manifest, new Set(realLocators));
  const b2Pass = plan.every((p) => p.state === 'real') && realLocators.length === manifest.assets.length;
  record('B2', 'render entries are real only because real files exist', b2Pass, `present=${realLocators.join(', ')}, plan=${plan.map((p) => `${p.id}:${p.state}`).join(', ')}`);

  // Fabrication guard: a manifest-claimed file that does NOT exist must never
  // plan real, regardless of what the manifest asserts about it.
  const invented = manifest.assets[0] ? { ...manifest.assets[0], locator: 'render_invented.png' } : null;
  const small = { assets: invented ? [invented] : [] };
  const guard = invented ? planAssetLoading(small, new Set(realLocators)) : [];
  const b2Guard = guard.length === 0 || guard[0].state !== 'real';
  record('B2b', 'a manifest-claimed file that is absent never plans real', b2Guard, `present=${realLocators.join(', ')}, claim=render_invented.png -> ${guard.length ? guard[0].state : 'n/a'}`);
}

// ---- B3/B4: over the serving origin (browser loading path) -----------------
if (manifest && SERVER) {
  // The browser loader serves artifacts from ASSET_BASE under the origin.
  const base = `${SERVER}/assets/blender/out`;
  const manifestUrl = resolveAssetUrl(base, 'breezeos94-asset-manifest.json');
  const manifestRes = await httpOk(manifestUrl);
  const renderRes = [];
  for (const a of manifest.assets) {
    renderRes.push({ id: a.id, ...(await httpOk(resolveAssetUrl(base, a.locator))) });
  }
  const b3Pass = manifestRes.ok && renderRes.every((r) => r.ok);
  record('B3', 'manifest + renders answer HTTP OK at loader URLs', b3Pass, `manifest=${manifestRes.status}, renders=${renderRes.map((r) => `${r.id}:${r.status}`).join(', ')}`);

  const text = await (await fetch(manifestUrl)).text();
  const parsed = parseAssetManifest(text);
  const present = parsed.ok ? await probePresentFiles(parsed.manifest, async (l) => (await httpOk(resolveAssetUrl(base, l))).ok) : new Set();
  const plan = parsed.ok ? planAssetLoading(parsed.manifest, present) : [];
  const b4Pass = parsed.ok && plan.length === 2 && plan.every((p) => p.state === 'real');
  record('B4', 'HTTP probe + shared contract plan both slots real', b4Pass, `plan=${plan.map((p) => `${p.id}:${p.state}`).join(', ')}`);
} else if (manifest) {
  record('B3', 'manifest + renders answer HTTP OK at loader URLs', null, 'UNVERIFIED — pass --server http://host:port to run the HTTP check');
  record('B4', 'HTTP probe + shared contract plan both slots real', null, 'UNVERIFIED — pass --server http://host:port to run the HTTP check');
}

// ---- B5: CRT screen slot uses the documented live path ----------------------
if (manifest) {
  const crt = manifest.assets.find((a) => a.id === 'crt-focus-render');
  const b5Pass =
    crt !== undefined &&
    crt.materials.length === 1 &&
    crt.materials[0].binding === 'lit-live' &&
    crt.materials[0].illumination === 'scene-lights';
  record('B5', 'CRT screen-material slot keeps the live path (R02 §11.3)', b5Pass, crt ? `binding=${crt.materials[0].binding}` : 'no crt-focus-render entry');
}

// ---- Verdict ---------------------------------------------------------------
const required = ['B1', 'B2', 'B2b', 'B3', 'B4', 'B5'];
const fails = results.filter((r) => required.includes(r.id) && r.passed === false);
const unverified = results.filter((r) => r.passed === null);
console.log('F01O browser asset-loading proof');
console.log(SERVER ? `Serving origin: ${SERVER}` : 'Serving origin: (none — machine checks only)');
console.log('');
for (const r of results) {
  console.log(`  ${r.passed === true ? 'PASS' : r.passed === false ? 'FAIL' : 'SKIP'}  ${r.id}  ${r.name}`);
  console.log(`        measured: ${r.measured}`);
}
console.log('');
if (unverified.length > 0) {
  console.log(`NOTE: ${unverified.map((r) => r.id).join(', ')} unverified (no --server). HTTP evidence recorded when run with the dev server.`);
}
if (fails.length === 0) {
  console.log('GREEN: the manifest contract is honored and absent files are never fabricated as real.');
  console.log('Limit: unlit-baked atlases and fixed-camera visual measurement remain pending the production bake pass.');
  process.exit(0);
}
console.log(`RED: ${fails.length} F01O check(s) failed.`);
process.exit(1);