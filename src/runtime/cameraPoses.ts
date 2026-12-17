// A05 camera & motion policy. Pure decision rules and pose data only: no
// THREE, no DOM, runnable under node --test. Poses and base flight math stay
// owned by crtFocus.ts (single source of truth); this module composes them
// into the handoff policy RoomScene executes.

import {
  CAMERA_POSES,
  CRT_FOCUS_RETURN_MIN_MS,
  CRT_FOCUS_TRANSITION_MS,
  interruptReturnMs,
  shouldShowCrtFocus,
  type PoseId,
} from './crtFocus.ts';

export { CAMERA_POSES };

export type { PoseId };

export const RETURN_TO_OVERVIEW_POSE: PoseId = 'POSE_OVERVIEW';

export type DesktopHandoffMode = 'flight' | 'direct';

// Safe fallback decision (SPEC-V02-A05 §8, contract rule 14): the camera
// flight plus planar handoff overlay is only offered on broad, motion-tolerant
// viewports. Narrow screens and reduced-motion users get the clearly
// identified direct desktop view, unchanged.
export function resolveDesktopHandoff(prefersReducedMotion: boolean, viewportWidth: number): DesktopHandoffMode {
  return shouldShowCrtFocus(prefersReducedMotion, viewportWidth) ? 'flight' : 'direct';
}

// Reduced-motion cut behavior (SPEC-V02-A05 §8 Mode A): any camera transition
// collapses to an instant snap (0ms) when the user requests reduced motion.
// The rig applies this to every scheduled flight, so a pose change under
// reduced motion never animates.
export function transitionMsUnderMotionPolicy(prefersReducedMotion: boolean, standardMs: number): number {
  return prefersReducedMotion ? 0 : standardMs;
}

// Interruptible return target (SPEC-V02-A05 §6): ESC mid-inbound-flight
// retargets straight back to POSE_OVERVIEW, scaling the standard duration by
// the remaining path fraction, floored at the 250ms minimum.
export function interruptReturnPlan(
  standardMs: number,
  fullDistance: number,
  remainingDistance: number
): { pose: PoseId; durationMs: number } {
  return {
    pose: RETURN_TO_OVERVIEW_POSE,
    durationMs: interruptReturnMs(standardMs, fullDistance, remainingDistance),
  };
}

// Re-exported for the rig's flight duration math (A05 §6 slerp/ease contract).
export { CRT_FOCUS_RETURN_MIN_MS, CRT_FOCUS_TRANSITION_MS };