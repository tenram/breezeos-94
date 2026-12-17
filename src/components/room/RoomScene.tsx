import React, { useRef, useMemo, useState, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { sound } from '../../audio/soundEngine';
import { CRT_FOCUS_BEZIER, CRT_FOCUS_ELEVATION_M, crtBootMessage, sampleCubicBezier } from '../../runtime/crtFocus';
import {
  DESKJET_PAPER_HEADER,
  DESKJET_PAPER_SUBHEADER,
  ROOM_BADGE_SUBTITLE,
} from '../../runtime/crtSurface';
import {
  CAMERA_POSES,
  CRT_FOCUS_TRANSITION_MS,
  interruptReturnPlan,
  resolveDesktopHandoff,
  RETURN_TO_OVERVIEW_POSE,
  transitionMsUnderMotionPolicy,
  type PoseId,
} from '../../runtime/cameraPoses';
import {
  focusPoseForPlane,
} from '../../runtime/planarSurface';
import { roomTextures } from './roomTextures';
import { ASSET_BASE, fetchAssetManifest, publishBlenderAssetStatus, useBlenderReferenceTexture } from './roomAssetLoader';
import { BakedRoomSurface } from './bakedRoomSurface';
import { ImportedRoom } from './ImportedRoom';
import { createCrtScreenTexture } from './crtScreenTexture';
import type { AssetManifest } from '../../runtime/assetManifest';

interface RoomSceneProps {
  onFocusCRT: (targetAppId?: string) => void;
  printedAlertText?: string | null;
}

// 6 Interactive Floppy Disks on Desk
interface FloppyDef {
  id: string;
  name: string;
  sub: string;
  color: string;
  labelColor: string;
}

const FLOPPY_DISKS: FloppyDef[] = [
  { id: 'beszel', name: 'BESZEL', sub: 'HERMES SRE', color: '#0284c7', labelColor: '#ffffff' },
  { id: 'copyparty', name: 'STORAGE', sub: 'COPYPARTY ZFS', color: '#059669', labelColor: '#ffffff' },
  { id: 'immich', name: 'IMMICH', sub: 'MEDIA VAULT', color: '#ea580c', labelColor: '#ffffff' },
  { id: 'munder', name: 'MUNDER', sub: 'AGENT FLOOR', color: '#7c3aed', labelColor: '#ffffff' },
  { id: 'studio', name: 'STUDIO', sub: 'N8N & MULTICA', color: '#e11d48', labelColor: '#ffffff' },
  { id: 'terminal', name: 'TERMINAL', sub: 'AGY / SHELL', color: '#27272a', labelColor: '#ffffff' }
];

// 2. Continuous DeskJet Tractor-Feed Paper Texture
function createDeskJetPaperTexture(lines: string[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Continuous green-bar / tractor-feed paper
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 512, 1024);

    // Tractor feed sprocket holes on left and right edges
    ctx.fillStyle = '#e2e8f0';
    for (let y = 16; y < 1024; y += 32) {
      ctx.beginPath();
      ctx.arc(14, y, 6, 0, Math.PI * 2);
      ctx.arc(498, y, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Alternating green bar stripes
    for (let y = 0; y < 1024; y += 64) {
      ctx.fillStyle = 'rgba(220, 252, 231, 0.45)';
      ctx.fillRect(28, y, 456, 32);
    }

    // Coherent printer-ready sheet header (no synthetic telemetry dashboard)
    ctx.fillStyle = '#065f46';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(DESKJET_PAPER_HEADER, 256, 42);
    ctx.font = '13px monospace';
    ctx.fillStyle = '#047857';
    ctx.fillText(DESKJET_PAPER_SUBHEADER, 256, 70);

    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(32, 20, 448, 60);

    // Printed lines (real events only; the synthetic feed was removed)
    ctx.textAlign = 'left';
    ctx.font = '13px monospace';
    const startY = 110;
    const maxLines = 36;
    const displayLines = lines.slice(-maxLines);

    displayLines.forEach((line, idx) => {
      const y = startY + idx * 24;
      if (idx === displayLines.length - 1) {
        ctx.fillStyle = '#059669';
        ctx.font = 'bold 13px monospace';
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.font = '12px monospace';
      }
      ctx.fillText(line, 40, y);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 3. Glowing Turbo LED Texture ("66")
function createTurboTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = '#ff2222';
    ctx.font = 'bold 44px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ff3333';
    ctx.shadowBlur = 12;
    ctx.fillText('66', 64, 32);
  }
  return new THREE.CanvasTexture(canvas);
}

// ---------------------------------------------------------------------------
// V01 Study C (Corner Office): realistic scale staging helpers.
// The modelling scene predates the spec at roughly 5x scale; these wrappers
// normalize props onto a believable desktop (top at 0.77 m) without rewiring
// the mesh geometry authored inside each component. Each prop component rests
// its base at local y = 0; the wrapper lifts it onto the slab surface.
// ---------------------------------------------------------------------------
const DESK_SCALE = 0.2; // multiplier from the original modelling units to meters
const DESK_TOP = 0.77; // world height of the desk slab surface

// Item resting on the desk top.
const DeskItem: React.FC<{ position: [number, number]; yaw?: number; children: React.ReactNode }> = ({
  position,
  yaw = 0,
  children,
}) => (
  <group position={[position[0], DESK_TOP, position[1]]} rotation={[0, yaw, 0]} scale={DESK_SCALE}>
    {children}
  </group>
);

// Item standing directly on the floor (y = 0).
const FloorItem: React.FC<{ position: [number, number]; yaw?: number; children: React.ReactNode }> = ({
  position,
  yaw = 0,
  children,
}) => (
  <group position={[position[0], 0, position[1]]} rotation={[0, yaw, 0]} scale={DESK_SCALE}>
    {children}
  </group>
);

// Ceiling fan (small, above the desk toward the window)
const CeilingFan: React.FC = () => {
  const bladesRef = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (bladesRef.current) bladesRef.current.rotation.y += delta * 6;
  });

  return (
    <group position={[0.05, 2.9, -1.0]}>
      <mesh castShadow position={[0, -0.55, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.55, 8]} />
        <meshStandardMaterial color="#8a7a6a" />
      </mesh>
      <mesh castShadow>
        <cylinderGeometry args={[0.14, 0.16, 0.1, 24]} />
        <meshStandardMaterial color="#d4af37" metalness={0.85} roughness={0.25} />
      </mesh>
      <group ref={bladesRef} position={[0, -0.06, 0]}>
        {Array.from({ length: 4 }).map((_, i) => (
          <group key={i} rotation={[0, (i * Math.PI) / 2, 0]}>
            <mesh position={[0.6, 0, 0]} rotation={[0.06, 0, 0]} castShadow>
              <boxGeometry args={[1.0, 0.02, 0.14]} />
              <meshStandardMaterial color="#3b1d0c" roughness={0.5} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
};

// V01 Study C: left wall casement window into the Caribbean exterior.
// Pale lime-washed stucco wall (#F3EFE0) with a teak-framed opening and the
// photographic beach plate recessed behind it (visible through the aperture).
const WALL_CREAM = '#F3EFE0';
const WINDOW_CENTER: [number, number] = [-1.4, 1.32]; // (z, y)
const WINDOW_W = 1.6; // width along z
const WINDOW_H = 1.64; // height along y
const OPEN_Z: [number, number] = [WINDOW_CENTER[0] - WINDOW_W / 2, WINDOW_CENTER[0] + WINDOW_W / 2]; // [-2.2, -0.6]
const OPEN_Y: [number, number] = [WINDOW_CENTER[1] - WINDOW_H / 2, WINDOW_CENTER[1] + WINDOW_H / 2]; // [0.5, 2.14]

const CoastalWindow: React.FC = () => {
  const beachTex = useMemo(() => roomTextures.getBeachTexture(), []);

  return (
    <group>
      {/* Left wall panels around the aperture */}
      <mesh position={[-1.12, 0.25, -0.6]} castShadow receiveShadow>
        <boxGeometry args={[0.06, OPEN_Y[0], 4.2]} />
        <meshStandardMaterial color={WALL_CREAM} roughness={0.9} />
      </mesh>
      <mesh position={[-1.12, 2.61, -0.6]} castShadow receiveShadow>
        <boxGeometry args={[0.06, 3.1 - OPEN_Y[1], 4.2]} />
        <meshStandardMaterial color={WALL_CREAM} roughness={0.9} />
      </mesh>
      <mesh position={[-1.12, 1.32, 0.45]} castShadow receiveShadow>
        <boxGeometry args={[0.06, WINDOW_H, 2.1]} />
        <meshStandardMaterial color={WALL_CREAM} roughness={0.9} />
      </mesh>
      <mesh position={[-1.12, 1.32, -2.45]} castShadow receiveShadow>
        <boxGeometry args={[0.06, WINDOW_H, 0.5]} />
        <meshStandardMaterial color={WALL_CREAM} roughness={0.9} />
      </mesh>

      {/* Recessed photographic beach plate */}
      <mesh position={[-1.62, WINDOW_CENTER[1], WINDOW_CENTER[0]]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[WINDOW_H + 0.9, WINDOW_W + 0.5]} />
        <meshBasicMaterial map={beachTex} toneMapped={false} />
      </mesh>

      {/* Satin white timber frame */}
      <mesh position={[-1.05, OPEN_Y[1], WINDOW_CENTER[0]]} castShadow>
        <boxGeometry args={[0.1, 0.07, WINDOW_W + 0.18]} />
        <meshStandardMaterial color="#e8e2d2" roughness={0.6} />
      </mesh>
      <mesh position={[-1.05, OPEN_Y[0], WINDOW_CENTER[0]]} castShadow>
        <boxGeometry args={[0.24, 0.09, WINDOW_W + 0.18]} />
        <meshStandardMaterial color="#d9d0bd" roughness={0.7} />
      </mesh>
      <mesh position={[-1.05, WINDOW_CENTER[1], OPEN_Z[0]]} castShadow>
        <boxGeometry args={[0.1, WINDOW_H, 0.09]} />
        <meshStandardMaterial color="#e8e2d2" roughness={0.6} />
      </mesh>
      <mesh position={[-1.05, WINDOW_CENTER[1], OPEN_Z[1]]} castShadow>
        <boxGeometry args={[0.1, WINDOW_H, 0.09]} />
        <meshStandardMaterial color="#e8e2d2" roughness={0.6} />
      </mesh>
      {/* Central mullion (two panes) */}
      <mesh position={[-1.05, WINDOW_CENTER[1], WINDOW_CENTER[0]]} castShadow>
        <boxGeometry args={[0.1, WINDOW_H, 0.06]} />
        <meshStandardMaterial color="#e8e2d2" roughness={0.6} />
      </mesh>

      {/* Palm frond silhouettes drooping from the top edge break the flat
          rectangle aperture and frame the vista (V01 coastal palm layer). */}
      {[
        { z: -1.9, tilt: -0.42, s: 1.0 },
        { z: -1.4, tilt: -0.18, s: 0.8 },
        { z: -0.9, tilt: 0.5, s: 0.9 }
      ].map((f, i) => (
        <group key={i} position={[-1.32, OPEN_Y[1] - 0.02, f.z]} rotation={[0, Math.PI / 2, 0]}>
          <mesh rotation={[f.tilt, 0, 0]} castShadow>
            <planeGeometry args={[1.15 * f.s, 0.3]} />
            <meshStandardMaterial color="#0b4d33" side={THREE.DoubleSide} roughness={0.85} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

// 15" Sony Trinitron CRT Monitor — center-left focal point (V01 HS-01)
const CRTMonitor: React.FC<{ onFocus: () => void; activeFloppy?: string | null; assetManifest?: AssetManifest | null }> = ({
  onFocus,
  activeFloppy,
  assetManifest
}) => {
  const [hovered, setHovered] = useState(false);
  const screenTex = useMemo(() => createCrtScreenTexture(activeFloppy), [activeFloppy]);
  // Real Blender reference render (CAM_CRT_FOCUS) loads onto the screen when
  // its file is confirmed present; otherwise the procedural screen texture is
  // the honest fallback. A live floppy boot banner keeps the procedural screen.
  const { texture: referenceTex, status } = useBlenderReferenceTexture(
    assetManifest ?? null,
    'crt-focus-render',
    ASSET_BASE,
    screenTex
  );
  const displayTex = activeFloppy ? screenTex : referenceTex;

  // Observable loader verdict for browser proofs (read-only diagnostic).
  useEffect(() => {
    publishBlenderAssetStatus('crt-focus-render', status);
  }, [status]);

  return (
    <group position={[0, 1.06, 0]}>
      <group
        onClick={(e) => {
          e.stopPropagation();
          sound.playWin95Chime();
          onFocus();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      >
        {/* Beige Monitor Shell */}
        <mesh castShadow receiveShadow position={[0, 0, 0]}>
          <boxGeometry args={[2.2, 1.8, 1.6]} />
          <meshStandardMaterial color={hovered ? '#f5ede0' : '#dfd2bc'} roughness={0.5} />
        </mesh>

        {/* Tilt-Swivel Base */}
        <mesh position={[0, -0.98, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.7, 0.85, 0.16, 24]} />
          <meshStandardMaterial color="#cabb9f" roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.85, 0]} castShadow>
          <cylinderGeometry args={[0.4, 0.45, 0.15, 16]} />
          <meshStandardMaterial color="#b7a68a" roughness={0.6} />
        </mesh>

        {/* Front Bezel Chamfer */}
        <mesh position={[0, 0, 0.81]} castShadow>
          <boxGeometry args={[2.05, 1.65, 0.05]} />
          <meshStandardMaterial color="#baa98e" roughness={0.45} />
        </mesh>

        {/* Curved Dark Glass CRT Faceplate */}
        <mesh position={[0, 0.08, 0.84]} receiveShadow>
          <planeGeometry args={[1.75, 1.3]} />
          <meshBasicMaterial map={displayTex} />
        </mesh>

        {/* Smoked Glass Specular Clearcoat */}
        <mesh position={[0, 0.08, 0.845]}>
          <planeGeometry args={[1.75, 1.3]} />
          <meshPhysicalMaterial
            color="#001a1a"
            transparent
            opacity={0.12}
            roughness={0.05}
            metalness={0.1}
            clearcoat={1}
          />
        </mesh>

        {/* A05 Layer 2 interactive planar surface (CRT_Planar_Surface). Strictly
            flat 4:3 plane registered to the camera rig: the focus pose is
            derived from this mesh's world frame and distance-adjusts so the
            plane re-projects onto the fixed 1024x768 logical viewport. Its
            +Z faces into the room (matching the measured camera view vector at
            focus); it is invisible to the renderer, and the DOM surface
            overlays it exactly when focused. */}
        <mesh name="CRT_Planar_Surface" position={[0, 0.08, 0.847]} rotation={[0, Math.PI, 0]} visible={false}>
          <planeGeometry args={[1.8, 1.35]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>

        {/* Monitor Blue Phosphor Glow onto desk */}
        <pointLight position={[0, 0.1, 1.2]} intensity={1.1} distance={1.5} decay={1.5} color="#00e5ff" />

        {/* Sony Badge */}
        <mesh position={[0, 0.77, 0.84]}>
          <boxGeometry args={[0.35, 0.04, 0.01]} />
          <meshStandardMaterial color="#2d2216" metalness={0.6} />
        </mesh>

        {/* Power LED & Degauss */}
        <mesh position={[0.78, -0.7, 0.84]}>
          <sphereGeometry args={[0.025, 12, 12]} />
          <meshBasicMaterial color="#00ff44" />
        </mesh>
      </group>
    </group>
  );
};

// 486 DX2-66 Computer Tower with Animated 3.5" Floppy Slot — floor-left (V01 HS-02)
const PCTower: React.FC<{ isFloppyActive: boolean; onPower?: () => void }> = ({ isFloppyActive, onPower }) => {
  const turboTex = useMemo(() => createTurboTexture(), []);

  return (
    <group position={[0, 1.15, 0]}>
      <group
        onClick={(e) => {
          e.stopPropagation();
          sound.playWin95Chime();
          onPower?.();
        }}
      >
        {/* Tower Casing */}
        <mesh castShadow receiveShadow position={[0, 0, 0]}>
          <boxGeometry args={[1.0, 2.3, 1.8]} />
          <meshStandardMaterial color="#d8cbba" roughness={0.55} />
        </mesh>

        {/* 5.25" CD-ROM Drive */}
        <mesh castShadow position={[0, 0.75, 0.91]}>
          <boxGeometry args={[0.85, 0.26, 0.04]} />
          <meshStandardMaterial color="#c4b39a" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.75, 0.932]}>
          <boxGeometry args={[0.74, 0.14, 0.01]} />
          <meshStandardMaterial color="#ab9a82" />
        </mesh>

        {/* 3.5" 1.44MB Floppy Drive Slot */}
        <group position={[0, 0.35, 0.91]}>
          <mesh castShadow>
            <boxGeometry args={[0.85, 0.22, 0.04]} />
            <meshStandardMaterial color="#baaa91" roughness={0.5} />
          </mesh>
          {/* Drive door slot */}
          <mesh position={[0, 0.02, 0.025]}>
            <boxGeometry args={[0.65, 0.035, 0.02]} />
            <meshStandardMaterial color="#1a1a1a" />
          </mesh>
          {/* Eject button */}
          <mesh position={[0.3, -0.04, 0.03]} castShadow>
            <boxGeometry args={[0.08, 0.04, 0.02]} />
            <meshStandardMaterial color="#94836c" />
          </mesh>
          {/* Drive Activity LED */}
          <mesh position={[-0.3, -0.04, 0.03]}>
            <sphereGeometry args={[0.018, 12, 12]} />
            <meshBasicMaterial color={isFloppyActive ? '#00ff44' : '#15803d'} />
          </mesh>
        </group>

        {/* Turbo 66 MHz LED */}
        <mesh position={[-0.22, -0.15, 0.93]}>
          <planeGeometry args={[0.26, 0.14]} />
          <meshBasicMaterial map={turboTex} />
        </mesh>

        {/* Big Red Power Switch */}
        <mesh position={[0.25, -0.15, 0.92]} castShadow>
          <boxGeometry args={[0.12, 0.16, 0.03]} />
          <meshStandardMaterial color="#dc2626" roughness={0.3} />
        </mesh>
      </group>
    </group>
  );
};

// Interactive 3.5" Floppy Disk Rack with Physics Lift & Insert Animation (V01 HS-05)
const FloppyDiskRack: React.FC<{
  onSelectFloppy: (floppy: FloppyDef) => void;
  animatingFloppyId: string | null;
  animationProgress: number;
}> = ({ onSelectFloppy, animatingFloppyId, animationProgress }) => {
  return (
    <group position={[0, 0.06, 0]}>
      {/* Smoked Plastic Desk Organizer Rack */}
      <mesh castShadow receiveShadow position={[0, 0, 0]}>
        <boxGeometry args={[0.65, 0.12, 0.9]} />
        <meshStandardMaterial color="#334155" roughness={0.3} transparent opacity={0.85} />
      </mesh>

      {/* 6 High-Density Floppy Disks in Rack */}
      {FLOPPY_DISKS.map((disk, idx) => {
        const isSelected = animatingFloppyId === disk.id;

        // Animate disk when clicked: Lifts up, glides across the desk to the
        // floor tower and slides into the 3.5" slot.
        // ponytail: keyframes hand-tuned to the tower/rack placement below;
        // O04 should drive this from the slot's world transform instead.
        let posX = 0;
        let posY = 0.16;
        let posZ = -0.32 + idx * 0.12;
        let rotX = 0.18;
        let rotY = 0;
        let rotZ = 0;

        if (isSelected) {
          const t = animationProgress; // 0 to 1
          if (t < 0.35) {
            // Phase 1: Lift out of rack (0.16 -> 0.90 vertically)
            posY = 0.16 + 2.11 * t;
            rotX = 0.18 * (1 - t * 2.6);
          } else if (t < 0.75) {
            // Phase 2: Glide over desk toward tower (x -2.4, z -1.1)
            const p = (t - 0.35) / 0.4;
            posX = -2.4 * p;
            posY = 0.9 - 0.3 * p;
            posZ = (-0.32 + idx * 0.12) - 1.1 * p;
            rotY = p * 0.15;
          } else {
            // Phase 3: Slide straight into the 3.5" drive slot
            const p = (t - 0.75) / 0.25;
            posX = -2.4 - 1.5 * p;
            posY = 0.6 - 3.01 * p;
            posZ = ((-0.32 + idx * 0.12) - 1.1) * (1 - p) - 0.6 * p;
            rotX = -0.3;
          }
        }

        return (
          <group
            key={disk.id}
            position={[posX, posY, posZ]}
            rotation={[rotX, rotY, rotZ]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectFloppy(disk);
            }}
          >
            {/* Floppy Plastic Shell */}
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.5, 0.02, 0.52]} />
              <meshStandardMaterial color={disk.color} roughness={0.4} />
            </mesh>

            {/* Metal Sliding Shutter */}
            <mesh position={[0, 0.012, 0.17]}>
              <boxGeometry args={[0.34, 0.008, 0.16]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.2} />
            </mesh>

            {/* Paper Label */}
            <mesh position={[0, 0.012, -0.09]}>
              <boxGeometry args={[0.42, 0.005, 0.26]} />
              <meshStandardMaterial color="#f8fafc" />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

function basePosZ(idx: number): number {
  return -0.32 + idx * 0.12;
}

// Continuous HP DeskJet 500 Printer running a FIXTURE dispatch log (V01 HS-04)
const LiveDeskJetPrinter: React.FC<{
  lines: string[];
  alertText?: string | null;
  onInspect: () => void;
}> = ({ lines, alertText, onInspect }) => {
  const paperTex = useMemo(() => createDeskJetPaperTexture(lines), [lines]);
  const paperScrollRef = useRef<THREE.Mesh>(null);

  useFrame(() => {
    // Subtle paper feed animation
    if (paperScrollRef.current) {
      paperScrollRef.current.position.y = 0.42 + Math.sin(Date.now() * 0.002) * 0.01;
    }
  });

  return (
    <group position={[0, 0.26, 0]}>
      <group
        onClick={(e) => {
          e.stopPropagation();
          sound.playPrinterFeed();
          onInspect();
        }}
      >
        {/* Main Printer Body (HP Beige) */}
        <mesh castShadow receiveShadow position={[0, 0, 0]}>
          <boxGeometry args={[1.25, 0.52, 0.95]} />
          <meshStandardMaterial color="#d8cbba" roughness={0.55} />
        </mesh>

        {/* Top Paper In-Tray */}
        <mesh position={[0, 0.38, -0.28]} rotation={[-0.45, 0, 0]} castShadow>
          <boxGeometry args={[0.95, 0.55, 0.025]} />
          <meshStandardMaterial color="#c2b198" />
        </mesh>

        {/* Front Output Tray */}
        <mesh position={[0, -0.15, 0.52]} receiveShadow>
          <boxGeometry args={[0.95, 0.04, 0.55]} />
          <meshStandardMaterial color="#c2b198" />
        </mesh>

        {/* Continuous Tractor-Feed Paper Feeding Out */}
        <mesh ref={paperScrollRef} position={[0, 0.42, 0.1]} rotation={[-0.32, 0, 0]} receiveShadow>
          <planeGeometry args={[0.85, 0.9]} />
          <meshBasicMaterial map={paperTex} />
        </mesh>

        {/* Power LED and Ready LED */}
        <mesh position={[-0.48, 0.22, 0.42]}>
          <sphereGeometry args={[0.018, 12, 12]} />
          <meshBasicMaterial color="#00ff44" />
        </mesh>
        <mesh position={[-0.42, 0.22, 0.42]}>
          <sphereGeometry args={[0.018, 12, 12]} />
          <meshBasicMaterial color="#eab308" />
        </mesh>
      </group>
    </group>
  );
};

// Logitech TrackMan Marble Trackball — foreground right (V01 HS-03)
const TrackballMouse: React.FC = () => {
  const ballRef = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (ballRef.current) {
      ballRef.current.rotation.x += delta * 0.4;
      ballRef.current.rotation.y += delta * 0.55;
    }
  });

  return (
    <group position={[0, 0.06, 0]}>
      <group
        onClick={(e) => {
          e.stopPropagation();
          sound.playDing();
        }}
      >
        <mesh position={[0, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.34, 0.12, 0.52]} />
          <meshStandardMaterial color="#bfb4a8" roughness={0.45} />
        </mesh>
        {/* Spinning Ruby Trackball */}
        <mesh ref={ballRef} position={[0.02, 0.08, -0.04]} castShadow>
          <sphereGeometry args={[0.11, 28, 28]} />
          <meshStandardMaterial color="#b91c1c" roughness={0.1} metalness={0.6} />
        </mesh>
        <mesh position={[-0.1, 0.06, 0.14]}>
          <boxGeometry args={[0.1, 0.03, 0.18]} />
          <meshStandardMaterial color="#9e9184" />
        </mesh>
      </group>
    </group>
  );
};

// Beige 1990s keyboard — the most visible missing workstation cue, placed in
// front of the CRT base without occluding the screen or the beach window.
const Keyboard: React.FC = () => {
  const kbTex = useMemo(() => roomTextures.getKeyboardTexture(), []);
  return (
    <group>
      <mesh position={[0, 0.02, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.5, 0.05, 0.6]} />
        <meshStandardMaterial color="#cbbda6" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.048, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[1.5, 0.6]} />
        <meshStandardMaterial map={kbTex} roughness={0.45} />
      </mesh>
    </group>
  );
};

// Simple ergonomic office chair silhouette, pulled out to the left of the desk.
// Low-profile so it reads as a seat without obscuring the CRT or window.
const OfficeChair: React.FC = () => (
  <group>
    <mesh position={[0, 0.035, 0]} castShadow receiveShadow>
      <cylinderGeometry args={[0.55, 0.6, 0.07, 20]} />
      <meshStandardMaterial color="#2a2a2a" roughness={0.6} />
    </mesh>
    <mesh position={[0, 0.3, 0]} castShadow>
      <cylinderGeometry args={[0.06, 0.085, 0.46, 12]} />
      <meshStandardMaterial color="#6b6b6b" metalness={0.5} roughness={0.4} />
    </mesh>
    <mesh position={[0, 0.56, 0.05]} castShadow receiveShadow>
      <boxGeometry args={[0.52, 0.1, 0.52]} />
      <meshStandardMaterial color="#1f2937" roughness={0.8} />
    </mesh>
    <mesh position={[-0.24, 0.88, 0]} rotation={[0, 0, 0.18]} castShadow>
      <boxGeometry args={[0.09, 0.62, 0.52]} />
      <meshStandardMaterial color="#26364a" roughness={0.85} />
    </mesh>
  </group>
);

// Coiled peripheral cable — a believable cable/lead lying on the desk.
const DeskCableCoil: React.FC = () => (
  <group position={[0, 0.012, 0]}>
    {[0.13, 0.1, 0.07].map((r, i) => (
      <mesh key={i} position={[0, i * 0.008, 0]} castShadow>
        <torusGeometry args={[r, 0.014, 8, 26]} />
        <meshStandardMaterial color="#1c1c1c" roughness={0.5} metalness={0.35} />
      </mesh>
    ))}
    {/* trailing lead off the coil */}
    <mesh position={[0.2, 0.004, 0]} rotation={[0, 0, -0.12]} castShadow>
      <cylinderGeometry args={[0.014, 0.014, 0.55, 8]} />
      <meshStandardMaterial color="#1c1c1c" roughness={0.5} />
    </mesh>
  </group>
);

// Small stack of reference books on the desk, right of the CRT.
const DeskBooks: React.FC = () => (
  <group position={[0, 0.05, 0]}>
    <mesh castShadow receiveShadow>
      <boxGeometry args={[0.5, 0.13, 0.34]} />
      <meshStandardMaterial color="#78350f" roughness={0.7} />
    </mesh>
    <mesh position={[0.03, 0.15, 0]} castShadow>
      <boxGeometry args={[0.46, 0.11, 0.3]} />
      <meshStandardMaterial color="#1e3a8a" roughness={0.7} />
    </mesh>
    <mesh position={[-0.02, 0.255, 0.02]} castShadow>
      <boxGeometry args={[0.4, 0.09, 0.26]} />
      <meshStandardMaterial color="#166534" roughness={0.7} />
    </mesh>
    <mesh position={[0.02, 0.34, -0.01]} castShadow>
      <boxGeometry args={[0.36, 0.07, 0.22]} />
      <meshStandardMaterial color="#9a3412" roughness={0.7} />
    </mesh>
  </group>
);

// Right-wall bookshelf with layered retro props (V01 HS-06)
const CornerBookshelf: React.FC = () => {
  const byteTex = useMemo(() => roomTextures.getByteMagazineTexture(), []);
  const cassetteTex = useMemo(() => roomTextures.getCassetteTexture(), []);

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        sound.playDing();
      }}
    >
      {/* Shelf planks on the right cream wall */}
      {[0.95, 1.4].map((y) => (
        <group key={y}>
          <mesh position={[1.24, y, -0.5]} castShadow receiveShadow>
            <boxGeometry args={[0.26, 0.025, 0.72]} />
            <meshStandardMaterial color="#5b3a1e" roughness={0.7} />
          </mesh>
          <mesh position={[1.16, y, -0.11]} castShadow>
            <boxGeometry args={[0.05, 0.14, 0.05]} />
            <meshStandardMaterial color="#5b3a1e" roughness={0.7} />
          </mesh>
          <mesh position={[1.16, y, -0.89]} castShadow>
            <boxGeometry args={[0.05, 0.14, 0.05]} />
            <meshStandardMaterial color="#5b3a1e" roughness={0.7} />
          </mesh>
        </group>
      ))}

      {/* Standing books on the lower shelf */}
      {[
        [1.22, 1.08, -0.62, '#1e3a8a'],
        [1.21, 1.09, -0.5, '#7f1d1d'],
        [1.23, 1.07, -0.38, '#2d6a4f']
      ].map(([x, y, z, color], i) => (
        <mesh key={i} position={[x as number, y as number, z as number]} rotation={[0, i * 0.12 - 0.1, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.1, 0.26, 0.16]} />
          <meshStandardMaterial color={color as string} roughness={0.65} />
        </mesh>
      ))}

      {/* Byte magazine & cassette on the upper shelf */}
      <mesh position={[1.21, 1.115, -0.86]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.03, 0.34, 0.44]} />
        <meshStandardMaterial color="#fefefe" roughness={0.6} />
      </mesh>
      <mesh position={[1.21, 1.12, -0.86]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[0.42, 0.56]} />
        <meshBasicMaterial map={byteTex} />
      </mesh>
      <mesh position={[1.25, 1.545, -0.62]} rotation={[Math.PI / 2, 0, 0.4]} castShadow receiveShadow>
        <boxGeometry args={[0.04, 0.28, 0.4]} />
        <meshStandardMaterial color="#1f2937" roughness={0.4} />
      </mesh>
      <mesh position={[1.25, 1.55, -0.62]} rotation={[Math.PI / 2, 0, 0.4]} receiveShadow>
        <planeGeometry args={[0.26, 0.4]} />
        <meshBasicMaterial map={cassetteTex} />
      </mesh>
    </group>
  );
};

// Desk props: cassette, sunglasses, tropical drink, monstera (V01 layered foreground)
const TropicalDeskProps: React.FC = () => {
  const cassetteTex = useMemo(() => roomTextures.getCassetteTexture(), []);

  return (
    <>
      {/* Photographic Audio Cassette — mid-right (V01 HS-05 pair) */}
      <DeskItem position={[0.46, -0.68]} yaw={-0.73}>
        <group position={[0, 0.03, 0]}>
          <group position={[0, 0, 0]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.42, 0.025, 0.28]} />
              <meshStandardMaterial color="#1f2937" roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[0.4, 0.26]} />
              <meshBasicMaterial map={cassetteTex} />
            </mesh>
          </group>
        </group>
      </DeskItem>

      {/* Retro Wayfarer Sunglasses — front-left of the CRT */}
      <DeskItem position={[-0.28, -0.44]} yaw={0.15}>
        <group position={[0, 0.03, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.38, 0.06, 0.02]} />
            <meshStandardMaterial color="#2d1b10" roughness={0.2} />
          </mesh>
          <mesh position={[-0.09, 0, 0.012]}>
            <boxGeometry args={[0.13, 0.05, 0.005]} />
            <meshPhysicalMaterial color="#0a0a0a" roughness={0.05} metalness={0.2} clearcoat={1} />
          </mesh>
          <mesh position={[0.09, 0, 0.012]}>
            <boxGeometry args={[0.13, 0.05, 0.005]} />
            <meshPhysicalMaterial color="#0a0a0a" roughness={0.05} metalness={0.2} clearcoat={1} />
          </mesh>
        </group>
      </DeskItem>

      {/* Cold Tropical Drink with Lime & Straw — foreground center */}
      <DeskItem position={[0.02, -0.26]} yaw={0}>
        <group position={[0, -0.08, 0]}>
          <mesh position={[0, 0.18, 0]} castShadow>
            <cylinderGeometry args={[0.1, 0.08, 0.36, 16]} />
            <meshPhysicalMaterial color="#ffffff" transparent opacity={0.5} roughness={0.05} transmission={0.9} />
          </mesh>
          <mesh position={[0, 0.12, 0]}>
            <cylinderGeometry args={[0.09, 0.075, 0.24, 16]} />
            <meshStandardMaterial color="#f97316" transparent opacity={0.85} />
          </mesh>
          <mesh position={[0.08, 0.35, 0]} rotation={[0.4, 0, 0]}>
            <cylinderGeometry args={[0.045, 0.045, 0.015, 8]} />
            <meshStandardMaterial color="#84cc16" />
          </mesh>
          <mesh position={[0.02, 0.28, 0]} rotation={[0, 0, 0.22]}>
            <cylinderGeometry args={[0.01, 0.01, 0.32, 8]} />
            <meshStandardMaterial color="#06b6d4" />
          </mesh>
        </group>
      </DeskItem>

      {/* Potted Tropical Monstera Plant — floor, left of the desk */}
      <FloorItem position={[-0.9, -0.35]} yaw={0.15}>
        <group position={[0, 0.26, 0]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.32, 0.22, 0.52, 20]} />
            <meshStandardMaterial color="#b45309" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.3, 0.3, 0.04, 16]} />
            <meshStandardMaterial color="#271c14" roughness={0.9} />
          </mesh>
          {[
            [-0.25, 0.45, 0.1, 0.4, 0.3],
            [0.2, 0.55, -0.15, -0.5, 0.2],
            [-0.1, 0.65, -0.2, 0.2, -0.4],
            [0.25, 0.48, 0.2, -0.3, 0.5]
          ].map(([x, y, z, rx, rz], idx) => (
            <group key={idx} position={[x as number, y as number, z as number]} rotation={[rx as number, 0, rz as number]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.015, 0.018, 0.5, 8]} />
                <meshStandardMaterial color="#166534" />
              </mesh>
              <mesh position={[0, 0.3, 0]} rotation={[0.4, 0, 0]} castShadow>
                <boxGeometry args={[0.38, 0.01, 0.48]} />
                <meshStandardMaterial color="#15803d" roughness={0.35} />
              </mesh>
            </group>
          ))}
        </group>
      </FloorItem>
    </>
  );
};

