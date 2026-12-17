import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_POSES,
  crtBootMessage,
  CRT_FOCUS_RETURN_MIN_MS,
  CRT_FOCUS_TRANSITION_MS,
  crtFocusLabel,
  interruptReturnMs,
  NARROW_BREAKPOINT,
  sampleCubicBezier,
  shouldShowCrtFocus,
} from '../src/runtime/crtFocus.ts';

test('CRT-focus overlay is skipped for reduced-motion and narrow screens', () => {
  assert.equal(shouldShowCrtFocus(false, 1440), true);
  assert.equal(shouldShowCrtFocus(true, 1440), false);
  assert.equal(shouldShowCrtFocus(false, 767), false);
  assert.equal(shouldShowCrtFocus(false, NARROW_BREAKPOINT), true);
});

test('overlay label derives from known names or uppercased app id, null for plain entry', () => {
  const labels = { beszel: 'BESZEL', copyparty: 'STORAGE' };
  assert.equal(crtFocusLabel('beszel', labels), 'BESZEL');
  assert.equal(crtFocusLabel('copyparty', labels), 'STORAGE');
  assert.equal(crtFocusLabel('immich', labels), 'IMMICH');
  assert.equal(crtFocusLabel(null, labels), null);
  assert.equal(crtFocusLabel(undefined, labels), null);
});

test('CRT focus boot message preserves the pending hotspot app or the plain desktop entry', () => {
  const labels = { beszel: 'BESZEL', copyparty: 'STORAGE' };
  assert.equal(crtBootMessage('beszel', labels), '► BOOTING BESZEL ◄');
  assert.equal(crtBootMessage('copyparty', labels), '► BOOTING STORAGE ◄');
  assert.equal(crtBootMessage('immich', labels), '► BOOTING IMMICH ◄');
  assert.equal(crtBootMessage(null, labels), '► BREEZEOS DESKTOP ◄');
  assert.equal(crtBootMessage(undefined, labels), '► BREEZEOS DESKTOP ◄');
});

test('named camera poses are distinct, finite and keep focus closer to the CRT', () => {
  const overview = CAMERA_POSES.POSE_OVERVIEW;
  const focus = CAMERA_POSES.POSE_CRT_FOCUS;
  for (const pose of [overview, focus]) {
    assert.ok(pose.position.every(Number.isFinite));
    assert.ok(pose.target.every(Number.isFinite));
    assert.ok(pose.fov > 0 && pose.fov < 120);
  }
  assert.notDeepEqual(overview.position, focus.position);
  assert.ok(overview.fov > focus.fov, 'focus pose narrows the vertical FOV');
  const focusDistance = Math.hypot(
    focus.position[0] - focus.target[0],
    focus.position[1] - focus.target[1],
    focus.position[2] - focus.target[2]
  );
  const overviewDistance = Math.hypot(
    overview.position[0] - focus.target[0],
    overview.position[1] - focus.target[1],
    overview.position[2] - focus.target[2]
  );
  assert.ok(focusDistance < overviewDistance, 'focus eye sits closer to the display');
});

test('cubic bezier ease anchors endpoints and stays monotonic over the CCD curve', () => {
  const curve = [0.22, 1.0, 0.36, 1.0];
  assert.ok(Math.abs(sampleCubicBezier(curve, 0)) < 1e-9);
  assert.ok(Math.abs(sampleCubicBezier(curve, 1) - 1) < 1e-9);
  let prev = -1;
  for (let i = 0; i <= 20; i++) {
    const v = sampleCubicBezier(curve, i / 20);
    assert.ok(v >= prev - 1e-12, `monotonicity at ${i / 20}`);
    prev = v;
  }
});

test('interrupt return duration scales by remaining path and floors at 250ms', () => {
  const full = 1;
  assert.equal(interruptReturnMs(CRT_FOCUS_TRANSITION_MS, full, 1), CRT_FOCUS_TRANSITION_MS);
  assert.equal(interruptReturnMs(CRT_FOCUS_TRANSITION_MS, full, 0.5), 360);
  assert.equal(interruptReturnMs(CRT_FOCUS_TRANSITION_MS, full, 0.05), CRT_FOCUS_RETURN_MIN_MS);
  assert.equal(interruptReturnMs(720, 0, 0.4), CRT_FOCUS_RETURN_MIN_MS);
});