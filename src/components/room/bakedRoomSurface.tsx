// BreezeOS-94: optional baked-room material layer — room wiring component.
//
// Renders a room surface that consumes the D17 verified baked-atlas path when
// it honestly can, and otherwise keeps the explicit procedural fallback:
//
//   active  <=>  the surface is registered (spec), the geometry carries a real
//                TEXCOORD_0 UV attribute, the registered material binds an
//                unlit-baked atlas, AND the real atlas actually loaded.
//
// The procedural fallback material is used until every precondition is met.
// The loader decision is published on the room's debug channel so browser
// proofs can observe the source honestly ('real' only with a loaded atlas).
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { AssetManifest } from '../../runtime/assetManifest.ts';
import { probePresentFiles } from '../../runtime/assetManifest.ts';
import {
  planBakedRoomMaterials,
  type BakedRoomSurfaceSpec,
} from '../../runtime/bakedRoomMaterial.ts';
import {
  ASSET_BASE,
  bakedUnlitMaterial,
  browserProbe,
  publishBlenderAssetStatus,
  useBakedAtlasTexture,
  type ReferenceSlotStatus,
} from './roomAssetLoader.ts';

interface BakedRoomSurfaceProps {
  surface: BakedRoomSurfaceSpec;
  atlasAssetId: string; // baked-manifest asset id (e.g. 'atlas-walls')
  manifest: AssetManifest | null;
  baseUrl?: string;
  fallbackMaterial: THREE.Material;
  geometry: React.ReactNode;
  position?: [number, number, number];
  rotation?: [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
}

export const BakedRoomSurface: React.FC<BakedRoomSurfaceProps> = ({
  surface,
  atlasAssetId,
  manifest,
  baseUrl = ASSET_BASE,
  fallbackMaterial,
  geometry,
  position,
  rotation,
  castShadow,
  receiveShadow,
}) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const fallbackTex =
    (fallbackMaterial as THREE.MeshStandardMaterial | null)?.map ?? new THREE.Texture();
  // Real atlas through the verified loader path; procedural texture until real.
  const { texture: bakedTex, status } = useBakedAtlasTexture(manifest, atlasAssetId, baseUrl, fallbackTex);

  // Measure the real UV surface once the geometry is mounted.
  const [uvCount, setUvCount] = useState<number | null>(null);
  useEffect(() => {
    const g = meshRef.current?.geometry;
    const uv = g?.getAttribute('uv');
    setUvCount(uv ? uv.count : 0);
  });

  // Present-set probe for the activation contract (same HTTP HEAD probe the
  // loader uses; cheap on the small manifest).
  const [present, setPresent] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!manifest) {
      setPresent(new Set());
      return;
    }
    let cancelled = false;
    void probePresentFiles(manifest, browserProbe(baseUrl)).then((p) => {
      if (!cancelled) setPresent(p);
    });
    return () => {
      cancelled = true;
    };
  }, [manifest, baseUrl]);

  const plan = useMemo(
    () =>
      planBakedRoomMaterials(manifest, present, [surface], {
        [surface.surfaceId]: uvCount === null ? null : { count: uvCount },
      })[0],
    [manifest, present, surface, uvCount]
  );

  const active = plan.state === 'real' && status.state === 'real' && bakedTex !== fallbackTex;

  useEffect(() => {
    const slotStatus: ReferenceSlotStatus = active
      ? { state: 'real', locator: plan.atlas ?? '' }
      : { state: 'missing-file' };
    publishBlenderAssetStatus(surface.surfaceId, slotStatus);
  }, [surface.surfaceId, active, plan.atlas]);

  const material = active && bakedTex ? bakedUnlitMaterial(bakedTex) : fallbackMaterial;

  return (
    <mesh
      name={surface.surfaceId}
      ref={meshRef}
      material={material}
      position={position}
      rotation={rotation}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    >
      {geometry}
    </mesh>
  );
};
