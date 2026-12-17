# BreezeOS-94 — Visual reset: ImportedRoom (GLB as the primary RoomScene layer)

Date: 2026-10-17
Scope: `src/runtime/importedRoom.ts` (new, pure loader URL/fallback contract), `src/components/room/ImportedRoom.tsx` (new, R3F/three-stdlib component), `src/components/room/RoomScene.tsx` (primary-layer wiring), `tests/imported-room.test.ts` (new), `proofs/visual-reset/imported-room-prove.mjs` (new, real-browser smoke), this report.
Method: test-first contract (loader URL + fallback) → component → integration → full-gate → real-browser smoke. No services were redesigned; no bake code was touched.

## 1. What was delivered

1. **`ImportedRoom`** loads the real Blender `breezeos94_phase1.glb` (330,344 bytes, glTF 2.0 header) through **three-stdlib's `GLTFLoader`** — the existing R3F/three-stdlib asset stack — and mounts the imported scene as the **primary room layer**.
2. **Fallback contract** (`resolveRoomLayer`): the imported scene is the room layer only when the loader reports `ready`; while still loading or on a loader failure the **procedural room stays mounted** as the explicit fallback. This is "preserve the procedural room as fallback only when the loader fails", enforced by a pure, node-testable function.
3. **Wiring**: `RoomScene` renders `<ImportedRoom manifest={bakedManifest}>` as the primary layer; the entire existing procedural room (fan, baked surfaces, desk, CRT, tower, floppy rack, printer, props) is passed in as the fallback children and only mounts when the GLB loader is not ready. Camera rig, lights, orbit controls and the DOM badges stay outside the swap.
4. **Observability**: the loader verdict is published to `window.__BREEZOS_IMPORTED_ROOM__` (the same read-only debug-handle convention as `__THREE_DEBUG` / `__BREEZOS_ASSET_STATUS__`), so the browser smoke observes `ready` only when a real scene actually mounted.

## 2. Test-first contract (RED → GREEN)

`tests/imported-room.test.ts` — 4 tests, written before the component (module did not exist → RED import failure), then GREEN:

1. `imported room URL resolves to the REAL verified GLB` — resolver, manifest model entry and public file agree; file starts with the glTF magic header (no fabrication).
2. `manifest model entry and the fixed default URL agree` — null/empty manifest falls back to the fixed default; never a fabricated alt locator.
3. `real GLB parses with three-stdlib GLTFLoader as a complete room` — the exact browser loader parses the served file headless: ≥200 meshes, anchor empties present, named floor/desk/CRT meshes present.
4. `resolveRoomLayer: imported only on ready` — ready → imported; loading and error → procedural (fallback only when the loader fails); never imported for anything but ready.

## 3. What was produced

| Artifact | Proof |
| --- | --- |
| `src/runtime/importedRoom.ts` | pure contract: `IMPORTED_ROOM_URL`, `resolveImportedRoomUrl`, `resolveRoomLayer`, `ImportedRoomStatus` |
| `src/components/room/ImportedRoom.tsx` | R3F component: `useImportedRoom` (three-stdlib `GLTFLoader`), fallback-children swap, `publishImportedRoomStatus`, shadow-enable on mount |
| `src/components/room/RoomScene.tsx` | **GLB is the primary layer** when ready; procedural room rides inside as fallback-only |
| `tests/imported-room.test.ts` | 4 loader URL/fallback contract tests |
| `proofs/visual-reset/imported-room-prove.mjs` + artifacts | real-browser smoke (S1–S4) + `imported-room-observed.json` + `imported-room-rendered.png` |

## 4. Status / evidence (exact)

| Gate | Command | Result |
| --- | --- | --- |
| Focused contract tests | `node --test tests/imported-room.test.ts` | 4/4 PASS |
| Full suite | `npm test` | **157/157 PASS** (153 baseline + 4 new) |
| Type-check + build | `npm run check` | PASS (tsc clean; Vite build OK; pre-existing chunk-size warning only) |
| Real-browser smoke | `node proofs/visual-reset/imported-room-prove.mjs` | **GREEN (S1–S4)** |
| Rendered frame | `proofs/visual-reset/artifacts/imported-room-rendered.png` | real 1440×900 PNG; 7,527 unique colors, mean RGB (150,149,144) — imported scene visibly renders |

Real-browser check evidence (S1–S4, chromium, vite dev server on a fresh port):

| ID | Check | Measured |
| --- | --- | --- |
| S1 | `GET /assets/blender/out/breezeos94_phase1.glb` answers **HTTP 200** | status=200, resourceType=fetch |
| S2 | loader verdict `ready` with 242 meshes | state=ready meshCount=242 url=/assets/blender/out/breezeos94_phase1.glb |
| S3 | imported scene **mounted in the live THREE scene** | root `imported-room` found; 242 meshes; `Floor_Hardwood`, `Desk_Top`, `CRT_Case_Main`, `ANCHOR_ROOM`, `ANCHOR_CRT_MONITOR` present |
| S4 | zero page errors while the GLB loads/mounts | none |

## 5. Honest record (changed behavior, confirmed, not hidden)

- **The primary layer is now the GLB.** When the loader is `ready`, the GLB is the room AND the procedural room (including its baked `room-back-wall` / `room-floor` atlas surfaces) is **not mounted**. Verified live: with the GLB ready, `scene.getObjectByName('room-back-wall')` and `'room-floor'` are **false**; `__BREEZOS_ASSET_STATUS__` for those slots reads `missing-file` (the baked-surface slots live in the fallback path, by the same loader honesty: they are only real when the procedural fallback mounts and the atlas loads).
- **Consequence for the previous F01O-B3 baked-room proof**: `proofs/f01o/f01o-baked-room.mjs` now times out waiting for `room-back-wall` to be `real`, because when the GLB is primary the procedural baked surfaces are intentionally not mounted. This is the expected flip from the redefined primary layer, not a regression of the baked-asset pipeline (the blender-side proofs and the loader contract still hold; the browser baked-surface observation is now exercised only in the fallback state). **Do NOT re-run F01O-B3 as a pass/fail gate for this slice** — its precondition (procedural room as the primary layer) no longer holds.
- Visual composition approval remains `artisticApproval: false` — a separate human lane. Everything machine-measurable in scope is PASS.
- No services, credentials, manifest, or bake code were touched.

## 6. Diff size / rework

New: `src/runtime/importedRoom.ts` (~55 lines), `src/components/room/ImportedRoom.tsx` (~135), `tests/imported-room.test.ts` (4 tests), `proofs/visual-reset/imported-room-prove.mjs`, 2 artifacts, this report. Modified: `RoomScene.tsx` (import + wrap fallback layer). Rework count: **2** (type-widening on the hook state union, fixed before the gate; no behavioral rework).