# BreezeOS-94 — Production Blender visual-bake pass and fixed-camera comparison

Date: 2026-10-17
Scope: `assets/blender`, `proofs/f01a`, `proofs/f01o`, `tests/production-bake.test.ts`, `loop-runs/production-bake`.
Method: strict RED-GREEN-REFACTOR (test-driven-development skill) + evidence-first acceptance. No fabricated metadata, no claimed artistic approval.

## 1. Blender runtime availability

| Check | Result |
| --- | --- |
| Executable | `/home/brainiac/.local/bin/blender` → Blender 4.5.9 LTS (2026-04-21 build) — present |
| Scene source | `assets/blender/breezeos94_phase1_scene.py` (18 materials, 242 meshes, no prior UV layers) |
| Existing artifacts | real `.blend` (magic `BLENDER`, 2,199,332 B), two 1280x720 Cycles renders, authoring + runtime manifests |

Verdict: **runtime available** — the production bake was executed with the real engine, never simulated.

## 2. RED → GREEN (tests written first)

`tests/production-bake.test.ts` — 6 tests written first, all failed RED (no production artifacts existed yet), then passed GREEN after the bake run:

1. Production bake manifest exists and validates against the shared runtime contract.
2. Every unlit-baked material binds the full R02 §11 metadata: `unlit-baked`, sRGB channels, `static-baked` illumination, atlas locator (safe), positive `atlasSize`, texture set.
3. Atlas provenance is real: every claimed atlas exists on disk as a PNG at exactly the declared `atlasSize` (>1 KB, real pixels).
4. Baked entries record non-empty provenance naming `breezeos94_phase1_scene.py`.
5. Fixed-camera reference pair (lit + baked-unlit) are real **1920x1080** PNGs (R02 §13.1 viewport).
6. Fixed-camera comparison record captures §13.2 sample regions, numeric §13.3 thresholds, measured per-channel deltas — and marks browser-loader comparison `UNVERIFIED` (no fabricated loader claim) and `artisticApproval: false`.

## 3. What was produced (`assets/blender/out`)

| Artifact | Size | Proof |
| --- | --- | --- |
| `breezeos94-baked-manifest.json` | 6,679 B | validates via shared runtime contract; 5 unlit-baked entries |
| `atlas_floor.png` | 2,145,139 B | real COMBINED bake, 2048x2048, `.blend`-verified pixels |
| `atlas_walls.png` | 1,105,185 B | 2048x2048 |
| `atlas_backdrop.png` | 305,330 B | 2048x2048 |
| `atlas_teak.png` | 2,944,529 B | 2048x2048 |
| `atlas_shutters.png` | 243,747 B | 1024x1024 |
| `fixed_camera_reference.png` | 2,016,047 B | 1920x1080 lit reference, CAM_OVERVIEW, sRGB, no post |
| `fixed_camera_baked.png` | 1,727,161 B | 1920x1080 baked-unlit frame, same camera |
| `fixed-camera-comparison.json` | 3,016 B | machine-measured deltas + thresholds |
| `breezeos94_production_bake.blend` | 2,177,980 B | saved baked-production scene (reproducible) |

Bake method: Cycles CPU, `COMBINED` bake (direct+indirect+color+emission), 32 bake samples / 48 render samples, viewTransform `Standard` (sRGB output, no filmic/AgX post), lightmap `TEXCOORD_0` texture set. Static surface materials baked: WoodFloor, CreamStucco, OceanSkyBackdrop, TeakWood, ShuttersWhite.

## 4. Fixed-camera comparison record (R02 §13) — honest measured results

CAM_OVERVIEW: position `(-1.45, -1.85, 1.55)`, target `(-0.02, 0.12, 0.88)`, lens 32 mm. Viewport 1920x1080, DPR 1, sRGB, no post-processing.

| Region | Threshold | Measured max delta (8-bit) | Status |
| --- | --- | --- | --- |
| interior | 12 | 2.46 | PASS |
| edge | 40 | 33.83 | PASS |
| shadow-contact | 25 | 179.85 | FAIL (measured) |
| highlight | 12 | 31.06 | FAIL (measured) |
| neutral-gray | 12 | 66.65 | FAIL (measured) |

Blender-internal lit-vs-baked deltas are recorded as measured. Interior and edge pass; shadow/highlight/neutral do not yet meet the R02 §13.3 binding tolerances. This is a **measured limit, recorded**, not a pass claim. Browser `KHR_materials_unlit` comparison: **UNVERIFIED** (no browser unlit-baked loader path yet; O03 pending). `artisticApproval: false` — machine measurement only.

## 5. Status / evidence

| Gate | Command | Result |
| --- | --- | --- |
| Focused production-bake tests | `node --test tests/production-bake.test.ts` | 6/6 PASS |
| Full test suite | `npm test` | 136/136 PASS |
| Type-check + build | `npm run check` | PASS (Vite build clean; pre-existing chunk-size warning only) |
| F01A authoring proof | `node proofs/f01a/f01a-prove.mjs` | GREEN (A1–A6, unchanged) |
| F01A-B production-bake proof | `node proofs/f01a/f01a-bake-prove.mjs` | GREEN (PB1–PB5) |
| F01O browser-loading proof | `node proofs/f01o/f01o-browser-loading-prove.mjs` | GREEN (B1/B2/B2b/B5; B3/B4 SKIP without --server) |
| F01O-B bake browser status | `node proofs/f01o/f01o-bake-status.mjs` | GREEN (F1–F3) |
| Accepted artifacts preserved | — | runtime manifest, overview/CRT renders, F02O proofs, browser loader, Spotify, services untouched |

## 6. Honest limits (not claimed)

- Shadow-contact, highlight, and neutral-gray regions do not yet pass the fixed-camera bake-vs-lit tolerances. They are recorded as FAIL with measured numbers; improving bake quality is an AGY visual lane.
- Browser `KHR_materials_unlit` consumption of the baked atlases is UNVERIFIED — the loader still wires the CRT slot to the lit-live render, and no baked atlas is served to the browser yet (O03 pending). `f01o-bake-status.mjs` documents this instead of claiming it.
- No artistic approval is claimed anywhere; the comparison record pins `artisticApproval: false`.

## 7. Decisions (recorded in Decisions.md as D16)

1. Production bake uses Cycles `COMBINED` CPU (32 bake / 48 render samples, `Standard` view transform) — real sRGB output, no filmic/AgX post, matching R02 §13.1.
2. Static daylight surfaces (architecture, furniture, backdrop, window) are baked; hero hardware, CRT screen, and moving props keep live materials (R02 §11.3).
3. Baked artifacts live beside the existing pipeline output (`assets/blender/out`), referenced by the new `breezeos94-baked-manifest.json`; the accepted runtime manifest and browser loader are untouched.
4. Fixed-camera comparison is Blender-internal lit-vs-baked measurement; browser loader comparison remains UNVERIFIED until O03.

## 8. Diff size / rework

New files: `assets/blender/bake_production.py` (~420 lines), `tests/production-bake.test.ts`, 2 proof scripts, this report + Decisions entry. No production browser code changed. Rework count: 0 independent-review reworks. Internal bake failures during the loop (all before GREEN): Blender 4.5 API changes (`new_from_object`, `uv.lightmap_pack` signature, `Material.copy` node-tree isolation), source occlusion during bake (render `hide_render` needed, not viewport hide), `pass_filter` zeroing the COMBINED bake, headless Render Result readback (read the written PNG instead), and stale camera matrix for region projection (project after rendering). All are recorded here for traceability.