// BreezeOS-94 Phase 1: room asset-loading boundary (DOM/THREE/FETCH).
//
// Consumes the runtime AssetManifest contract (src/runtime/assetManifest.ts)
// and loads REAL Blender-produced files when they are actually servable. A
// slot whose file cannot be confirmed keeps its procedural texture and reports
// an honest fallback status. Nothing here fabricates a file: presence is
// confirmed over the network by the injected probe, and an asset becomes
// 'real' only when planAssetLoading says its locator (and any baked atlas)
// exists.
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import {
  parseAssetManifest,
  planAssetLoading,
  planBakedAtlasLoading,
  probePresentFiles,
  resolveAssetUrl,
  type AssetManifest,
} from '../../runtime/assetManifest.ts';

declare global {
  interface Window {
    __BREEZOS_ASSET_STATUS__?: Record<string, ReferenceSlotStatus & { slotId: string }>;
  }
}

// Serving prefix under which the Blender proof artifacts live. In the dev
// server (and any static server exposing the project root) this serves the
// real files; when the prefix returns nothing, slots fall back honestly.
export const ASSET_BASE = '/assets/blender/out';

export type ReferenceSlotStatus =
  | { state: 'loading' }
  | { state: 'manifest-unavailable' }
  | { state: 'unmatched-slot' }
  | { state: 'missing-file' }
  | { state: 'real'; locator: string };

export async function fetchAssetManifest(baseUrl: string, manifestFile = 'breezeos94-asset-manifest.json'): Promise<AssetManifest | null> {
  let response: Response;
  try {
    response = await fetch(resolveAssetUrl(baseUrl, manifestFile));
  } catch {
    return null;
  }
  if (!response.ok) return null;
  const parsed = parseAssetManifest(await response.text());
  return parsed.ok ? parsed.manifest : null;
}

// Browser-side presence probe for the loader contract. Only files that answer
// OK are treated as present; a failed or missing file is not.
export function browserProbe(baseUrl: string): (locator: string) => Promise<boolean> {
  return async (locator) => {
    try {
      const res = await fetch(resolveAssetUrl(baseUrl, locator), { method: 'HEAD' });
      return res.ok;
    } catch {
      return false;
    }
  };
}

// Hook a room slot to a real Blender reference texture. Starts and stays on
// the procedural texture unless the manifest entry's file is confirmed present
// over the network; only then does the real texture replace it. The status is
// returned so consumers can label the source honestly.
export function useBlenderReferenceTexture(
  manifest: AssetManifest | null,
  slotId: string,
  baseUrl: string,
  fallbackTexture: THREE.Texture
): { texture: THREE.Texture; status: ReferenceSlotStatus } {
  const [realTexture, setRealTexture] = useState<THREE.Texture | null>(null);
  const [status, setStatus] = useState<ReferenceSlotStatus>({ state: 'loading' });

  useEffect(() => {
    let cancelled = false;
    setRealTexture(null);
    setStatus({ state: 'loading' });
    if (!manifest) {
      setStatus({ state: 'manifest-unavailable' });
      return;
    }
    const entry = manifest.assets.find((a) => a.id === slotId);
    if (!entry) {
      setStatus({ state: 'unmatched-slot' });
      return;
    }
    void (async () => {
      const present = await probePresentFiles(manifest, browserProbe(baseUrl));
      if (cancelled) return;
      const plan = planAssetLoading(manifest, present);
      const mine = plan.find((p) => p.id === slotId);
      if (!mine || mine.state !== 'real') {
        setStatus({ state: 'missing-file' });
        return;
      }
      new THREE.TextureLoader().load(
        resolveAssetUrl(baseUrl, entry.locator),
        (tex) => {
          if (cancelled) return;
          tex.colorSpace = THREE.SRGBColorSpace;
          setRealTexture(tex);
          setStatus({ state: 'real', locator: entry.locator });
        },
        undefined,
        () => {
          if (cancelled) return;
          setStatus({ state: 'missing-file' });
        }
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [manifest, slotId, baseUrl]);

  return { texture: realTexture ?? fallbackTexture, status };
}

// Hook the unlit-baked atlas path (R02 §11.1/§11.2): for an asset that binds an
// unlit-baked material, the browser consumes the ATLAS the material references
// (not the entry's own locator), interpreted as sRGB in the recorded texture
// set. 'real' only after the served atlas actually loads and is observed; an
// absent atlas keeps the procedural fallback and reports an honest status.
export function useBakedAtlasTexture(
  manifest: AssetManifest | null,
  slotId: string,
  baseUrl: string,
  fallbackTexture: THREE.Texture
): { texture: THREE.Texture; status: ReferenceSlotStatus } {
  const [realTexture, setRealTexture] = useState<THREE.Texture | null>(null);
  const [status, setStatus] = useState<ReferenceSlotStatus>({ state: 'loading' });

  useEffect(() => {
    let cancelled = false;
    setRealTexture(null);
    setStatus({ state: 'loading' });
    if (!manifest) {
      setStatus({ state: 'manifest-unavailable' });
      return;
    }
    const entry = manifest.assets.find((a) => a.id === slotId);
    if (!entry || !entry.materials.some((m) => m.binding === 'unlit-baked')) {
      setStatus({ state: 'unmatched-slot' });
      return;
    }
    void (async () => {
      const present = await probePresentFiles(manifest, browserProbe(baseUrl));
      if (cancelled) return;
      const plan = planBakedAtlasLoading(manifest, present);
      const mine = plan.find((p) => p.id === slotId);
      if (!mine || mine.state !== 'real') {
        setStatus({ state: 'missing-file' });
        return;
      }
      new THREE.TextureLoader().load(
        resolveAssetUrl(baseUrl, mine.atlas),
        (tex) => {
          if (cancelled) return;
          tex.colorSpace = THREE.SRGBColorSpace;
          setRealTexture(tex);
          setStatus({ state: 'real', locator: mine.atlas });
        },
        undefined,
        () => {
          if (cancelled) return;
          setStatus({ state: 'missing-file' });
        }
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [manifest, slotId, baseUrl]);

  return { texture: realTexture ?? fallbackTexture, status };
}

// Unlit baked material factory for the baked-room layer (R02 s11.1.4 /
// s11.2.5): a static baked surface must not be re-illuminated by browser
// lights. `MeshBasicMaterial` with `toneMapped: false` is the KHR_materials_unlit
// runtime equivalent: the atlas is displayed as baked, unaffected by lights.
export function bakedUnlitMaterial(tex: THREE.Texture): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
}

// Publish the loader decision to the room's existing debug handle (same
// convention as window.__THREE_DEBUG) so browser proofs can observe the slot
// source honestly: 'real' only when an actual file was confirmed servable.
// This is a read-only diagnostic channel, not a user-facing claim.
export function publishBlenderAssetStatus(slotId: string, status: ReferenceSlotStatus): void {
  if (typeof window === 'undefined') return;
  window.__BREEZOS_ASSET_STATUS__ = {
    ...window.__BREEZOS_ASSET_STATUS__,
    [slotId]: { slotId, ...status },
  };
}