const SceneDebugger: React.FC = () => {
  const { camera, scene } = useThree();
  useEffect(() => {
    // Read-only diagnostic handle for browser proofs (same convention as
    // __BREEZOS_IMPORTED_ROOM__ / __BREEZOS_ASSET_STATUS__). Not user-facing.
    (window as any).__THREE_DEBUG = { camera, scene };
  }, [camera, scene]);
  return null;
};

// ---------------------------------------------------------------------------
// A05 camera flight rig. Animates the Canvas camera between named poses on an
// elevation arch with slerped orientation and eased progress. Any pose change
// (including ESC interrupt back to overview) retargets from the current camera
// state: no hard snaps, deterministic return pose, OrbitControls relinquish.
// Orbits are withheld during flight and while fixed at a prop pose so pointer
// ownership never leaks to the 3D controller (A05 Section 5 FSM).
// ---------------------------------------------------------------------------
interface CameraFlight {
  pose: PoseId;
  start: number;
  duration: number;
  fromPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toPos: THREE.Vector3;
  toTarget: THREE.Vector3;
  apex: THREE.Vector3;
  fromFov: number;
  toFov: number;
  startQuat: THREE.Quaternion;
  endQuat: THREE.Quaternion;
  registered: boolean;
}

function cameraLookQuat(pos: THREE.Vector3, target: THREE.Vector3): THREE.Quaternion {
  const m = new THREE.Matrix4();
  m.lookAt(pos, target, new THREE.Vector3(0, 1, 0));
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

// The CRT-focus pose is registered to the live CRT_Planar_Surface mesh: eye on
// the plane normal at the distance that re-projects the plane onto the fixed
// 1024x768 logical viewport (A05 s4 Coordinate Registration). If the plane is
// missing, fall back to the nominal pose (the CRTS-Surface failure fallback).
function resolveFocusPoseFromScene(
  scene: THREE.Scene,
  viewportHeightPx: number,
  fovDeg: number
): { toPos: THREE.Vector3; toTarget: THREE.Vector3; fov: number; registered: boolean } {
  const plane = scene.getObjectByName('CRT_Planar_Surface') as THREE.Mesh | undefined;
  if (!plane || !plane.geometry) {
    const fallback = CAMERA_POSES.POSE_CRT_FOCUS;
    return {
      toPos: new THREE.Vector3(...fallback.position),
      toTarget: new THREE.Vector3(...fallback.target),
      fov: fallback.fov,
      registered: false,
    };
  }
  plane.updateWorldMatrix(true, false);
  const quat = new THREE.Quaternion();
  plane.getWorldQuaternion(quat);
  // The registration plane's local +Z points into the room so the measured
  // view vector aligns with it (deviation 0). The eye sits on the opposite
  // side (toward the camera), so negate it back to the outward screen normal.
  const outward = new THREE.Vector3(0, 0, 1).applyQuaternion(quat).negate().normalize();
  const m = plane.matrixWorld.elements;
  const params = (plane.geometry as { parameters?: { height?: number } }).parameters;
  const worldHeight = (params?.height ?? 1) * Math.hypot(m[4], m[5], m[6]);
  const origin = plane.getWorldPosition(new THREE.Vector3());
  const pose = focusPoseForPlane(
    {
      origin: [origin.x, origin.y, origin.z],
      normal: [outward.x, outward.y, outward.z],
    },
    worldHeight,
    viewportHeightPx,
    fovDeg
  );
  return {
    toPos: new THREE.Vector3(...pose.position),
    toTarget: new THREE.Vector3(...pose.target),
    fov: pose.fov,
    registered: true,
  };
}

const CameraRig: React.FC<{
  pose: PoseId;
  orbitRef: React.RefObject<React.ElementRef<typeof OrbitControls> | null>;
  onArrive?: (pose: PoseId, registered: boolean) => void;
}> = ({ pose, orbitRef, onArrive }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const scene = useThree((s) => s.scene);
  const viewportHeight = useThree((s) => s.size.height);
  const flightRef = useRef<CameraFlight | null>(null);
  const prevPoseRef = useRef<PoseId>(pose);
  const poseRef = useRef<PoseId>(pose);
  const onArriveRef = useRef(onArrive);
  const prefersReducedMotionRef = useRef(false);
  poseRef.current = pose;
  onArriveRef.current = onArrive;

  useEffect(() => {
    prefersReducedMotionRef.current =
      typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const fullDist = useMemo(() => {
    const a = new THREE.Vector3(...CAMERA_POSES.POSE_OVERVIEW.position);
    const b = new THREE.Vector3(...CAMERA_POSES.POSE_CRT_FOCUS.position);
    return a.distanceTo(b);
  }, []);

  useEffect(() => {
    if (pose === prevPoseRef.current) return;
    prevPoseRef.current = pose;
    const controls = (orbitRef.current as any) ?? null;
    const to = pose === 'POSE_CRT_FOCUS'
      ? resolveFocusPoseFromScene(scene, viewportHeight, CAMERA_POSES.POSE_CRT_FOCUS.fov)
      : {
          toPos: new THREE.Vector3(...CAMERA_POSES[pose].position),
          toTarget: new THREE.Vector3(...CAMERA_POSES[pose].target),
          fov: CAMERA_POSES[pose].fov,
          registered: false,
        };
    const fromPos = camera.position.clone();
    const fromTarget = controls?.target
      ? controls.target.clone()
      : new THREE.Vector3(...CAMERA_POSES.POSE_OVERVIEW.target);
    const apex = fromPos.clone().add(to.toPos).multiplyScalar(0.5);
    apex.y += CRT_FOCUS_ELEVATION_M;
    flightRef.current = {
      pose,
      start: performance.now(),
      duration: transitionMsUnderMotionPolicy(
        prefersReducedMotionRef.current,
        interruptReturnPlan(CRT_FOCUS_TRANSITION_MS, fullDist, fromPos.distanceTo(to.toPos)).durationMs
      ),
      fromPos,
      fromTarget,
      toPos: to.toPos,
      toTarget: to.toTarget,
      apex,
      fromFov: camera.fov,
      toFov: to.fov,
      startQuat: cameraLookQuat(fromPos, fromTarget),
      endQuat: cameraLookQuat(to.toPos, to.toTarget),
      registered: to.registered,
    };
    if (controls) controls.enabled = false;
  }, [pose, camera, scene, viewportHeight, fullDist, orbitRef]);

  useFrame(() => {
    const flight = flightRef.current;
    const controls = (orbitRef.current as any) ?? null;
    if (!flight) return;

    if (flight.pose !== poseRef.current) return;

    const t = Math.min((performance.now() - flight.start) / flight.duration, 1);
    if (t >= 1) {
      camera.position.copy(flight.toPos);
      camera.quaternion.copy(flight.endQuat);
      camera.fov = flight.toFov;
      camera.updateProjectionMatrix();
      flightRef.current = null;
      if (controls) {
        controls.target.copy(flight.toTarget);
        controls.enabled = poseRef.current === 'POSE_OVERVIEW';
      }
      onArriveRef.current?.(flight.pose, flight.registered);
      return;
    }

    const e = sampleCubicBezier(CRT_FOCUS_BEZIER, t);
    const it = 1 - e;
    const { fromPos, toPos, apex, fromTarget, toTarget } = flight;
    camera.position.set(
      fromPos.x * it * it + apex.x * 2 * it * e + toPos.x * e * e,
      fromPos.y * it * it + apex.y * 2 * it * e + toPos.y * e * e,
      fromPos.z * it * it + apex.z * 2 * it * e + toPos.z * e * e
    );
    camera.quaternion.slerpQuaternions(flight.startQuat, flight.endQuat, e);
    camera.fov = flight.fromFov + (flight.toFov - flight.fromFov) * e;
    camera.updateProjectionMatrix();
    if (controls) controls.target.lerpVectors(fromTarget, toTarget, e);
  });

  return null;
};

export const RoomScene: React.FC<RoomSceneProps> = ({ onFocusCRT, printedAlertText }) => {
  const woodDeskTex = useMemo(() => roomTextures.getWoodDeskTexture(), []);
  const floorTex = useMemo(() => roomTextures.getFloorTexture(), []);
  const stuccoTex = useMemo(() => roomTextures.getStuccoTexture(), []);

  // Baked-room material layer fallbacks: the procedural materials stay active
  // unless the real baked atlas loads AND the surface is registered with a UV
  // surface (see BakedRoomSurface). These are the explicit procedural defaults.
  const wallMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ map: stuccoTex, roughness: 0.95 }),
    [stuccoTex]
  );
  const floorMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7, metalness: 0.02 }),
    [floorTex]
  );

  // Phase 1 asset manifest: fetched once. Null when the manifest cannot be
  // served, which routes every loaded slot to its honest procedural fallback.
  const [assetManifest, setAssetManifest] = useState<AssetManifest | null>(null);
  const [bakedManifest, setBakedManifest] = useState<AssetManifest | null>(null);
  useEffect(() => {
    void fetchAssetManifest(ASSET_BASE).then(setAssetManifest);
    void fetchAssetManifest(ASSET_BASE, 'breezeos94-baked-manifest.json').then(setBakedManifest);
  }, []);

  // Printer paper state: real events only. The synthetic FIXTURE telemetry
  // stream was removed; the paper now shows a coherent ready sheet plus any
  // genuine printed events (e.g. an alert message passed from the desktop).
  const [printerLines, setPrinterLines] = useState<string[]>([]);

  // Floppy insertion animation state
  const [animatingFloppy, setAnimatingFloppy] = useState<FloppyDef | null>(null);
  const [animProgress, setAnimProgress] = useState(0);
  const [activeFloppyBoot, setActiveFloppyBoot] = useState<string | null>(null);

  // O04/O05 CRT-focus handoff. The camera flies to the registered CRT-focus
  // pose (registered to the CRT_Planar_Surface mesh) before the camera-registered
  // planar surface is presented. The surface overlays the plane's projected
  // logical 1024x768 frame; the full-viewport overlay is kept only as the
  // registration-failure fallback. Reduced-motion and narrow users keep the
  // clearly identified direct desktop view (unchanged).
  const [crtFocus, setCrtFocus] = useState<{ appId?: string } | null>(null);
  const [cameraPose, setCameraPose] = useState<PoseId>('POSE_OVERVIEW');
  const [registrationFailed, setRegistrationFailed] = useState(false);
  const pendingAppRef = useRef<string | null>(null);
  const orbitRef = useRef<React.ElementRef<typeof OrbitControls> | null>(null);
  const floppyLabels = useMemo(() => Object.fromEntries(FLOPPY_DISKS.map((d) => [d.id, d.name])), []);

  // Trigger alert text if prop passed (real printed event).
  useEffect(() => {
    if (printedAlertText) {
      setPrinterLines((prev) => [...prev, `[ALERT] ${printedAlertText}`]);
      sound.playPrinterFeed();
    }
  }, [printedAlertText]);

  // Handle Floppy Click -> Start 3D Lift & Insert Animation
  const handleSelectFloppy = (floppy: FloppyDef) => {
    if (animatingFloppy) return;
    sound.playFloppySeek();
    setAnimatingFloppy(floppy);
    setAnimProgress(0);

    const startTime = performance.now();
    const duration = 1400; // 1.4 seconds animation

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      setAnimProgress(progress);

      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        // Insertion complete!
        sound.playWin95Chime();
        setActiveFloppyBoot(floppy.name);
        setTimeout(() => {
          requestDesktop(floppy.id);
          setAnimatingFloppy(null);
        }, 600);
      }
    };

    requestAnimationFrame(step);
  };

  // CRT-to-desktop handoff (O04/O05). Requests on the 3D plane route through
  // the registered CRT-focus pose: reduced-motion and narrow-screen users keep
  // the clearly identified direct desktop view, broad motion-tolerant users get
  // a deliberate flight to the display before the planar surface is presented.
  const requestDesktop = (appId?: string) => {
    const reducesMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (resolveDesktopHandoff(reducesMotion, window.innerWidth) === 'direct') {
      pendingAppRef.current = null;
      setCrtFocus(null);
      setRegistrationFailed(false);
      setCameraPose(RETURN_TO_OVERVIEW_POSE);
      onFocusCRT(appId);
      return;
    }
    pendingAppRef.current = appId ?? null;
    setCrtFocus(null);
    setCameraPose('POSE_CRT_FOCUS');
  };

  // CRT activation from the imported GLB room (primary layer): same handoff as
  // the procedural CRTMonitor click — chime, then the flight/overlay path.
  const handleImportedCrtInteract = () => {
    sound.playWin95Chime();
    requestDesktop();
  };

  // A05 Section 6 interruptibility: pressing ESC while traveling to the CRT
  // immediately retargets the rig back to the overview pose. The overlay is
  // not shown yet (owning no pointer), so this listener runs on the window.
  useEffect(() => {
    if (cameraPose !== 'POSE_CRT_FOCUS' || crtFocus !== null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        sound.playDing();
        pendingAppRef.current = null;
        setCameraPose(RETURN_TO_OVERVIEW_POSE);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cameraPose, crtFocus]);

  // The rig arrives at the registered CRT-focus pose: present the planar
  // surface. `registered` tells whether the pose was resolved from the live
  // CRT_Planar_Surface mesh; a missing registration degrades to the legacy
  // full-viewport fallback. The OS desktop itself stays a separate view.
  const handleCameraArrived = (pose: PoseId, registered: boolean) => {
    if (pose !== 'POSE_CRT_FOCUS') return;
    setRegistrationFailed(!registered);
    setCrtFocus({ appId: pendingAppRef.current ?? undefined });
  };

  // Pointer ownership returns to the room and the camera flies back to the
  // overview pose (R02 s12.5: ESC or a backdrop click outside the plane).
  const returnToRoom = () => {
    sound.playDing();
    pendingAppRef.current = null;
    setCrtFocus(null);
    setRegistrationFailed(false);
    setCameraPose(RETURN_TO_OVERVIEW_POSE);
  };

  // Deliberate activation on the plane commits the handoff for an app id
  // (typed selection, a target tap, Enter, or the ENTER DESKTOP action).
  const commitSurface = (appId?: string) => {
    setCrtFocus(null);
    onFocusCRT(appId);
  };

  // Clicking the backdrop (desk margins / bezel) unleashes the plane and
  // returns ownership to the room (R02 s12.5; A05 de-focus handshake).
  const handleBackdropClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.crt-focus-screen')) return;
    returnToRoom();
  };

  // While the surface owns the pointer and keyboard, Enter commits the handoff
  // for the already-selected hotspot app (the pending commit target), or the
  // generic desktop entry when none was selected; Escape returns to the room.
  useEffect(() => {
    if (crtFocus === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        returnToRoom();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        commitSurface(crtFocus.appId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crtFocus]);

  const bootMessage = crtBootMessage(crtFocus?.appId, floppyLabels);

  return (
    <div className="absolute inset-0 w-full h-full bg-[#38bdf8] overflow-hidden select-none">
      {/* Top Left Retro Caribbean Office Badge */}
      <div className="absolute top-4 left-4 z-20 flex items-center gap-3 bg-black/85 backdrop-blur border-2 border-t-[#67e8f9] border-l-[#67e8f9] border-b-[#0284c7] border-r-[#0284c7] px-4 py-2.5 rounded-lg text-white font-mono text-xs shadow-2xl">
        <span className="text-2xl">🌴</span>
        <div>
          <h1 className="font-bold text-[#38bdf8] text-sm tracking-wider">
            BREEZE-OS '94 : CARIBBEAN HOME OFFICE
          </h1>
          <p className="text-[11px] text-gray-200">
            {ROOM_BADGE_SUBTITLE}
          </p>
        </div>
        <button
          onClick={() => {
            sound.playWin95Chime();
            onFocusCRT();
          }}
          className="ml-4 bg-[#008080] hover:bg-[#00a0a0] active:scale-95 text-white font-bold px-3 py-1.5 rounded shadow text-xs border border-teal-300 flex items-center gap-1.5"
        >
          <span>ENTER DESKTOP</span>
        </button>
      </div>

      <Canvas
        shadows
        gl={{
          preserveDrawingBuffer: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15
        }}
        camera={{ position: CAMERA_POSES.POSE_OVERVIEW.position, fov: CAMERA_POSES.POSE_OVERVIEW.fov, near: 0.1, far: 60 }}
        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
      >
        <SceneDebugger />
        {/* Soft tropical sky that bleeds at the window */}
        <color attach="background" args={['#cfe5f7']} />

        {/* Orbit Controls: parallax range around the imported-room overview
            framing (the GLB CAM_OVERVIEW). The CameraRig takes over `enabled`
            while flying and while fixed at the CRT-focus pose so pointer
            ownership never leaks to the orbital controller (A05 Section 5
            FSM). The ranges are widened from the old procedural-room view so
            the controls do not re-clamp the overview camera on first update. */}
        <OrbitControls
          ref={orbitRef}
          enablePan={false}
          enableDamping
          dampingFactor={0.08}
          minDistance={0.7}
          maxDistance={4.5}
          maxPolarAngle={1.55}
          minPolarAngle={1.05}
          minAzimuthAngle={-0.9}
          maxAzimuthAngle={0.45}
          target={CAMERA_POSES.POSE_OVERVIEW.target}
        />

        {/* A05 camera flight rig: overview <-> CRT-focus poses, interruptible,
            slerped orientation, elevation clearance arch. */}
        <CameraRig pose={cameraPose} orbitRef={orbitRef} onArrive={handleCameraArrived} />

        {/* Warm ambient + sky/ocean hemisphere fill (preserves beige plastic detail) */}
        <ambientLight intensity={0.62} color="#fff4e0" />
        <hemisphereLight args={['#bfe3ff', '#f0e6cf', 0.62]} />

        {/* Key Caribbean sunlight streaming through the left window */}
        <directionalLight
          position={[-3.0, 5.0, -1.6]}
          intensity={2.7}
          color="#fff5e4"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0004}
          shadow-camera-left={-4}
          shadow-camera-right={3}
          shadow-camera-top={3.5}
          shadow-camera-bottom={-1}
          shadow-camera-far={20}
        />

        {/* Ocean bounce fill entering through the aperture */}
        <pointLight position={[-1.6, 1.2, -1.8]} intensity={0.9} distance={6} decay={2} color="#7cc8ff" />

        {/* Warm low-fill bounce from the cream right wall to balance the strong
            left window light and lift the dark plastic/wood detail. */}
        <pointLight position={[2.1, 1.1, -0.5]} intensity={0.55} distance={6} decay={2} color="#ffe2b8" />

        {/* Primary room layer: the real Blender GLB (breezeos94_phase1.glb)
            replaces the procedural room when it loads; the procedural room
            below renders as the explicit fallback ONLY while the loader is
            not ready (still loading, or a loader failure) — see
            resolveRoomLayer in src/runtime/importedRoom.ts. */}
        <ImportedRoom manifest={bakedManifest} onCrtInteract={handleImportedCrtInteract}>
          {/* Rotating Ceiling Fan with Moving Shadow */}
          <CeilingFan />

          {/* Soft contact shadows ground the desk mass and floor props on the
              procedural fallback floor (kept inside the fallback layer so they
              do not pollute the imported GLB scene). */}
          <ContactShadows position={[0.05, 0.012, -0.6]} opacity={0.5} scale={4} blur={2.4} far={2.5} resolution={512} color="#1a0f05" />

          {/* Room shell: honey-oak floor, cream walls, ceiling. The back wall and
              floor are registered baked-room surfaces: when the real baked atlas
              loads through the verified loader path and the surface has a UV
              surface, the baked atlas replaces the procedural material (unlit);
              otherwise the procedural material stays explicit. The ceiling and
              the right wall are NOT registered, so they stay procedural by
              design (the layer only touches declared surfaces). */}
          <BakedRoomSurface
            surface={{ surfaceId: 'room-floor', materialName: 'M_WoodFloor' }}
            atlasAssetId="atlas-floor"
            manifest={bakedManifest}
            fallbackMaterial={floorMaterial}
            geometry={<boxGeometry args={[6, 0.06, 6]} />}
            position={[0, -0.03, -0.5]}
            receiveShadow
            castShadow
          />
          <mesh position={[0, 3.03, -0.5]}>
            <boxGeometry args={[6, 0.06, 6]} />
            <meshStandardMaterial color="#f3efdf" roughness={0.9} />
          </mesh>
          <BakedRoomSurface
            surface={{ surfaceId: 'room-back-wall', materialName: 'M_CreamStucco' }}
            atlasAssetId="atlas-walls"
            manifest={bakedManifest}
            fallbackMaterial={wallMaterial}
            geometry={<boxGeometry args={[3.4, 3.1, 0.06]} />}
            position={[0.2, 1.5, -2.08]}
            castShadow
            receiveShadow
          />
          <mesh position={[1.38, 1.5, -0.6]} castShadow receiveShadow>
            <boxGeometry args={[0.06, 3.1, 4.2]} />
            <meshStandardMaterial map={stuccoTex} roughness={0.95} />
          </mesh>
          {/* Coastal window on the left wall */}
          <CoastalWindow />

          {/* Teak Executive Hardwood Desk (V01 section 4 transform) */}
          <group position={[0.05, 0, -0.85]} rotation={[0, -0.31, 0]}>
            <mesh position={[0, 0.745, 0]} receiveShadow castShadow>
              <boxGeometry args={[1.7, 0.05, 0.9]} />
              <meshStandardMaterial map={woodDeskTex} roughness={0.4} metalness={0.05} />
            </mesh>
            {[
              [-0.75, 0.36, -0.38],
              [-0.75, 0.36, 0.38],
              [0.75, 0.36, -0.38],
              [0.75, 0.36, 0.38]
            ].map(([x, y, z], i) => (
              <mesh key={i} position={[x as number, y as number, z as number]} castShadow receiveShadow>
                <boxGeometry args={[0.07, 0.72, 0.07]} />
                <meshStandardMaterial color="#2d1809" roughness={0.7} />
              </mesh>
            ))}
            <mesh position={[0, 0.38, -0.42]} castShadow receiveShadow>
              <boxGeometry args={[1.55, 0.6, 0.03]} />
              <meshStandardMaterial color="#3a2210" roughness={0.7} />
            </mesh>
          </group>

          {/* 15" Sony Trinitron CRT Monitor — center-left hero */}
          <DeskItem position={[-0.08, -0.78]} yaw={0.244}>
            <CRTMonitor onFocus={() => requestDesktop()} activeFloppy={activeFloppyBoot} assetManifest={assetManifest} />
          </DeskItem>

          {/* 486 DX2-66 PC Tower — floor-left under the window */}
          <FloorItem position={[-0.55, -0.85]} yaw={0.384}>
            <PCTower isFloppyActive={Boolean(animatingFloppy)} onPower={() => requestDesktop()} />
          </FloorItem>

          {/* Interactive 3.5" Floppy Disk Rack with Fly-in Animation — mid-right */}
          <DeskItem position={[0.3, -0.56]} yaw={0}>
            <FloppyDiskRack
              onSelectFloppy={handleSelectFloppy}
              animatingFloppyId={animatingFloppy?.id || null}
              animationProgress={animProgress}
            />
          </DeskItem>

          {/* HP DeskJet 500 printer — prints real printed events only */}
          <DeskItem position={[0.62, -0.92]} yaw={-0.489}>
            <LiveDeskJetPrinter
              lines={printerLines}
              alertText={printedAlertText}
              onInspect={() => {
                sound.playWin95Chime();
                requestDesktop('beszel');
              }}
            />
          </DeskItem>

          {/* Logitech TrackMan Marble Trackball */}
          <DeskItem position={[0.18, -0.48]} yaw={-0.14}>
            <TrackballMouse />
          </DeskItem>

          {/* Beige keyboard in front of the CRT base (new visible workstation cue) */}
          <DeskItem position={[0.02, -0.47]} yaw={0.03}>
            <Keyboard />
          </DeskItem>

          {/* Coiled peripheral lead on the desk near the floppy rack */}
          <DeskItem position={[0.28, -0.44]} yaw={0.2}>
            <DeskCableCoil />
          </DeskItem>

          {/* Reference book stack right of the CRT */}
          <DeskItem position={[0.3, -0.74]} yaw={-0.18}>
            <DeskBooks />
          </DeskItem>

          {/* Office chair pulled out to the left of the desk (seat silhouette) */}
          <FloorItem position={[-0.78, -0.15]} yaw={0.35}>
            <OfficeChair />
          </FloorItem>

          {/* Soft contact shadows on the teak surface ground the desk props.
              World-space so it is unaffected by the desk group's rotation. */}
          <ContactShadows position={[0.05, 0.752, -0.78]} opacity={0.42} scale={2.1} blur={2.2} far={0.7} resolution={256} color="#2d1809" />

          {/* Right-wall bookshelf */}
          <CornerBookshelf />

          {/* Tropical Props: Cassette, Sunglasses, Drink, Monstera */}
          <TropicalDeskProps />
        </ImportedRoom>
      </Canvas>

      {/* O04/O05 CRT-focus planar surface. Shown only when a hotspot asks for
          the desktop on a broad, motion-tolerant viewport: the pointer shield
          owns every pointer/keyboard event until the user deliberately enters
          or escapes. The interactive surface is the camera-registered 4:3
          frame over the CRT plane showing an authentic boot/desktop handoff —
          the original boot message for the already-selected hotspot app, one
          ENTER DESKTOP action and RETURN TO ROOM (no launcher menu, no
          type-to-boot prompt); a registration failure falls back to the
          legacy full-screen overlay. */}
      {crtFocus !== null && (
        <div
          className="crt-focus-layer"
          role="dialog"
          aria-modal="true"
          aria-label="BreezeOS CRT surface"
          onClick={handleBackdropClick}
        >
          <div className={registrationFailed ? 'crt-focus-overlay crt-focus-overlay--fallback' : 'crt-focus-overlay'}>
            <div className="crt-focus-screen">
              <div className="crt-focus-bootline">{bootMessage}</div>
              <div className="crt-focus-hint crt-focus-dim">ESC OR CLICK OUTSIDE THE SCREEN RETURNS TO THE ROOM</div>
              <div className="crt-focus-actions">
                <button type="button" className="crt-focus-return" onClick={(e) => { e.stopPropagation(); returnToRoom(); }}>
                  RETURN TO ROOM
                </button>
                <button
                  type="button"
                  className="crt-focus-enter"
                  onClick={(e) => { e.stopPropagation(); commitSurface(crtFocus.appId); }}
                >
                  ENTER DESKTOP
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};