# BreezeOS-94 — Visual reset: CRT/desktop visible UX slice

Date: 2026-10-18
Scope: CRT/desktop visible surface only. `RoomScene.tsx` (room badge, CRT focus overlay, procedural CRT boot screen), `crtSurface.ts` / `crtFocus.ts` (surface copy contracts), and the existing browser proof `proofs/visual-reset/ux-proof.mjs`. No Blender, GLB loader, bake, or services work was done in this slice.

## 1. What was verified

Ran the existing real-browser proof at 1440x900 (fresh vite dev server, real chromium):

```
node proofs/visual-reset/ux-proof.mjs
```

Result: **GREEN (U1–U6)**, evidence at `proofs/visual-reset/artifacts/ux-observed.json`.

The CRT focus surface (the surface shown when the CRT is activated) is exactly a deterministic boot screen with the two required actions — measured on the live DOM:

- boot line: `► BREEZEOS DESKTOP ◄`
- exactly **1** `ENTER DESKTOP` action
- exactly **1** `RETURN TO ROOM` action
- `0` launcher picker targets (`.crt-focus-target`)
- forbidden-text scan over the live overlay DOM: **0** hits for `SPOTIFY / WINAMP / VISUALIZER / LAUNCHER / TELEMETRY / SIMULATED / FIXTURE / DEMO PREVIEW`
- `Escape` returns to the room (overlay detaches)

The procedural CRT screen texture is the deterministic late-1990s boot screen (title `BREEZEOS '94`, status `SYSTEM READY` / `BOOTING <disk>`, hint `CLICK MONITOR OR FLOPPY TO ENTER`) enforced by `tests/crt-surface.test.ts` (forbids `SPOTIFY/WINAMP/VISUALIZER/FIXTURE/SIMULATED/DEMO PREVIEW` and asserts determinism).

## 2. Screenshot (exact path)

- **CRT focus surface (fallback)** — `proofs/visual-reset/artifacts/ux-crt-focus-fallback.png` (1440x900 PNG; 1,203 distinct 5-bit color buckets, mean RGB 73)
- Room with imported GLB primary — `proofs/visual-reset/artifacts/ux-room-imported.png` (1440x900; 833 buckets, mean RGB 148)
- Desktop — `proofs/visual-reset/artifacts/ux-desktop.png` (1440x900; 4,116 buckets, mean RGB 79)

## 3. Fix made (proof defect only, no product-code change)

The existing proof could never reach the fallback CRT focus surface: `page.route('/assets/blender/out/breezeos94_phase1.glb', ...)` passes a bare string glob that does **not** match the absolute request URL in Playwright, so the GLB kept loading and the procedural fallback never mounted. Fixed the route to a matching glob (`**/assets/blender/out/breezeos94_phase1.glb`) and added the forbidden-text scan to check U5. After the fix the proof aborts the GLB, observes `state=error`, the procedural room mounts with the CRT plane present, and the CRT focus surface is exercised and captured. Product source untouched.

## 4. Checks (PASS/BLOCKED)

| Check | Result | Evidence |
| --- | --- | --- |
| U1 imported GLB room is primary when loader ready | **PASS** | root=true, 242 meshes, `CRT_Case_Main` present |
| U2 room badge one-step ENTER DESKTOP subtitle, no fixture feed | **PASS** | `ENTER DESKTOP to start BreezeOS · 3D ROOM in the taskbar returns here` |
| U3 desktop opens, window chrome readable | **PASS** | titlebar + File/Edit/View/Help menu strip present |
| U4 3D ROOM returns to room | **PASS** | room badge visible again |
| U5 CRT focus surface = boot screen, 1 ENTER DESKTOP + 1 RETURN TO ROOM, no picker | **PASS** | bootline `► BREEZEOS DESKTOP ◄`, enter=1 return=1 picker=0 forbidden=[] |
| U5b Escape returns from CRT surface | **PASS** | overlay detached |
| U6 zero page errors | **PASS** | 0 page errors across the whole run |
| CRT boot screen copy deterministic, no fake preview/visualizer/launcher/telemetry | **PASS** | `tests/crt-surface.test.ts` (5 checks) |
| Full gate `npm run check` | **PASS** | 162/162 tests, `tsc` clean, Vite build OK (pre-existing chunk-size warning only) |

## 5. Honest record

- Screenshot pixels were not visually inspected by a human/vision model this run; the CRT-surface content is machine-verified on the live DOM (boot line, action counts, forbidden-text scan) plus the node-test copy contract. Image-read support was unavailable in this session's model.
- `[FIXTURE]` remains on the desktop window titlebar — an intentional, documented fixture badge (service panels stay labeled fixtures), not a fake preview/visualizer/launcher/telemetry surface; left unchanged.
- No Blender, GLB loader, bake, service, manifest, or credentials touched.

## 6. Diff size / rework

Proof-only change: `proofs/visual-reset/ux-proof.mjs` +~14 / -2 (route glob fix + U5 forbidden-text scan). Rework count: **1** (initial proof run failed at U5 due to the non-matching route glob; root-caused, fixed, re-run GREEN).