# BreezeOS-94 UAT Report

Date: 2026-10-17

## Overall status

**READY FOR VISUAL UAT — automated acceptance gates pass.**

Human artistic approval remains separate and is still false.

## PASS

- `npm run check`: PASS — TypeScript, 153 tests, and Vite production build.
- F02O camera/CRT interaction: PASS at desktop, tablet, and narrow fallback viewports.
- F01A/F01O Blender asset pipeline: PASS for real Phase-1 `.blend`, renders, manifests, and served assets.
- F01A-B production bake proof: PB1–PB5 PASS.
- Fixed-camera bake comparison: all five regions PASS:
  - interior: 1.82 / 12
  - edge: 12.26 / 40
  - shadow-contact: 0.45 / 25
  - highlight: 0.27 / 12
  - neutral-gray: 6.38 / 12
- F01O baked-room browser proof: R1–R5 PASS; real floor/wall atlases observed; CRT remains lit-live; zero page errors.
- Spotify remains the only verified live service integration.

## UNRESOLVED / NOT CLAIMED

- `artisticApproval: false`: human visual sign-off remains required.
- Full Blender lightmap reprojection fidelity is not claimed for the declared procedural browser surfaces.
- Pinterest animated exterior asset remains unresolved pending rights, optimization, and reduced-motion verification.
- Other service integrations remain honest/unverified where authorization or capability evidence is absent.

## Evidence

- `assets/blender/out/fixed-camera-comparison.json`
- `proofs/f01a/f01a-bake-prove.mjs`
- `proofs/f01o/artifacts/baked-room-observed.json`
- `loop-runs/baked-room-integration/loop-report.md`
- `loop-runs/uat-final/uat-report.md`
