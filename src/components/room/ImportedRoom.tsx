// BreezeOS-94 visual-reset slice: ImportedRoom — the primary room layer.
//
// Loads the real Blender `breezeos94_phase1.glb` through three-stdlib's
// GLTFLoader (the existing R3F/three-stdlib asset stack) and mounts the
// imported scene as the primary RoomScene layer. The procedural room is passed
// in as children and renders as the fallback ONLY while the loader is not
// ready (still loading, or a loader failure) — exactly the
// `resolveRoomLayer` contract: 'imported' only on 'ready'.
//
// Material pass (see src/runtime/importedRoomMaterials.ts): the exported GLB
// carries flat base colors and no UVs, so the served baked atlases are not
// UV-compatible. Equivalent authored maps (floor, stucco, teak, Caribbean
// beach, CRT boot screen) are applied by material name with load-time
// box-projection UVs; bake fidelity is NOT claimed.
//
// Interaction: the imported CRT gets a camera-registered `CRT_Planar_Surface`
// (sibling of the room group so the room's 242-mesh census is untouched) and a
// pointer handler so activating the CRT works exactly like the procedural
// fallback. The loader verdict is published to `window.__BREEZOS_IMPORTED_ROOM__`
// (the same read-only debug convention as `window.__THREE_DEBUG` and
// `window.__BREEZOS_ASSET_STATUS__`) so browser proofs can observe 'ready'
// only when a real scene actually mounted.
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three-stdlib';
import type { ThreeEvent } from '@react-three/fiber';
import { useThree } from '@react-three/fiber';
import type { AssetManifest } from '../../runtime/assetManifest.ts';
import {
  IMPORTED_ROOM_URL,
  resolveImportedRoomUrl,
  type ImportedRoomStatus,
} from '../../runtime/importedRoom.ts';
import {
  importedLayerForMaterial,
  projectWorldUvs,
} from '../../runtime/importedRoomMaterials.ts';
import { roomTextures } from './roomTextures';
import { createCrtScreenTexture } from './crtScreenTexture';

declare global {
  interface Window {
    __BREEZOS_IMPORTED_ROOM__?: ImportedRoomStatus;
  }
}

function countMeshes(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) count += 1;
  });
  return count;
}

// Publish the loader verdict for browser proofs (read-only diagnostic channel).
export function publishImportedRoomStatus(status: ImportedRoomStatus): void {
  if (typeof window === 'undefined') return;
  window.__BREEZOS_IMPORTED_ROOM__ = status;
}

// Load the room GLB with three-stdlib's GLTFLoader. Explicit status so the
// fallback contract is observable and testable: 'ready' only when the real
// scene mounted; any failure is an honest 'error'.
export function useImportedRoom(url: string): ImportedRoomStatus & { scene: THREE.Group | null } {
  const [scene, setScene] = useState<THREE.Group | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setScene(null);
    setError(null);

    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        if (cancelled) return;
        setScene(gltf.scene);
      },
      undefined,
      (loadError) => {
        if (cancelled) return;
        setError(loadError instanceof Error ? loadError.message : String(loadError));
      }
    );
    return () => {
      cancelled = true;
    };
  }, [url]);

  const status: ImportedRoomStatus = error
    ? { state: 'error', url, message: error }
    : scene
      ? { state: 'ready', url, meshCount: countMeshes(scene) }
      : { state: 'loading', url };

  useEffect(() => {
    publishImportedRoomStatus(status);
  }, [status]);

  return { ...status, scene };
}

// One authored material per layer (created once per mounted scene). The
// texture singletons come from the same roomTextures manager the procedural
// fallback uses, so both layers show the same authored maps.
function buildLayerMaterials(): Record<string, THREE.Material> {
  const floorTex = roomTextures.getFloorTexture();
  const stuccoTex = roomTextures.getStuccoTexture();
  const teakTex = roomTextures.getWoodDeskTexture();
  const beachTex = roomTextures.getBeachTexture();
  const bootTex = createCrtScreenTexture();
  return {
    floor: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7, metalness: 0.02 }),
    stucco: new THREE.MeshStandardMaterial({ map: stuccoTex, roughness: 0.95 }),
    teak: new THREE.MeshStandardMaterial({ map: teakTex, roughness: 0.45, metalness: 0.05 }),
    backdrop: new THREE.MeshBasicMaterial({ map: beachTex, toneMapped: false }),
    'crt-screen': new THREE.MeshStandardMaterial({
      color: '#0b100d',
      emissive: '#ffffff',
      emissiveMap: bootTex,
      emissiveIntensity: 1.3,
      roughness: 0.35,
      metalness: 0.05,
    }),
  };
}

