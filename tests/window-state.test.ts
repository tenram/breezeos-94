import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APP_REGISTRY, DEFAULT_OPEN, appById } from '../src/runtime/registry.ts';
import {
  closeWindow,
  createInitialWindows,
  defaultBounds,
  focusWindow,
  minimizeWindow,
  moveWindow,
  openWindow,
  parsePrefs,
  renderedBounds,
  resizeWindow,
  restoreWindow,
  serializePrefs,
  toggleMaximize,
  type WindowsState,
  type WindowPrefsRecord,
} from '../src/runtime/windowState.ts';

const viewport = { width: 1440, height: 900 };
const policy = (id: string) => appById(id)!.window;

function initialState(prefs: WindowPrefsRecord | null = null): WindowsState {
  return createInitialWindows(APP_REGISTRY, prefs, viewport, DEFAULT_OPEN);
}

test('registry: ids are unique, policies are valid, and only Spotify is verified', () => {
  const ids = APP_REGISTRY.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, 8);
  for (const app of APP_REGISTRY) {
    assert.ok(app.window.defaultWidth >= app.window.minWidth);
    assert.ok(app.window.defaultHeight >= app.window.minHeight);
    assert.ok(app.window.minWidth > 0 && app.window.minHeight > 0);
    if (app.nativeUrl) assert.match(app.nativeUrl, /^https:\/\//);
  }
  for (const app of APP_REGISTRY) {
    if (app.id === 'winamp') {
      assert.equal(app.integrationSource, 'verified');
      assert.ok(app.capabilities.includes('spotify.playback'));
      assert.equal(app.integrationClass, 'verified-action');
    } else {
      assert.equal(app.integrationSource, 'fixture', `${app.id} must stay a labeled fixture`);
      assert.equal(app.capabilities.length, 0, `${app.id} claims no verified capability`);
    }
  }
});

test('initial desktop opens only DEFAULT_OPEN apps in normal mode at safe bounds', () => {
  const state = initialState();
  assert.deepEqual(state.instances.map((i) => i.appId), [...DEFAULT_OPEN]);
  for (const inst of state.instances) {
    assert.equal(inst.mode, 'normal');
    assert.ok(inst.bounds);
    assert.equal(inst.restoreBounds, null);
  }
  assert.equal(state.activeId, 'winamp'); // winamp opens last, stays front-most
  assert.deepEqual(state.instances.find((i) => i.appId === 'beszel')!.bounds, { x: 30, y: 40, width: 680, height: 440 });
  assert.equal(state.instances.find((i) => i.appId === 'winamp')!.z, state.instances.find((i) => i.appId === 'beszel')!.z + 1);
});

test('initial desktop applies saved safe bounds and clamps them to the viewport', () => {
  const state = createInitialWindows(
    APP_REGISTRY,
    { beszel: { mode: 'normal', bounds: { x: 99999, y: 99999, width: 680, height: 440 }, restoreBounds: null } },
    viewport,
    DEFAULT_OPEN,
  );
  const beszel = state.instances.find((i) => i.appId === 'beszel')!;
  assert.equal(beszel.bounds!.x, 1376); // 1440 - MIN_EDGE_VISIBLE
  assert.equal(beszel.bounds!.y, 836); // 900 - MIN_EDGE_VISIBLE
  assert.equal(beszel.mode, 'normal');
});

test('open creates an instance at policy defaults and reopening never duplicates', () => {
  const state = openWindow(initialState(), 'terminal', APP_REGISTRY, null, viewport);
  assert.deepEqual(state.instances.map((i) => i.appId), [...DEFAULT_OPEN, 'terminal']);
  assert.equal(state.activeId, 'terminal');
  const terminal = state.instances.find((i) => i.appId === 'terminal')!;
  assert.deepEqual(terminal.bounds, defaultBounds(appById('terminal')!, viewport));

  const reopened = openWindow(state, 'terminal', APP_REGISTRY, null, viewport);
  assert.equal(reopened.instances.filter((i) => i.appId === 'terminal').length, 1);
  assert.equal(reopened.nextZ, state.nextZ + 1);
});

test('open applies saved prefs bounds and clamps to min size and viewport', () => {
  const prefs: WindowPrefsRecord = {
    terminal: { mode: 'normal', bounds: { x: 10, y: 10, width: 2000, height: 900 }, restoreBounds: null },
  };
  const state = openWindow(initialState(), 'terminal', APP_REGISTRY, prefs, viewport);
  const terminal = state.instances.find((i) => i.appId === 'terminal')!;
  assert.deepEqual(terminal.bounds, { x: 10, y: 10, width: 1430, height: 890 });
});

test('close discards window state but activeId falls back to the top remaining window', () => {
  let state = initialState();
  state = openWindow(state, 'copyparty', APP_REGISTRY, null, viewport);
  assert.equal(state.activeId, 'copyparty');
  state = closeWindow(state, 'copyparty');
  assert.equal(state.instances.some((i) => i.appId === 'copyparty'), false);
  assert.equal(state.activeId, 'winamp');
});

