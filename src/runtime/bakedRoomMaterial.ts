// BreezeOS-94: optional baked-room material layer (pure planning core).
//
// Wires the D17 verified baked-atlas path (planBakedAtlasLoading +
// useBakedAtlasTexture) onto REAL browser room surfaces through an OPTIONAL
// layer. A surface activates ONLY when BOTH hold:
//
//   (1) its registered baked material's atlas plans `real`, AND
//   (2) the surface geometry carries a compatible UV surface — a real UV
//       attribute in the recorded texture set (TEXCOORD_0).
//
// Otherwise the procedural fallback stays explicit with a recorded reason.
// This module is pure data + geometry-structure checks (no THREE, no DOM,
// no fetch) so it runs under node --test, consistent with assetManifest.ts.
//
// Honesty boundaries:
//   - The layer only touches DECLARED surfaces (a registry mapping a room
//     mesh to a baked material). It never auto-applies an atlas to arbitrary
//     geometry and never plans a lit-live material (CRT screen slot).
//   - A `real` plan records the UV-fidelity note: the atlas maps through the
//     surface's own TEXCOORD_0 UV attribute and is NOT a Blender-lightmap
//     pixel reprojection. No glTF/UV mapping is fabricated here.
import { planBakedAtlasLoading, type AssetManifest } from './assetManifest.ts';

// A browser room surface explicitly registered to a baked material's atlas.
// Registration is the honest declaration of which room surfaces may display a
// baked atlas; unregistered geometry is never a target.
export type BakedRoomSurfaceSpec = {
  surfaceId: string; // unique room mesh id
  materialName: string; // baked material name (e.g. 'M_CreamStucco')
};

// Structural UV-surface check: the geometry's uv attribute (TEXCOORD_0) with
// its element count. Only a real, non-empty attribute qualifies.
export type UvSurface = { count: number };

export type BakedRoomMaterialPlan = {
  surfaceId: string;
  materialName: string;
  atlas: string | null; // the atlas the loader must fetch, when resolved
  state: 'real' | 'fallback';
  reason?: 'missing-atlas' | 'unmatched-material' | 'no-uv-surface';
  note?: string; // honesty note recorded on a real activation
};

// Recorded on every real activation so the layer never over-claims fidelity:
// the atlas is displayed through the surface's own UVs; this is not a pixel
// reprojection of the Blender lightmap layout and no glTF/UV mapping exists.
export const BAKED_ROOM_UV_FIDELITY_NOTE =
  'atlas maps through the surface TEXCOORD_0 UV attribute; not a Blender lightmap pixel reprojection (no glTF/UV fabrication)';

export function hasUvSurface(uv: UvSurface | null | undefined): boolean {
  return Boolean(uv) && typeof uv?.count === 'number' && uv.count > 0;
}

// Per-registered-surface baked-room plan. `real` requires the surface to be
// declared, to have a UV surface, to bind an unlit-baked material in the
// manifest, AND for that material's atlas to plan `real` through the same
// loader-path contract the browser uses. Everything else is an explicit
// fallback with a recorded reason — absence is never promoted to real.
export function planBakedRoomMaterials(
  manifest: AssetManifest | null,
  presentFiles: ReadonlySet<string>,
  registeredSurfaces: BakedRoomSurfaceSpec[],
  uvBySurface: Record<string, UvSurface | null | undefined>
): BakedRoomMaterialPlan[] {
  if (!manifest) {
    return registeredSurfaces.map((surface) => ({
      surfaceId: surface.surfaceId,
      materialName: surface.materialName,
      atlas: null,
      state: 'fallback',
      reason: 'unmatched-material',
    }));
  }
  const atlasByName = new Map(
    planBakedAtlasLoading(manifest, presentFiles).map((p) => [p.materialName, p])
  );
  return registeredSurfaces.map((surface) => {
    if (!hasUvSurface(uvBySurface[surface.surfaceId])) {
      return {
        surfaceId: surface.surfaceId,
        materialName: surface.materialName,
        atlas: null,
        state: 'fallback',
        reason: 'no-uv-surface',
      };
    }
    const atlasPlan = atlasByName.get(surface.materialName);
    if (!atlasPlan) {
      return {
        surfaceId: surface.surfaceId,
        materialName: surface.materialName,
        atlas: null,
        state: 'fallback',
        reason: 'unmatched-material',
      };
    }
    if (atlasPlan.state !== 'real') {
      return {
        surfaceId: surface.surfaceId,
        materialName: surface.materialName,
        atlas: atlasPlan.atlas,
        state: 'fallback',
        reason: 'missing-atlas',
      };
    }
    return {
      surfaceId: surface.surfaceId,
      materialName: surface.materialName,
      atlas: atlasPlan.atlas,
      state: 'real',
      note: BAKED_ROOM_UV_FIDELITY_NOTE,
    };
  });
}
