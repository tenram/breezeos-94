// Desktop icon position model: clamp + persistence + drag contract.
// Pure functions only (no React/DOM), runnable under node --test.
// Mirrors windowState.ts / WindowProvider.tsx: dragging clamps into the usable
// viewport (above the taskbar) and the result is persisted like window bounds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ICON_SLOT,
  DEFAULT_ICON_POSITIONS,
  clampIconPosition,
  iconPosition,
  parseIconPrefs,
  serializeIconPrefs,
  type IconPrefsRecord,
} from '../src/runtime/windowState.ts';

const viewport = { width: 1440, height: 900 };
const usable = { width: 1440, height: 900 - 36 }; // TASKBAR_HEIGHT

test('clampIconPosition keeps an icon fully inside the usable viewport', () => {
  const p = clampIconPosition({ x: 200, y: 300 }, usable);
  assert.equal(p.x, 200);
  assert.equal(p.y, 300);
  // max = viewport minus slot, so the whole 80x136 icon stays on-screen
  assert.equal(usable.width - p.x, 1240);
  assert.equal(usable.height - p.y, 564);
});

test('clampIconPosition pushes negative and over-run positions back into bounds', () => {
  assert.deepEqual(clampIconPosition({ x: -50, y: -50 }, usable), { x: 0, y: 0 });
  assert.deepEqual(clampIconPosition({ x: 99999, y: 99999 }, usable), {
    x: usable.width - ICON_SLOT.width,
    y: usable.height - ICON_SLOT.height,
  });
  assert.deepEqual(clampIconPosition({ x: 1400, y: 800 }, usable), { x: 1360, y: 728 });
});

test('clampIconPosition never lets an icon reach the taskbar band', () => {
  // usable height already excludes the 36px taskbar; an icon at the max Y
  // leaves its full height visible above the taskbar.
  const p = clampIconPosition({ x: 0, y: 9999 }, usable);
  assert.ok(p.y + ICON_SLOT.height <= 864); // taskbar starts at 864 on 900px viewport
});

test('iconPosition falls back to defaults, honors saved prefs, and clamps saved values', () => {
  // no prefs -> default, clamped into usable viewport
  const def = iconPosition('studio', null, usable);
  assert.deepEqual(def, clampIconPosition(DEFAULT_ICON_POSITIONS.studio, usable));
  assert.ok(def.y + ICON_SLOT.height <= usable.height, 'default studio icon must be visible');

  // saved prefs win over defaults
  const prefs: IconPrefsRecord = { beszel: { x: 500, y: 200 } };
  assert.deepEqual(iconPosition('beszel', prefs, usable), { x: 500, y: 200 });

  // out-of-range saved prefs are clamped on restore
  const bad: IconPrefsRecord = { beszel: { x: -5, y: 99999 } };
  const restored = iconPosition('beszel', bad, usable);
  assert.deepEqual(restored, clampIconPosition(bad.beszel, usable));
  assert.equal(restored.x, 0);
  assert.equal(restored.y, usable.height - ICON_SLOT.height);

  // unknown app id -> generic default, clamped
  assert.deepEqual(iconPosition('nope', null, usable), { x: 16, y: 16 });
});

test('drag contract: a drag lands on clamp(start + delta) inside the viewport', () => {
  // The pointer handler computes target = origin + (client - start), then the
  // provider applies clampIconPosition. Assert the full contract for a drag
  // that runs off the right/bottom edge.
  const origin = { x: 120, y: 300 };
  const delta = { x: 5000, y: 5000 };
  const landed = clampIconPosition({ x: origin.x + delta.x, y: origin.y + delta.y }, usable);
  assert.equal(landed.x, usable.width - ICON_SLOT.width);
  assert.equal(landed.y, usable.height - ICON_SLOT.height);
  assert.ok(landed.x + ICON_SLOT.width <= usable.width);
  assert.ok(landed.y + ICON_SLOT.height <= usable.height);

  // a drag that stays inside keeps the exact offset (no drift)
  const inside = clampIconPosition({ x: origin.x + 60, y: origin.y + 40 }, usable);
  assert.deepEqual(inside, { x: 180, y: 340 });
});

test('parseIconPrefs rejects malformed input and accepts valid {x,y} points', () => {
  assert.deepEqual(parseIconPrefs(null), {});
  assert.deepEqual(parseIconPrefs('not json'), {});
  assert.deepEqual(parseIconPrefs('[1,2,3]'), {});
  assert.deepEqual(parseIconPrefs(JSON.stringify({ beszel: { x: 'nope' } })), {});
  assert.deepEqual(parseIconPrefs(JSON.stringify({ beszel: { x: 1 } })), {});
  const parsed = parseIconPrefs(JSON.stringify({ beszel: { x: 41, y: 42 } }));
  assert.deepEqual(parsed.beszel, { x: 41, y: 42 });
});

test('serializeIconPrefs round-trips through parseIconPrefs (persistence contract)', () => {
  const dragged: Record<string, { x: number; y: number }> = {
    beszel: { x: 340, y: 220 },
    winamp: { x: 120, y: 173 },
  };
  const json = JSON.stringify(serializeIconPrefs(dragged));
  const parsed = parseIconPrefs(json);
  assert.deepEqual(parsed, dragged);
});
