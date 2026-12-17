// O03 — bounded visual/reference validation harness for the Blender renders.
//
// What this proves (machine evidence only, no artistic claim):
//   V1  Both render files exist and are real PNGs (magic bytes).
//   V2  Dimensions match the manifest claim (1280x720, IHDR).
//   V3  The pixel data is non-blank (real rendered content, not a solid
//       fill): variance over the inflated IDAT scanline bytes exceeds a
//       floor, and the files are non-trivial in size.
//   V4  The runtime manifest actually references both slots and validates
//       against the shared contract.
//   V5  A visual reference sheet (actual image evidence) is written under
//       proofs/o03/artifacts/ embedding the REAL render PNGs side by side,
//       so a human can review composition.
//
// Honest boundary: this harness returns GREEN only for the machine checks
// above. It NEVER prints artistic approval — composition judgment is a human
// review of the reference sheet (the fixed-camera AGY lane), not a machine
// verdict.
//
// Run (from the project root):
//   node proofs/o03/o03-visual-reference.mjs
// Exit 0 = GREEN (machine checks pass). Exit 1 = RED.
import { readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { inflateSync } from 'node:zlib';
import { validateAssetManifest } from '../../src/runtime/assetManifest.ts';

const OUT = 'assets/blender/out';
const MANIFEST = join(OUT, 'breezeos94-asset-manifest.json');
const ARTIFACTS = 'proofs/o03/artifacts';
const SLOTS = [
  { id: 'overview-render', file: 'render_overview.png', cam: 'CAM_OVERVIEW' },
  { id: 'crt-focus-render', file: 'render_crt_focus.png', cam: 'CAM_CRT_FOCUS' },
];

const results = [];
const record = (id, name, passed, measured) => results.push({ id, name, passed, measured });

// ---- PNG parsing (bounded: header + inflated IDAT variance) -----------------
function pngInspect(filePath) {
  const buf = readFileSync(filePath);
  const magic = buf.subarray(0, 8).toString('hex');
  if (magic !== '89504e470d0a1a0a') return { ok: false, reason: `not a PNG (magic ${magic})` };
  // IHDR chunk: width at 16, height at 20 (big-endian).
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  // Concatenate IDAT chunks and inflate to raw scanline bytes (incl. filter
  // bytes per row). A blank/solid image inflates to near-uniform bytes.
  const idat = [];
  let off = 8;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.subarray(off + 4, off + 8).toString('ascii');
    if (type === 'IDAT') idat.push(buf.subarray(off + 8, off + 8 + len));
    if (type === 'IEND') break;
    off += 12 + len;
  }
  if (idat.length === 0) return { ok: false, reason: 'no IDAT chunk' };
  const raw = inflateSync(Buffer.concat(idat));
  // Sample variance over the raw bytes (bounded: every 64th byte).
  const sample = [];
  for (let i = 0; i < raw.length; i += 64) sample.push(raw[i]);
  const n = sample.length;
  const mean = sample.reduce((a, b) => a + b, 0) / n;
  const variance = sample.reduce((a, b) => a + (b - mean) * (b - mean), 0) / n;
  return { ok: true, width, height, idatBytes: raw.length, variance, size: buf.length };
}

// ---- V1..V3: real, correctly-sized, non-blank renders ----------------------
const inspections = {};
for (const slot of SLOTS) {
  const file = join(OUT, slot.file);
  try {
    const info = pngInspect(file);
    if (!info.ok) {
      record(`V1-${slot.id}`, `${slot.cam} ${slot.file} is a real PNG`, false, info.reason);
      continue;
    }
    inspections[slot.id] = info;
    record(`V1-${slot.id}`, `${slot.cam} ${slot.file} is a real PNG`, true, `${info.width}x${info.height}, ${(info.size / 1024).toFixed(0)} KB`);
    record(`V2-${slot.id}`, `${slot.cam} ${slot.file} matches manifest dimensions`, info.width === 1280 && info.height === 720, `${info.width}x${info.height} vs claimed 1280x720`);
    const nonBlank = info.variance > 200; // near-solid images sit far below this
    record(`V3-${slot.id}`, `${slot.cam} ${slot.file} is non-blank (has real rendered content)`, nonBlank, `idat=${info.idatBytes} B, variance=${info.variance.toFixed(1)}`);
  } catch (e) {
    record(`V1-${slot.id}`, `${slot.cam} ${slot.file} is a real PNG`, false, e.message);
  }
}

// ---- V4: manifest references both slots and validates -----------------------
let manifest = null;
try {
  const parsed = validateAssetManifest(JSON.parse(readFileSync(MANIFEST, 'utf8')));
  if (!parsed.ok) {
    record('V4', 'runtime manifest validates and references both slots', false, parsed.errors.join('; '));
  } else {
    manifest = parsed.manifest;
    const ids = manifest.assets.map((a) => a.id);
    const both = SLOTS.every((s) => ids.includes(s.id));
    record('V4', 'runtime manifest validates and references both slots', both, `slots=${ids.join(', ')}`);
  }
} catch (e) {
  record('V4', 'runtime manifest validates and references both slots', false, e.message);
}

// ---- V5: write the visual reference sheet (actual image evidence) -----------
mkdirSync(ARTIFACTS, { recursive: true });
const sheetPath = join(ARTIFACTS, 'o03-visual-reference.html');
const rows = SLOTS.map((slot) => {
  const relFile = relative(ARTIFACTS, join(OUT, slot.file));
  const info = inspections[slot.id];
  const meta = info ? `${info.width}x${info.height} · ${(info.size / 1024).toFixed(0)} KB · variance ${info.variance.toFixed(1)}` : 'missing';
  return `<div class="slot"><h3>${slot.cam} · ${slot.file}</h3><img src="${relFile}" alt="${slot.cam} render"><p class="meta">${meta}</p></div>`;
}).join('\n');
writeFileSync(
  sheetPath,
  `<!doctype html><html><head><meta charset="utf-8"><title>O03 visual reference</title>
<style>body{font-family:monospace;background:#101418;color:#e2e8f0;margin:2rem}.slot{margin-bottom:2rem;border:1px solid #334155;padding:1rem;background:#1a2029}img{max-width:100%;border:1px solid #0f172a}h3{margin:0 0 .5rem}.meta{color:#94a3b8;font-size:.85rem}h1{font-size:1.1rem}em{color:#fbbf24}</style></head>
<body><h1>O03 visual reference — BreezeOS-94 Blender renders (real files)</h1>
<p><em>Machine evidence only. Artistic/composition approval is NOT claimed by this harness; it requires human review of these renders (fixed-camera AGY lane).</em></p>
${rows}
</body></html>`
);
record('V5', 'visual reference sheet written (image evidence for human review)', true, relative(process.cwd(), sheetPath));

// ---- Verdict ----------------------------------------------------------------
const required = results.map((r) => r.id).filter((id) => id.startsWith('V'));
const fails = results.filter((r) => r.passed === false);
console.log('O03 visual/reference harness (machine checks only)');
for (const r of results) {
  console.log(`  ${r.passed ? 'PASS' : 'FAIL'}  ${r.id}  ${r.name}`);
  console.log(`        measured: ${r.measured}`);
}
console.log('');
if (fails.length === 0) {
  console.log('GREEN: both Blender renders are real, correctly sized, non-blank PNGs referenced by a valid manifest.');
  console.log('Artistic approval is NOT claimed: review proofs/o03/artifacts/o03-visual-reference.html for composition.');
  process.exit(0);
}
console.log(`RED: ${fails.length} visual-reference check(s) failed.`);
process.exit(1);
