# BreezeOS-94 — Phase 1 work pack: Blender-to-browser visual asset pipeline (Blender-next)

Date: 2026-10-17
Scope: `assets/blender`, `src/runtime/assetManifest.ts`, `src/components/room` (asset-loading boundary), `tests/asset-pipeline.test.ts`, `proofs/f01a`, `proofs/f01o`, this loop report.
Method: strict RED-GREEN-REFACTOR (test-driven-development skill) + evidence-first acceptance.

## 1. Blender availability

| Check | Result |
| --- | --- |
| Executable | `/home/brainiac/.local/bin/blender` — Blender 4.5.9 LTS (2026-04-21 build) |
| Headless run | `blender -b -E BLENDER_WORKBENCH --python-expr "import bpy"` → OK |
| Verdict | **Available** — took the real-pipeline branch (no BLOCKED report needed). No secrets or external personal data were read; only local render output. |

## 2. What was built (RED → GREEN)

### 2.1 17 contract tests, written first (`tests/asset-pipeline.test.ts`)
RED verified: module `src/runtime/assetManifest.ts` did not exist → import failure.
GREEN verified: 14/14 then 17/17 pass. Covers Contract-Specification §9 (`AssetManifest`), §11 material-binding machine checks (unlit-baked sRGB/static/atlas, lit-live scene-lights), locator safety, anchor shape, and the **no-fabrication** loading plan: an asset is `real` only when its file (and any baked atlas) is actually present; a manifest-claimed missing file is always `fallback`.

### 2.2 `src/runtime/assetManifest.ts` — pure runtime contract (no THREE/DOM/fetch)
- Types per §9 / §11.
- `validateAssetManifest`, `parseAssetManifest`, `isSafeLocator` (rejects absolute, `..`, URL schemes, backslashes).
- `probePresentFiles(manifest, probe)` — present set confirmed only by the injected probe (the no-fabrication boundary, side effects kept out of the pure layer).
- `planAssetLoading(manifest, presentFiles)` — `real` | `fallback(missing-file | missing-atlas)`.
- `resolveAssetUrl(base, locator)`.

### 2.3 `assets/blender/export_phase1.py` — headless export driver (F01A)
- Builds the approved scene (`runpy` of `breezeos94_phase1_scene.py` → `main()`), renders `CAM_OVERVIEW` + `CAM_CRT_FOCUS` with Cycles CPU (64 samples, AgX→Filmic fallback), saves the `.blend`, and emits the raw authoring manifest plus the runtime AssetManifest whose locators are the real files this run wrote.
- Bug fixed in the existing scene script: `bmesh.ops.create_cone` rejects `cap_triangles=` on Blender 4.5.9 (one line removed).

### 2.4 `src/components/room/roomAssetLoader.ts` — browser loading boundary
- `fetchAssetManifest`, `browserProbe` (HEAD), `useBlenderReferenceTexture(manifest, slotId, base, fallbackTexture)` — starts procedural and only swaps to the real Blender render after network confirmation.
- `publishBlenderAssetStatus` → `window.__BREEZOS_ASSET_STATUS__` (same read-only debug convention as `window.__THREE_DEBUG`), so browser proofs observe the honest slot verdict.
- Wired into `RoomScene.tsx`: manifest fetched once; the CRT screen slot loads the real `render_crt_focus.png` (the §11.3 live screen-material path) and falls back to the procedural canvas texture otherwise. `npm run build`-clean and honest: nothing fabricates a `.blend/.glb/render`.

## 3. Real artifacts (assets/blender/out)

| Artifact | Size | Proof |
| --- | --- | --- |
| `breezeos94_phase1.blend` | 2,199,332 B | magic `BLENDER`, >100 KB |
| `render_overview.png` | 1,111,435 B | PNG magic, 1280×720, >10 KB |
| `render_crt_focus.png` | 1,074,557 B | PNG magic, 1280×720, >10 KB |
| `breezeos94_manifest.json` | 2,731 B | project/anchors(9)/camera_rigs(2)/export_ready=true |
| `breezeos94-asset-manifest.json` | 2,047 B | validates against runtime contract; 2 entries |

## 4. Status / evidence

| Gate | Command | Result |
| --- | --- | --- |
| Focused tests (17 phase-1) | `node --test tests/asset-pipeline.test.ts` | 17/17 PASS |
| Full test suite | `npm test` | 127/127 PASS |
| Type-check + build | `npm run check` | PASS (Vite build clean; pre-existing chunk-size warning only) |
| F01A authoring proof | `node proofs/f01a/f01a-prove.mjs` | **GREEN** (A1–A6) |
| F01O browser-loading proof | `node proofs/f01o/f01o-browser-loading-prove.mjs --server http://127.0.0.1:5183` | **GREEN** (B1–B5); manifest+renders answer HTTP 200 at the exact loader URLs; absent files never plan `real` |
| F01O live room smoke | `PLAYWRIGHT_EXECUTABLE_PATH=… TARGET_URL=… node proofs/f01o/f01o-room-smoke.cjs` | **PASS** — CRT slot reports `state:real, locator:render_crt_focus.png`, zero page errors |
| Parent `make check` | — | Not run: `make` is not installed in this environment (harness gate unavailable; project gate `npm run check` passed). |

**Blender PASS claim** is backed by real files and two real Cycles renders (F01A GREEN). The browser PASS claim is backed by HTTP 200 at loader URLs, the shared contract plan, and the live DOM slot flip to `real`.

## 5. Honest limits (not claimed)

- No unlit-baked `KHR_materials_unlit` atlases yet — production baking is the later V02/AGY pass. F01O therefore proves the live/loader path plus manifest contract, and records the bake path as pending (recorded in `f01o-browser-loading-prove.mjs`).
- Fixed-camera visual comparison and fresh protected visual review are a separate AGY lane, not performed in this automated loop.
- The parent `make check` (gitleaks/osv) could not run; secret hygiene applied by construction (no secrets touched, only local render output; `.env.*` untouched).
- Vite production build does not include `assets/blender/out` in `dist/`; the loader honestly reports `missing-file`/`manifest-unavailable` and keeps the procedural fallback until O03 wires the servable asset path.

## 6. Decisions (+→ Decisions.md D15)

1. Real renders use Cycles CPU 64 samples 1280×720 (F01A disposable proof scale), not full production quality.
2. Proof artifacts live under `assets/blender/out/`; proofs reference them (no duplicate copies).
3. Browser slots degrade honestly via the shared contract — a missing file answers `fallback`, never `real`.
4. CRT screen is the single wire-in slot (contract §11.3 live screen-material path); the window backdrop stays procedural consistent with the Blender source.

## 7. Diff size / rework

New files ≈ 1,111 lines; changed `RoomScene.tsx` ≈ +33/−4, `breezeos94_phase1_scene.py` −1. Rework count: 0 independent-review reworks. Internal corrections during the loop (path resolution, one Blender API incompatibility, one proof URL base, one R3F `data-*` attribute removal — see F01O smoke) are recorded here for traceability.