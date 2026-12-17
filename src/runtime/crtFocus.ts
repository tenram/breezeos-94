// O04/O05: CRT-to-desktop handoff policy (Contract-Specification.md section 12).
// Pure decision rules, no React and no DOM at module scope, so the room's
// routing stays deterministic and runnable under node --test.

export const NARROW_BREAKPOINT = 768;

// The CRT-focus overlay is the deliberate-activation handoff. Users who prefer
// reduced motion, or who are on a narrow screen, skip the overlay and receive
// the clearly identified direct desktop view (contract rule 14).
export function shouldShowCrtFocus(prefersReducedMotion: boolean, viewportWidth: number): boolean {
  return !prefersReducedMotion && viewportWidth >= NARROW_BREAKPOINT;
}

// Overlay boot title for a requested application, or null for the generic
// desktop entry. Known labels win; unknown ids fall back to their uppercase id.
export function crtFocusLabel(appId: string | null | undefined, labels: Record<string, string>): string | null {
  if (!appId) return null;
  return labels[appId] ?? appId.toUpperCase();
}

// The boot message the focused CRT surface preserves (product feedback: the
// focused CRT is an authentic boot/desktop handoff, not a launcher). It shows
// the already-selected hotspot app — the pending commit target — or the plain
// desktop entry. Never a launcher menu or a type-to-boot prompt.
export function crtBootMessage(appId: string | null | undefined, labels: Record<string, string>): string {
  const label = crtFocusLabel(appId, labels);
  return label ? `► BOOTING ${label} ◄` : '► BREEZEOS DESKTOP ◄';
}

// ---------------------------------------------------------------------------
// A05 camera poses and transition contract. Pure data and math only, no THREE
// and no DOM, so the rig stays deterministic and runnable under node --test.
// ---------------------------------------------------------------------------

export type PoseId = 'POSE_OVERVIEW' | 'POSE_CRT_FOCUS';

export interface CameraPoseSpec {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

// Calibrated to the imported GLB room's world coordinates (the primary layer;
// `breezeos94_phase1.glb` exports its own CAM_OVERVIEW, and render_overview.png
// is that camera's Blender render). POSE_OVERVIEW restates that camera so a
// completed return always restores the reference framing of the room and the
// workstation — from the front-left, above the desk, no chair blocking the
// close-up. POSE_CRT_FOCUS is the nominal CRT-focus pose (eye along the CRT
// screen normal at the distance that re-projects the 4:3 plane onto the
// 1024x768 logical viewport for a 900px-tall viewport). The room rig replaces
// this nominal with the exact pose resolved from the live CRT_Planar_Surface
// mesh each flight; the nominal stays as the registration-failure fallback.
export const CAMERA_POSES: Record<PoseId, CameraPoseSpec> = {
  POSE_OVERVIEW: { position: [-1.45, 1.55, 1.85], target: [0.0, 0.86, -0.18], fov: 35.1 },
  POSE_CRT_FOCUS: { position: [0.085, 1.0, -0.118], target: [-0.04, 1.0, -0.62], fov: 34 },
};

export const CRT_FOCUS_TRANSITION_MS = 720; // A05 OVERVIEW <-> CRT-FOCUS
export const CRT_FOCUS_RETURN_MIN_MS = 250; // A05 interrupt floor
export const CRT_FOCUS_ELEVATION_M = 0.065; // A05 h_clearance arch
export const CRT_FOCUS_BEZIER: [number, number, number, number] = [0.22, 1.0, 0.36, 1.0];

// Sample a cubic-bezier easing curve (monotonic when x-handles are in [0,1]).
// Endpoints are exact so a completed flight always snaps to the target pose.
export function sampleCubicBezier([x1, y1, x2, y2]: [number, number, number, number], t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const u = solveBezierX(x1, x2, t);
  const mt = 1 - u;
  return 3 * mt * mt * u * y1 + 3 * mt * u * u * y2 + u * u * u;
}

function solveBezierX(x1: number, x2: number, t: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const u = (lo + hi) / 2;
    const mt = 1 - u;
    const x = 3 * mt * mt * u * x1 + 3 * mt * u * u * x2 + u * u * u;
    if (x < t) lo = u;
    else hi = u;
  }
  return (lo + hi) / 2;
}

// A05 section 6 interrupt return: scale the standard duration by the remaining
// path fraction, floored at the 250ms minimum to avoid an under-240ms snap.
export function interruptReturnMs(stdMs: number, fullDistance: number, remainingDistance: number): number {
  if (fullDistance <= 0) return CRT_FOCUS_RETURN_MIN_MS;
  return Math.max(CRT_FOCUS_RETURN_MIN_MS, Math.round(stdMs * (remainingDistance / fullDistance)));
}