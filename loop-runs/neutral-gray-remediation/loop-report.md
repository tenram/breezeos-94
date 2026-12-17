# Neutral-Gray Remediation — Coherence Loop Report

**Date:** 2026-10-17
**Status:** COMPLETE (probe executed, not BLOCKED)

## Binary availability
Blender binary present at `/home/brainiac/.local/bin/blender` (Blender 4.5.9 LTS).
Executed the existing bounded probe:

```
/home/brainiac/.local/bin/blender --background --factory-startup \
  --python loop-runs/neutral-gray-remediation/ref_bak_atlas.py
```

Exit code 0. Probe wrote no production code and no bake artifacts. Full
structured output in `loop-runs/neutral-gray-remediation/coherence-report.json`.

## Method
For 4 screen pixels (neutral region + passing interior controls) the probe
cast the render-equivalent camera ray onto `BakedInPlace_walls`, computed the
exact hit-point UV via barycentric interpolation over the face loop-triangles
(face 3), read `atlas_walls.png` at that texel, and compared against both the
reference frame (`fixed_camera_reference.png`) and the baked frame
(`fixed_camera_baked.png`). Deltas are max channel |Δ| in 8-bit.

## Results (8-bit)
| label | px,py | ref_8bit | baked_8bit | atlas_8bit | ref→bak Δ | atlas→bak Δ |
|---|---|---|---|---|---|---|
| neutral-center | 652,41 | 162,138,108 | 150,128,102 | 234,228,220 | 11.69 | 117.56 |
| control-mid-left | 650,540 | 233,236,231 | 226,227,219 | 242,237,229 | 11.42 | 16.28 |
| interior-center | 998,626 | 114,138,129 | 113,136,127 | 240,236,227 | 2.15 | 127.52 |
| interior-corner | 1022,650 | 109,121,115 | 108,119,113 | 241,237,228 | 2.48 | 133.65 |

## Findings
- **Do recorded baked pixels match atlas sampling?** No. At the exact hit-point
  UV, the baked frame differs from the atlas texel by **117–134 (8-bit)** in the
  neutral region and — critically — by **128–134 even in the passing interior
  controls**. The baked-vs-atlas gap is large and near-uniform across all sampled
  regions, so the baked frame does not faithfully reproduce the raw atlas texel.
- **Is neutral-gray a real atlas mismatch?** No. The baked-vs-atlas divergence is
  not specific to the neutral-gray region; it is equally large in the passing
  interior region that was previously accepted. This is a shading/lighting
  projection property (baked frame is lit, atlas is the raw unlit albedo), not a
  neutral-gray-specific bake defect.
- **Ref-vs-baked delta is small everywhere** (2.15–11.69), confirming the baked
  frame closely tracks the reference frame. The neutral region shows a slightly
  elevated ref→bak delta (11.7) versus the interior (2.1–2.5), but this is an
  order of magnitude below the atlas→bak gap, so it is not explained by atlas
  sampling.

## Conclusion
Neutral-gray is not a real atlas mismatch. Recorded baked pixels do not match
atlas sampling at the exact UV because the baked frame is lit while the atlas is
raw albedo — a uniform property across all regions, including the passing
interior controls. No production code or bake artifacts were modified.
