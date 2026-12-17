# Spotify companion decisions

| ID | Decision | Alternative | Rationale |
| --- | --- | --- | --- |
| D1 | Deliver Spotify playback before room reconstruction. | Improve every subsystem together. | The user identified music as the strongest nostalgic feature. |
| D2 | Keep the existing React and Three.js foundation. | Rewrite the application. | Existing interactions provide a usable base. |
| D3 | Use PKCE with a public Client ID. | Add a secret-bearing authentication backend. | This browser flow does not require a Client Secret or a new service. |
| D4 | Keep playback above the room/desktop switch. | Keep the desktop invisibly mounted. | A provider preserves music without running hidden desktop views. |
| D5 | Use sessionStorage for tab-scoped credentials. | Store refresh tokens permanently in localStorage. | Tab-scoped storage limits persistence while supporting OAuth redirects and reloads. |
| D6 | Use a custom Winamp-style interface with the official SDK. | Reskin the Spotify iframe or use a local-file player. | The iframe cannot provide the requested custom playback interface. |
| D7 | Show a neutral playback indicator. | Simulate an audio-reactive spectrum. | The official SDK does not expose raw audio. |
| D8 | Suppress synthesized sounds during the Spotify connection. | Mix application sounds with Spotify. | This avoids overlapping app-generated audio with Spotify content. |
| D9 | Use existing HTTPS service hostnames for browser links. | Use server-local addresses in clients. | Loopback addresses on remote browsers identify the wrong device. |
| D10 | Deliver a companion with supported API features. | Promise complete Spotify-client parity. | Public APIs and platform policy do not support that promise. |
| D11 | Keep a small track badge visible during background playback. | Hide all metadata with the player. | Artwork and metadata must remain available while Spotify plays. |
| D12 | Use Node 24's native TypeScript support for unit checks. | Add a test framework. | The installed runtime supports the required checks without a dependency. |

## D16 | Production Blender visual-bake pass and fixed-camera comparison

Execute the deferred production-bake lane with the real Blender 4.5.9 runtime: bake static daylight surfaces to real sRGB `COMBINED` atlases (Cycles CPU, `Standard` view transform, TEXCOORD_0 lightmap UVs), emit a production baked manifest with the R02 §11 unlit-baked metadata (unlit/sRGB/static-baked/atlasSize/textureSet/provenance), and produce a 1920x1080 fixed-camera lit reference plus baked-unlit frame with a machine-measured §13 comparison record.

- Alternative: continue treating the bake as pending and ship only the live CRT texture slot.
- Rationale: the runtime supports real baking, the production-bake artifacts are the recorded limit of F01A/F01O, and the fixed-camera comparison provides measurable evidence instead of a narrative.
- Honest outcome recorded: 5 real atlases + manifest + reference pair produced (F01A-B GREEN). Blender-internal lit-vs-baked deltas: interior PASS, edge PASS; shadow-contact, highlight, neutral-gray measured FAIL vs the binding thresholds — recorded as a limit, not passed. Browser `KHR_materials_unlit` consumption stays UNVERIFIED until O03; no artistic approval claimed (`artisticApproval: false`).
- Preserved lanes: accepted runtime manifest, browser loader, procedural fallback, F02O proof, Spotify, and service lanes are untouched.

2026-10-17: Work pack executed. 6 new RED→GREEN tests, 136/136 tests, build PASS, F01A/F01O + F01A-B/F01O-B proofs GREEN.

## D17 | Production-bake remediation: browser baked-atlas loader path + measured-gap close

Execute the deferred browser-consumption and measured-gap work on the D16 production bake: add the R02 §11.1/§11.2 browser loader path for the unlit-baked manifest/atlas entries (planBakedAtlasLoading + useBakedAtlasTexture, real-only-if-present), keep every comparison region explicitly measured with binding thresholds and per-region metrics (§13.3), and record the browser KHR_materials_unlit status as PASS only after a real served atlas is loaded and observed in a browser, otherwise UNVERIFIED.

- Alternative: leave the browser status UNVERIFIED and the three measured region gaps as recorded FAILs without further work.
- Rationale: the browser loader path is the missing F01O lane, and the bake re-run exposed a stale-object reference bug that corrupted the original baked frame (one re-run aborted with `ReferenceError: StructRNA of type Object has been removed`; the original baked frame sampled wrong atlas areas — flat 128 gray in highlight, dark 65 in shadow-contact). Re-acquiring the packed surfaces by name at step 5 fixed it.
- Honest outcome: real chromium loaded and observed all 5 served baked atlases through the loader path (comparison record browserLoaderComparison = PASS with evidence). Fixed-camera re-measurement: interior PASS, edge PASS, shadow-contact PASS (0.89), highlight PASS (0.61), neutral-gray measured FAIL (15.91 vs 12) — recorded, not relabeled. Thresholds untouched; `artisticApproval: false`; runtime manifest / CRT lit-live slot / F02O / Spotify / services untouched.
- 2026-10-17: Work pack executed. 8 new RED→GREEN remediation tests, 144/144 tests, build PASS, F01A / F01A-B / F01O / F01O-B / F01O-B2 / O03 proofs GREEN.

## D18 | Baked-room integration: real browser room surfaces + neutral-gray gap close

Wire the D17 verified baked-atlas path onto REAL browser room surfaces through an OPTIONAL baked-room material layer that activates ONLY when the real atlas is present AND the target surface has a compatible UV surface (a real TEXCOORD_0 UV attribute); otherwise the procedural fallback stays explicit. Close the remaining neutral-gray bake delta without weakening thresholds.

