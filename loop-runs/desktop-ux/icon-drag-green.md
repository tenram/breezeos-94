# BreezeOS-94 — Desktop UX: draggable icons + Start-menu label

Date: 2026-10-18
Scope: `src/runtime/windowState.ts` (pure icon-position model), `src/runtime/WindowProvider.tsx` (icon persistence), `src/components/desktop/BreezeDesktop.tsx` (drag UI + Start-menu label), `tests/icon-drag.test.ts` (new), `proofs/desktop-ux/icon-drag-prove.mjs` (new real-browser smoke).
Method: test-first (RED → GREEN) on the pure clamp/drag contract, then provider + UI wiring, full gate, then a real Chromium smoke at 1440×900. No service adapters, infrastructure, or secrets were touched.

## 1. What was delivered

1. **Draggable desktop icons.** The static CSS grid (`grid-flow-col grid-rows-6`) is replaced by absolutely-positioned icons with `pointer capture` on `pointerdown`. A drag moves the icon and persists the position; single-click selects (dashed outline) without opening; double-click still opens the app.
2. **Position clamping.** A pure `clampIconPosition` keeps each 80×136 icon slot fully inside the usable viewport (already excludes the 36px taskbar), so icons stay visible and never reach the taskbar band. Icons render at `z-10`, below windows (`z >= 11`), so they never cover windows.
3. **Persistence in the existing preference mechanism.** Icon positions are stored in `localStorage['breezeos.iconPrefs']` via the same debounced-save pattern as `breezeos.windowPrefs` (`WindowProvider.tsx`), and clamped on restore.
4. **Start-menu label fix.** The vertical "BREEZE '94" rail label now uses `writing-mode: vertical-rl` + `rotate(180)` centered in its 32px rail instead of `-rotate-90` bottom-anchored, which previously overflowed the rail bottom and overlapped the taskbar.

## 2. Test-first contract (RED → GREEN)

`tests/icon-drag.test.ts` — 7 tests, written first against exports that did not exist.

**RED:** `node --test tests/icon-drag.test.ts` failed on import — `SyntaxError: The requested module '.../windowState.ts' does not provide an export named 'DEFAULT_ICON_POSITIONS'`.

**GREEN (after implementing the model):** 7/7 PASS.

| Test | Assertion |
| --- | --- |
| clamp keeps icon fully inside usable viewport | x/y unchanged inside; max leaves full slot on-screen |
| clamp pushes negative and over-run back into bounds | -50→0; 99999→max; 1400→1360, 800→728 |
| clamp never lets an icon reach the taskbar band | `y + 136 <= 864` at 1440×900 |
| iconPosition fallback/prefs/clamp | default used when no prefs; saved prefs win; saved out-of-range values clamped on restore |
| drag contract | landing = `clamp(origin + delta)`; off-edge drags stop at the slot edge; inside drags keep exact offset |
| parseIconPrefs rejects malformed, accepts `{x,y}` | null / non-json / arrays / bad shapes rejected |
| serializeIconPrefs round-trips | drag position survives persist → parse |

## 3. Full gate

| Gate | Command | Result |
| --- | --- | --- |
| Full suite | `npm test` | **173/173 PASS** (166 baseline + 7 new) |
| Type-check + build | `npm run check` | PASS (tsc clean; Vite build OK; pre-existing chunk-size warning only) |

## 4. Real-browser smoke (1440×900, GREEN S1–S6)

Run: `node proofs/desktop-ux/icon-drag-prove.mjs` — boots a fresh vite server on `127.0.0.1:5241`, Chromium headless, viewport 1440×900. Evidence: `proofs/desktop-ux/artifacts/icon-drag-observed.json`, `proofs/desktop-ux/artifacts/icon-drag-1440x900.png`.

| ID | Check | Measured | Result |
| --- | --- | --- | --- |
| S1 | every icon fully inside usable viewport (above taskbar) | studio default clamped: `{x:16,y:728,bottom:860.75}` ≤ 864; all 8 icons `x≥0, y≥0, right≤1440, bottom≤864` | PASS |
| S2 | single-click selects; double-click opens | click → selected outline, window count 1→1 (no open); double-click → 1→2 (munder opened) | PASS |
| S3 | drag moves icon and clamps | studio dragged +5000/+5000 → clamped `{x:1360,y:728,right:1440,bottom:860.75}`; immich dragged +80/+60 → `{x:96,y:546}` exact, no drift | PASS |
| S4 | dragged position persists across reload | immich before `{96,546}` → after reload `{96,546}` (localStorage) | PASS |
| S5 | "BREEZE '94" label fully inside its 32px rail | rail `{x:8..40, y:452..856, w:32}`; label `{x:14..34, y:607..701, w:20, h:93.6}` — contained both axes (was `y:787..881` before, overflowing rail bottom and into the taskbar) | PASS |
| S6 | zero page errors | `[]` | PASS |

## 5. Honest record / notes

- **Windows can still cover icons.** Icons sit at `z-10` and windows at `z >= 11` (`WINDOW_Z_BASE`). Dragging an icon under an open window hides it behind that window — standard Win95 behavior; the guarantee delivered is that icons stay within the usable viewport and never reach the taskbar band, and never render above a window. The smoke used icons clear of the default open windows (munder/studio/immich).
- **Default `studio` icon moved on first load** from the legacy grid's y=800 (bottom 933, hidden behind the taskbar) to the clamped y=728 — an intentional visibility fix.
- **Label direction unchanged:** `writing-mode: vertical-rl` + `rotate(180)` keeps the original bottom-to-top reading of "BREEZE '94"; `aria-label="BREEZE 94"` added for readability.
- No services, credentials, manifest, or infrastructure code were modified. `.env*` was not read.

## 6. Diff size / rework

New: `tests/icon-drag.test.ts` (7 tests), `proofs/desktop-ux/icon-drag-prove.mjs`, 2 artifacts, this report. Modified: `src/runtime/windowState.ts` (+~90 lines), `src/runtime/WindowProvider.tsx` (+~45), `src/components/desktop/BreezeDesktop.tsx` (grid → drag UI + label). Rework count: **2** (test expectation corrected for clamp max after first GREEN run; smoke selectors scoped to `[role="button"]` and switched to icons clear of default windows). No behavioral rework.