test('minimize hides, restore returns to normal without losing bounds', () => {
  let state = initialState();
  const before = state.instances.find((i) => i.appId === 'beszel')!;
  state = minimizeWindow(state, 'beszel');
  assert.equal(state.instances.find((i) => i.appId === 'beszel')!.mode, 'minimized');
  state = restoreWindow(state, 'beszel');
  const after = state.instances.find((i) => i.appId === 'beszel')!;
  assert.equal(after.mode, 'normal');
  assert.deepEqual(after.bounds, before.bounds);
  assert.equal(state.activeId, 'beszel');
});

test('maximize fills the viewport, retains restoreBounds, and never restores maximized', () => {
  let state = initialState();
  state = toggleMaximize(state, 'beszel', viewport, policy('beszel'));
  let beszel = state.instances.find((i) => i.appId === 'beszel')!;
  assert.equal(beszel.mode, 'maximized');
  assert.equal(beszel.bounds, null);
  assert.deepEqual(beszel.restoreBounds, { x: 30, y: 40, width: 680, height: 440 });
  assert.deepEqual(renderedBounds(beszel, viewport), { x: 0, y: 0, width: 1440, height: 900 });

  state = toggleMaximize(state, 'beszel', viewport, policy('beszel'));
  beszel = state.instances.find((i) => i.appId === 'beszel')!;
  assert.equal(beszel.mode, 'normal');
  assert.deepEqual(beszel.bounds, { x: 30, y: 40, width: 680, height: 440 });
  assert.equal(beszel.restoreBounds, null);
});

test('restore from maximized returns to the pre-maximize bounds', () => {
  let state = initialState();
  state = toggleMaximize(state, 'beszel', viewport, policy('beszel'));
  state = restoreWindow(state, 'beszel');
  const beszel = state.instances.find((i) => i.appId === 'beszel')!;
  assert.equal(beszel.mode, 'normal');
  assert.deepEqual(beszel.bounds, { x: 30, y: 40, width: 680, height: 440 });
});

test('focus brings a window to the top and unminimizes it', () => {
  let state = initialState();
  state = openWindow(state, 'immich', APP_REGISTRY, null, viewport);
  const topBefore = Math.max(...state.instances.map((i) => i.z));
  state = focusWindow(state, 'beszel');
  const beszel = state.instances.find((i) => i.appId === 'beszel')!;
  assert.equal(beszel.z, topBefore + 1);
  assert.equal(state.activeId, 'beszel');
});

test('move clamps the window into the usable viewport', () => {
  const state = moveWindow(initialState(), 'beszel', -50, 5000, viewport, policy('beszel'));
  const beszel = state.instances.find((i) => i.appId === 'beszel')!;
  assert.deepEqual(beszel.bounds, { x: 0, y: 836, width: 680, height: 440 });
});

test('resize respects min size and viewport edges', () => {
  let state = initialState();
  state = resizeWindow(state, 'beszel', 5000, 5000, viewport, policy('beszel'));
  let beszel = state.instances.find((i) => i.appId === 'beszel')!;
  assert.deepEqual(beszel.bounds, { x: 30, y: 40, width: 1410, height: 860 });

  state = moveWindow(state, 'beszel', 1400, 40, viewport, policy('beszel'));
  state = resizeWindow(state, 'beszel', 2000, 900, viewport, policy('beszel'));
  beszel = state.instances.find((i) => i.appId === 'beszel')!;
  assert.equal(beszel.bounds!.width, 400); // min width, not below viewport edge
});

test('resize is ignored for non-resizable windows', () => {
  const state = resizeWindow(initialState(), 'winamp', 900, 900, viewport, policy('winamp'));
  const winamp = state.instances.find((i) => i.appId === 'winamp')!;
  assert.deepEqual(winamp.bounds, defaultBounds(appById('winamp')!, viewport));
});

test('safe prefs never persist maximized or minimized state', () => {
  let state = initialState();
  state = toggleMaximize(state, 'beszel', viewport, policy('beszel'));
  state = minimizeWindow(state, 'winamp');
  const prefs = serializePrefs(state);
  assert.equal(prefs['beszel'], undefined); // maximized has no persisted bounds
  assert.equal(prefs['winamp'], undefined); // minimized is not persisted
  assert.deepEqual(prefs['copyparty'], undefined);
});

test('parsePrefs rejects malformed input and validates shapes', () => {
  assert.deepEqual(parsePrefs(null), {});
  assert.deepEqual(parsePrefs('not json'), {});
  assert.deepEqual(parsePrefs('[1,2,3]'), {});
  const parsed = parsePrefs(JSON.stringify({ beszel: { mode: 'normal', bounds: { x: 1, y: 2, width: 3, height: 4 }, restoreBounds: null } }));
  assert.deepEqual(parsed.beszel!.bounds, { x: 1, y: 2, width: 3, height: 4 });
  const bad = parsePrefs(JSON.stringify({ beszel: { mode: 'maximized', bounds: { x: 'nope' } } }));
  assert.equal(bad.beszel!.bounds, null);
});