- Alternative: leave the loader path proven only against the served atlases (never on room geometry) and record neutral-gray as a permanent measured FAIL.
- Rationale: the D17 report explicitly recorded "the browser room has no baked UV surfaces" — this pack closes that by registering two real room surfaces (back wall `M_CreamStucco` → atlas_walls, floor `M_WoodFloor` → atlas_floor) and observing the real atlas rendered unlit on them in a real browser. The bake re-run exposed a second bake bug: the `BakedInPlace_*` leftovers were left render-visible with their bake-target materials removed, and a material-less leftover OCCLUDED every later material's bake — measured: the teak desk (which the neutral-gray region actually samples) baked 30/255 too dark when the leftovers were visible and returned to a correct value once hidden.
- Honest outcome: real chromium loaded and observed all 5 served baked atlases through the loader path (browserLoaderComparison = PASS with evidence); the real app rendered the real atlases unlit on the live back wall + floor (baked-room proof R1–R5 PASS); the CRT lit-live slot and F02O proofs remain GREEN. Fixed-camera re-measurement: ALL regions PASS — interior 1.82, edge 12.26, shadow-contact 0.45, highlight 0.27, neutral-gray **6.38 (was 15.91 FAIL, now ≤ 12)**. Thresholds untouched; `artisticApproval: false`; the UV-fidelity limit (surface's own UVs, not a Blender-lightmap reprojection; no fabricated glTF/UV mapping) recorded; no Spotify / services / credentials touched.
- 2026-10-17: Work pack executed. 10 new RED→GREEN layer tests, 153/153 tests, build PASS, F01A / F01A-B / F01O / F01O-B / F01O-B2 / F01O-B3 / F02O / O03 proofs GREEN; room smoke PASS.

## Approval record

2026-10-16: The user approved preparation of the Spotify-first design and implementation plan with “Go”.
2026-10-16: The user approved the written plan with “go”.
Real-account playback validation remains pending.


| D13 | Treat BreezeOS-94 as a simulated prototype until production integration. Defer R03 and protected-review isolation until that phase. | Complete enterprise-grade preflight before visual/runtime work. | The current goal is a working Caribbean home-office prototype; production service integrations and release controls are not prerequisites for the simulated experience. |

2026-10-17: The user explicitly approved D13 and authorized creative freedom to proceed with V01/V03 visual work and runtime materialization without enterprise-grade preflight.

## D14 | Restore visual credibility before broad service integration

The project will reduce global fixture-warning chrome, preserve localized honesty for synthetic data, and proceed with Phase 1 visual work: A05 camera/motion specification, F01/F02 disposable proofs, Blender-quality room/workstation assets, baked-material proof, browser asset loading, and a real camera-based CRT handoff. Service integrations remain sequenced after the visual foundation; Spotify remains the only verified live integration until each service ticket passes its own adapter and acceptance checks.

Alternative: continue adding fixture application shells or claim the CSS CRT overlay is the final spatial handoff.

Rationale: the current prototype is functionally coherent but visually under-realized, over-labels its fixture status, and has not yet satisfied the plan's Blender asset or spatial-alignment objectives.

2026-10-17: The user approved applying this recommendation and proceeding with Phase 1.

## D15 | Phase 1 Blender-to-browser pipeline (Blender-next work pack)

Run the approved scene headless with the real Blender 4.5.9 LTS, save real `.blend`/renders/manifests under `assets/blender/out/`, and add browser loading through a shared runtime manifest contract with an honest procedural fallback. Assets are `real` in the browser only when their file is confirmed present; a missing file is a labeled `fallback`, never fabricated. Proof auto-checks live in `proofs/f01a` and `proofs/f01o`; production unlit-baked atlases and fixed-camera visual review remain pending the production bake pass (recorded as a limit, not claimed).

- Chosen: real local Blender 4.5.9 headless run (available) instead of a BLOCKED/fallback-only loop.
- Chosen: Cycles CPU, 64 samples, 1280×720 as disposable-proof render scale vs full production quality; proof scale keeps the loop bounded.
- Chosen: runtime manifest lives next to the artifacts (`assets/blender/out/breezeos94-asset-manifest.json`) and is validated by the same module the browser uses.
- Chosen: CRT screen as the single live slot (R02 §11.3 live screen-material path); window backdrop remains procedural, matching the Blender source.

2026-10-17: Work pack executed. F01A GREEN (real artifacts), F01O GREEN over real HTTP (missing files never plan real), live room smoke PASS, 127/127 tests, build PASS.

## D18 | CRT focus surface is an authentic boot/desktop handoff, not a launcher

Product feedback rejected the focused CRT surface: it rendered a five-button app picker and a type-to-boot text prompt over the boot message. The focused CRT surface becomes an authentic boot/desktop handoff — the original boot message for the already-selected hotspot app (the pending commit target) is preserved, with no app picker and no type-to-boot prompt, and exactly one ENTER DESKTOP action plus RETURN TO ROOM.

- Chosen: preserve the boot message and commit the pending hotspot app (the app already selected by a floppy/hotspot), matching how the room already routes.
- Chosen: keyboard Enter commits the pending app, Escape returns to the room — unchanged handoff FSM.
- Chosen: keep the camera-registered planar surface, the F02O responsive/fallback behavior (narrow/reduced-motion -> direct desktop), and no DOM-to-texture/CSS3D/pointer warping.
- Rejected: keep the five-target launcher menu; add text-entry targeting; overlay the boot message with more chrome.

2026-10-17: Work pack executed under strict RED-GREEN-REFACTOR. New `crtBootMessage` unit check + updated browser assertion failed first (RED), then the surface change went GREEN: 153 unit checks + build, camera-browser.cjs PASS, F02O planar-proof GREEN (C1–C10), F02O harness all viewports/categories PASS.
