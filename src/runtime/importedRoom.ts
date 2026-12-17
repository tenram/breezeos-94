// BreezeOS-94 visual-reset slice: imported room layer contract.
//
// Pure data + math only (no THREE, no DOM, no fetch) — runnable under
// node --test, same boundary discipline as `assetManifest.ts`.
//
// Contract: the real Blender GLB (`breezeos94_phase1.glb`, the `phase1-room`
// model entry in the baked manifest) is the PRIMARY RoomScene layer when the
// loader has actually finished and produced a scene. On any other loader state
// (still loading, or a loader failure) the procedural room is the explicit
// fallback. `resolveRoomLayer` is that fallback contract: 'imported' only on
// 'ready', never fabricated.
import { resolveAssetUrl, type AssetManifest } from './assetManifest.ts';

export const IMPORTED_ROOM_URL = '/assets/blender/out/breezeos94_phase1.glb';
export const PHASE1_ROOM_MODEL_ID = 'phase1-room';

export type ImportedRoomStatus =
  | { state: 'loading'; url: string }
  | { state: 'ready'; url: string; meshCount: number }
  | { state: 'error'; url: string; message: string };

export type RoomLayer = 'imported' | 'procedural';

// The serving URL of the real phase-1 room model. Prefers the manifest model
// entry (authoritative locator) and falls back to the fixed default only when
// the manifest does not declare the model. Pure — no fetch, no probing.
export function resolveImportedRoomUrl(manifest: AssetManifest | null, baseUrl: string): string {
  const entry = manifest?.assets.find((a) => a.id === PHASE1_ROOM_MODEL_ID && a.kind === 'model');
  return entry ? resolveAssetUrl(baseUrl, entry.locator) : IMPORTED_ROOM_URL;
}

// Primary-layer / fallback contract. The imported GLB scene is the primary
// room layer only when the loader is 'ready'; otherwise the procedural room
// stays, exactly "fallback only when the loader fails".
export function resolveRoomLayer(status: ImportedRoomStatus): RoomLayer {
  return status.state === 'ready' ? 'imported' : 'procedural';
}