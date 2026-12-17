// A05 camera & motion policy tests (SPEC-V02-A05 §3, §5, §6, §8, §10).
// Pure decision rules only: no THREE, no DOM, runnable under node --test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_POSES,
  CRT_FOCUS_RETURN_MIN_MS,
  CRT_FOCUS_TRANSITION_MS,
  interruptReturnPlan,
  resolveDesktopHandoff,
  transitionMsUnderMotionPolicy,
} from '../src/runtime/cameraPoses.ts';

test('named POSE_OVERVIEW and POSE_CRT_FOCUS poses are finite, distinct and focus the display', () => {
  const overview = CAMERA_POSES.POSE_OVERVIEW;
  const focus = CAMERA_POSES.POSE_CRT_FOCUS;
  for (const pose of [overview, focus]) {
    assert.ok(pose.position.every((v) => Number.isFinite(v)));
    assert.ok(pose.target.every((v) => Number.isFinite(v)));
    assert.ok(pose.fov > 0 && pose.fov < 120);
  }
  assert.notDeepEqual(overview.position, focus.position);
  assert.ok(overview.fov > focus.fov, 'focus pose narrows the vertical FOV');
  const distTo = (p: [number, number, number]) => Math.hypot(p[0] - focus.target[0], p[1] - focus.target[1], p[2] - focus.target[2]);
  assert.ok(distTo(focus.position) < distTo(overview.position), 'focus eye sits closer to the display');
});


test('reduced motion collapses the camera transition to an instant cut (SPEC-V02-A05 §8 Mode A)', () => {
  assert.equal(transitionMsUnderMotionPolicy(true, CRT_FOCUS_TRANSITION_MS), 0);
  assert.equal(transitionMsUnderMotionPolicy(false, CRT_FOCUS_TRANSITION_MS), CRT_FOCUS_TRANSITION_MS);
  assert.equal(transitionMsUnderMotionPolicy(true, 0), 0);
});

test('interruptible return re-targets OVERVIEW and scales duration by remaining path', () => {
  const full = 1;
  const planFull = interruptReturnPlan(CRT_FOCUS_TRANSITION_MS, full, 1);
  assert.equal(planFull.pose, 'POSE_OVERVIEW');
  assert.equal(planFull.durationMs, CRT_FOCUS_TRANSITION_MS);
  const planHalf = interruptReturnPlan(CRT_FOCUS_TRANSITION_MS, full, 0.5);
  assert.equal(planHalf.pose, 'POSE_OVERVIEW');
  assert.equal(planHalf.durationMs, 360);
  const planNearEscape = interruptReturnPlan(CRT_FOCUS_TRANSITION_MS, full, 0.02);
  assert.equal(planNearEscape.pose, 'POSE_OVERVIEW');
  assert.equal(planNearEscape.durationMs, CRT_FOCUS_RETURN_MIN_MS);
  assert.equal(interruptReturnPlan(CRT_FOCUS_TRANSITION_MS, 0, 0.4).durationMs, CRT_FOCUS_RETURN_MIN_MS);
});

test('safe fallback decision resolves flight only on broad, motion-tolerant viewports', () => {
  assert.equal(resolveDesktopHandoff(false, 1440), 'flight');
  assert.equal(resolveDesktopHandoff(false, 768), 'flight');
  assert.equal(resolveDesktopHandoff(true, 1440), 'direct');
  assert.equal(resolveDesktopHandoff(false, 767), 'direct');
});