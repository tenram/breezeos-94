// Visual-reset slice: shared CRT screen canvas texture.
//
// The single source of the procedural CRT screen texture used by BOTH room
// layers: the procedural CRTMonitor (fallback) and the imported GLB's
// CRT_Screen_ConvexGlass (primary). One deterministic late-1990s phosphor boot
// screen — no fake desktop preview, no visualizer bars, no launcher menu.
import * as THREE from 'three';
import { crtScreenText } from '../../runtime/crtSurface';

export function createCrtScreenTexture(activeFloppy?: string | null): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const { title, status, hint } = crtScreenText(activeFloppy, {});
    ctx.fillStyle = '#020302';
    ctx.fillRect(0, 0, 640, 480);

    // Phosphor boot wordmark
    ctx.fillStyle = '#33ff33';
    ctx.font = 'bold 54px monospace';
    ctx.textAlign = 'center';
    ctx.shadowColor = '#22ff55';
    ctx.shadowBlur = 16;
    ctx.fillText(title, 320, 200);
    ctx.shadowBlur = 0;

    // Boot status line
    ctx.fillStyle = '#9f9';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(status, 320, 265);

    // One-step enter hint
    ctx.fillStyle = '#6a6';
    ctx.font = '13px monospace';
    ctx.fillText(hint, 320, 330);

    // Subtle scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 0; y < 480; y += 3) {
      ctx.fillRect(0, y, 640, 1.2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}