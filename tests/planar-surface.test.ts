// R02 s12 CRT planar-surface contract tests (SPEC-V02-A05 §4, §5; Master-Plan
// F02O). Pure data and math only: no THREE, no DOM, runnable under node --test.
//
// The CRT-focus handoff must expose a camera-registered planar surface that
// maps to the fixed 1024x768 logical viewport (never a full-viewport overlay
// substitute). The focused surface itself is an authentic boot/desktop handoff
// (boot message + ENTER DESKTOP / RETURN TO ROOM), not a launcher menu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  focusDistanceForLogicalViewport,
  focusPoseForPlane,
  LOGICAL_VIEWPORT,
  LOGICAL_VIEWPORT_H,
  LOGICAL_VIEWPORT_W,
  projectedPlanePixels,
} from '../src/runtime/planarSurface.ts';

test('logical viewport is the fixed 1024x768 A05 frame', () => {
  assert.equal(LOGICAL_VIEWPORT_W, 1024);
  assert.equal(LOGICAL_VIEWPORT_H, 768);
  assert.deepEqual(LOGICAL_VIEWPORT, [1024, 768]);
  assert.equal(LOGICAL_VIEWPORT_W / LOGICAL_VIEWPORT_H, 4 / 3);
});

test('focus distance maps the 4:3 plane to the exact logical viewport pixels', () => {
  const planeWorldHeight = 0.27;
  const viewportHeight = 900;
  const fovDeg = 34;
  const distance = focusDistanceForLogicalViewport(planeWorldHeight, viewportHeight, fovDeg);
  assert.ok(Number.isFinite(distance) && distance > 0);
  const rect = projectedPlanePixels(0.36, planeWorldHeight, distance, fovDeg, 1440, viewportHeight);
  assert.ok(Math.abs(rect.height - LOGICAL_VIEWPORT_H) <= 0.5, `projected height ${rect.height}`);
  assert.ok(Math.abs(rect.width - LOGICAL_VIEWPORT_W) <= 0.5, `projected width ${rect.width}`);
});

test('focus pose sits on the plane normal and re-projects the same logical frame', () => {
  const frame = {
    origin: [-0.04, 1.0, -0.62] as [number, number, number],
    normal: [0.2417, 0, 0.97] as [number, number, number],
  };
  const fovDeg = 34;
  const viewport = 900;
  const pose = focusPoseForPlane(frame, 0.27, viewport, fovDeg);
  assert.equal(pose.fov, fovDeg);
  assert.deepEqual(pose.target, frame.origin);

  const d: [number, number, number] = [
    pose.position[0] - frame.origin[0],
    pose.position[1] - frame.origin[1],
    pose.position[2] - frame.origin[2],
  ];
  const dLen = Math.hypot(...d);
  const nLen = Math.hypot(...frame.normal);
  const cosAngle = (d[0] * frame.normal[0] + d[1] * frame.normal[1] + d[2] * frame.normal[2]) / (dLen * nLen);
  assert.ok(Math.abs(cosAngle - 1) <= 1e-9, `eye-target vs normal cos ${cosAngle}`);
  assert.ok(
    Math.abs(dLen - focusDistanceForLogicalViewport(0.27, viewport, fovDeg)) <= 1e-9,
    'pose distance matches the logical-viewport distance'
  );
});