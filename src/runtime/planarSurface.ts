// R02 s12 / SPEC-V02-A05 §4 planar interactive surface contract: the
// camera-registration math that maps the 4:3 CRT plane onto a fixed 1024x768
// logical viewport (A05 TC-A05-01/02, F02O items 3-4). The focused CRT surface
// is an authentic boot/desktop handoff (boot message + ENTER DESKTOP / RETURN
// TO ROOM), not a launcher menu. Pure data and math only: no THREE and no DOM,
// so the contract stays deterministic under node --test.

export const LOGICAL_VIEWPORT_W = 1024; // A05 s4 fixed logical viewport
export const LOGICAL_VIEWPORT_H = 768;
export const LOGICAL_VIEWPORT: readonly [number, number] = [LOGICAL_VIEWPORT_W, LOGICAL_VIEWPORT_H];

const HALF_CIRCLE_DEG = 180;

// A05 s4 sensor registration: the camera distance at which a head-on plane of
// the given world height projects to exactly LOGICAL_VIEWPORT_H pixels on a
// viewport of the supplied height, for a perspective camera of fovDeg.
export function focusDistanceForLogicalViewport(planeWorldHeight: number, viewportHeightPx: number, fovDeg: number): number {
  const halfFovTan = Math.tan((fovDeg * Math.PI) / HALF_CIRCLE_DEG / 2);
  return (planeWorldHeight * viewportHeightPx) / (2 * LOGICAL_VIEWPORT_H * halfFovTan);
}

// Projected pixel size of an axis-aligned world plane seen head-on at `distance`
// (zero trapezoidal distortion, A05 TC-A05-02). With the plane at 4:3 and the
// camera at focusDistanceForLogicalViewport this re-projects the logical frame.
export function projectedPlanePixels(
  planeWorldWidth: number,
  planeWorldHeight: number,
  distance: number,
  fovDeg: number,
  viewportWidthPx: number,
  viewportHeightPx: number
): { width: number; height: number } {
  const halfFovTan = Math.tan((fovDeg * Math.PI) / HALF_CIRCLE_DEG / 2);
  const pxPerMeter = viewportHeightPx / (2 * distance * halfFovTan);
  return { width: planeWorldWidth * pxPerMeter, height: planeWorldHeight * pxPerMeter };
}

export interface PlaneFrame {
  origin: readonly [number, number, number];
  normal: readonly [number, number, number];
}

// The camera pose registered to the plane: eye sits on the plane normal at the
// distance that re-projects the plane onto the logical 1024x768 viewport; the
// look-at target is the plane origin (A05 §4 "Coordinate Registration").
export function focusPoseForPlane(
  frame: PlaneFrame,
  planeWorldHeight: number,
  viewportHeightPx: number,
  fovDeg: number
): { position: [number, number, number]; target: [number, number, number]; fov: number } {
  const distance = focusDistanceForLogicalViewport(planeWorldHeight, viewportHeightPx, fovDeg);
  const normalLength = Math.hypot(frame.normal[0], frame.normal[1], frame.normal[2]);
  const position: [number, number, number] = [
    frame.origin[0] + (frame.normal[0] / normalLength) * distance,
    frame.origin[1] + (frame.normal[1] / normalLength) * distance,
    frame.origin[2] + (frame.normal[2] / normalLength) * distance,
  ];
  return { position, target: [...frame.origin] as [number, number, number], fov: fovDeg };
}