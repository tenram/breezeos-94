# Patch Diagnosis — neutral-gray 48x48 max-vs-center delta (11.69 vs 15.91)

**Date:** 2026-10-17
**Bounds:** [628, 17, 676, 65] (48x48, center 652,41)
**Contract:** `Contract-Specification.md` R02 §13, neutralGray threshold 12.
**Scope:** final bounded diagnostic — per-pixel ref/baked comparison only. No source,
threshold, bake-artifact, or approval changes.

## Question

The recorded exact-center ref→baked delta is 11.69 while the recorded 48x48 patch
max delta is 15.91. Is the patch crossing an occlusion/material boundary, or is
this a color-management issue?

## Measured facts

### 1. Intended region (file bytes — what a browser/user sees)

Per-pixel max-channel |ref−baked| over the intended region `[628,17,676,65]`,
measured on the actual PNG 8-bit bytes (PIL):

| stat | value |
|---|---|
| mean | 1.75 |
| p95 | 4.0 |
| max | 7.0 |
| pixels > 12 | **0** |

```
 1  1  1  0  1  2  2  1  1  1  2  1
 1  0  1  0  0  1  3  1  1  1  2  1
 2  1  0  0  1  1  2  1  2  1  2  1
 2  1  1  1  3  1  2  2  1  1  2  1
 2  1  1  1  1  1  2  1  2  1  2  2
 1  1  0  0  0  1  1  2  2  3  1  1
 0  0  1  1  1  1  1  1  2  1  0  1
 1  2  1  1  1  1  1  1  2  1  2  1
 1  2  2  1  1  1  2  1  1  2  3  2
 1  1  1  1  1  1  1  1  1  2  2  1
 4  2  2  1  1  1  0  0  1  2  2  1
 3  4  3  1  1  1  1  1  2  2  2  1   (12x12 cell mean deltas)
```

The reference render at the center (652,41) is `(243,234,217)`, the baked frame
`(243,235,218)` — **file-byte delta 1**. The region is a bright cream wall-top
patch with essentially no lit-vs-baked difference.

### 2. The recorded 11.69 / 15.91 are artifacts of the Blender `img.pixels` path

Two independent defects in the measurement path used to produce the recorded
numbers, reproduced and isolated here:

**A. Vertical row flip.** `bpy.data.images.load(...)` populates `img.pixels`
bottom-up: row 0 = image bottom (file row 1079). Verified exactly:
`img.pixels[41,652] = (0.3608,0.2549,0.149)` → *255 = (92,65,38) = file row
~1038 at x=652 (a **desk drawer, M_TeakWood** — the recorded "neutral-center"
ref byte is 92, not 243). Probes indexed `img.pixels[py,px]` with py counted
from the top, so they sampled file rows ≈1015–1063 instead of 17–65. The
ray-cast in the same probes hit the wall-top (face 3, z=1.60) while the pixel
read was the desk — the two halves of the probe disagree.

**B. Double sRGB encode.** `img.pixels` already holds the PNG's sRGB-encoded
8-bit value as a 0..1 float (file byte 92 → 0.3608, verified for many pixels).
The probes then ran `srgb8()` (a linear→sRGB encoder) on those floats, i.e.
encoding an already-encoded value: file byte 92 → reported **161.9**, byte 78 →
150.2. Every reported "8-bit" value and delta with a `srgb8()` in front of it
is inflated (e.g. 63→161, 14→68). This is a color-management defect in the
*measurement*, not in the render.

### 3. What the probes actually sampled (the "15.91" region)

The flipped rows 1015–1063 at x 628–676 cross the **desk drawer / baked-teak /
floor shadow-contact** band:

| stat (file bytes, flipped rows) | value |
|---|---|
| mean | 14.12 |
| max | 68 |
| pixels > 12 | 1142 |

`BakedInPlace_teak` (M_TeakWood_UnlitBaked) replaces the original lit
`Desk_Drawer_1` (M_TeakWood) there, and the diagonal column of the 12x12 grid
(e.g. rows 4–11, cols 1–3; rows 10–11, cols 7–10) is the wall/desk/floor contact
boundary. So the elevated deltas the recorded figures describe are real **in that
flipped region** — but that region is the desk/floor material boundary, **not the
neutral-gray wall**. It is an occlusion/material boundary *there*; it is not a
uniform color-management shift (the delta field is strongly non-uniform:
1–7 inside the wall patch, up to 68 at the contact band).

### 4. Reconciliation of the two recorded numbers

- Center `ref_bak_delta 11.69` = srgb8(92/255) − srgb8(78/255) = 161.9 − 150.2
  = 11.7 — computed on the **flipped** center pixel (desk drawer), inflated by
  double-encode.
- Patch max `15.91` = the same path's max over the 48x48 flipped region, which
  straddles the desk/floor boundary; the recorded figures reflect the bake state
  at record time (on the current regenerated frame the same path's flipped-region
  max is up to 63.92 with the same two defects applied).

## Answer

**Neither**: the 48x48 neutral-gray patch does not cross an occlusion/material
boundary, and the render itself has no color-management problem. On the true,
browser-visible pixels the neutral-gray patch is a **PASS**: max file-byte delta
**7.0** vs the binding threshold 12, zero pixels above 12.

The recorded 15.91/11.69 are the product of two measurement-path bugs operating
together:

1. **Flip**: `img.pixels` is bottom-up, so the probe read the desk/floor contact
   band (a real material boundary, hence deltas 47–68 there) instead of the
   wall-top it intended to measure. That explains why the patch max (15.91)
   exceeds the center (11.69): the flipped patch spans the boundary, the center
   pixel lands mid-desk.
2. **Double sRGB**: re-encoding already-sRGB floats via `srgb8()` inflated every
   value and delta (63 → 161.9; 14 → 68).

## Recommended fix

Fix the measurement path, not the bake:

1. Sample comparison pixels with the rows corrected for the flip — either index
   `img.pixels` as `py_file = H-1-py_top`, or read the PNGs directly (PIL /
   numpy / file bytes) as sRGB 8-bit.
2. Compare raw file bytes (or sRGB-domain floats) — **remove the `srgb8()`
   re-encode** from every probe reading `img.pixels`. `img.pixels` is already in
   sRGB 0..1.
3. Re-run the fixed-camera comparison for neutral-gray with the corrected path;
   the expected measured max is ≈ 7 (< 12), i.e. a data-recorded PASS with the
   binding threshold unchanged.
4. Leave threshold 12, bake assets, and `artisticApproval` unchanged — none of
   them are the cause.

Optionally: apply the same flip/sRGB corrections to the interior/edge controls so
their recorded numbers are recomputed on correct pixels too.

## Artifacts

- `patch_perpixel_probe.py`, `patch_reconcile_probe.py` — bounded probes behind
  this diagnosis (per-pixel delta map, region-mean reconcile, center-column
  sweep, hit-object at elevated pixels). No renders, no scene mutation, no writes
  to production files.
- Raw-byte ground truth verified independently with PIL (file bytes) and Blender
  (`img.pixels` float ↔ byte identity for 8+ pixels, row-flip confirmed).