// Apply authored maps + projection UVs to the imported scene by material name.
function applyImportedMaterials(root: THREE.Object3D): { touched: number } {
  const materials = buildLayerMaterials();
  let touched = 0;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if (mesh.name.startsWith('Chair_')) {
      mesh.visible = false;
      return;
    }
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    const materialName = Array.isArray(mat) ? mat[0]?.name ?? '' : mat?.name ?? '';
    const layer = importedLayerForMaterial(materialName) ?? importedLayerForMaterial(mesh.name);
    if (!layer) return;
    projectWorldUvs(mesh.geometry, mesh.matrixWorld);
    mesh.material = materials[layer];
    touched += 1;
  });
  return { touched };
}

// The imported CRT screen's world frame (drives the registered focus plane).
function crtScreenWorldFrame(scene: THREE.Object3D): {
  position: THREE.Vector3;
  scaleY: number;
} {
  const glass = scene.getObjectByName('CRT_Screen_ConvexGlass') as THREE.Mesh | null;
  if (glass) {
    glass.updateWorldMatrix(true, false);
    const position = glass.getWorldPosition(new THREE.Vector3());
    const scale = new THREE.Vector3();
    glass.getWorldScale(scale);
    const params = (glass.geometry as { parameters?: { height?: number } }).parameters;
    return { position, scaleY: (params?.height ?? 0.27) * scale.y };
  }
  return { position: new THREE.Vector3(-0.07, 1.01, -0.06), scaleY: 0.27 };
}

interface ImportedRoomProps {
  url?: string;
  manifest?: AssetManifest | null;
  children?: React.ReactNode; // procedural room fallback
  onCrtInteract?: () => void; // CRT activation (same handoff as the procedural room)
}

// The primary room layer. Mounts the imported GLB scene when the loader is
// ready; renders the passed-in procedural room (children) as the fallback
// only when the loader has not produced a real scene yet / has failed.
export const ImportedRoom: React.FC<ImportedRoomProps> = ({
  url = IMPORTED_ROOM_URL,
  manifest = null,
  children,
  onCrtInteract,
}) => {
  const resolvedUrl = useMemo(
    () => resolveImportedRoomUrl(manifest, '/assets/blender/out'),
    [manifest]
  );
  const { state, scene } = useImportedRoom(resolvedUrl);
  const rootScene = useThree((s) => s.scene);

  // Material pass once the real scene mounts.
  useEffect(() => {
    if (state !== 'ready' || !scene) return;
    applyImportedMaterials(scene);
  }, [state, scene]);

  // Camera-registered CRT focus plane (A05 s4). Added to the ROOT scene (not
  // the imported-room group) so the room's mesh census stays exactly the GLB's
  // 242; it is invisible and only feeds resolveFocusPoseFromScene. Removed on
  // unmount so the procedural fallback's own plane is the only one when the
  // GLB is not primary.
  useEffect(() => {
    if (state !== 'ready' || !scene) return;
    const frame = crtScreenWorldFrame(scene);
    const geometry = new THREE.PlaneGeometry(0.36, frame.scaleY);
    const plane = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    plane.name = 'CRT_Planar_Surface';
    plane.visible = false;
    plane.position.copy(frame.position);
    plane.rotation.set(0, Math.PI, 0); // local +Z into the room (screen faces the camera)
    rootScene.add(plane);
    return () => {
      rootScene.remove(plane);
      geometry.dispose();
    };
  }, [state, scene, rootScene]);

  // CRT activation on the imported room: any pointer hit that bubbles up
  // through the ANCHOR_CRT_MONITOR subtree routes to the same handoff the
  // procedural CRT uses.
  const handleImportedClick = (e: ThreeEvent<MouseEvent>) => {
    let node: THREE.Object3D | null = e.object;
    while (node) {
      if (node.name === 'ANCHOR_CRT_MONITOR') {
        e.stopPropagation();
        onCrtInteract?.();
        return;
      }
      node = node.parent;
    }
  };

  if (state !== 'ready' || !scene) return <>{children}</>;

  return (
    <group name="imported-room" onClick={handleImportedClick}>
      <primitive
        object={scene}
        onUpdate={(obj: THREE.Object3D) => {
          obj.traverse((o: THREE.Object3D) => {
            const m = o as THREE.Mesh;
            if (m.isMesh) {
              m.castShadow = true;
              m.receiveShadow = true;
            }
          });
        }}
      />
    </group>
  );
};