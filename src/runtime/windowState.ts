// O01: pure window-state model and reducer (Contract-Specification.md section 4).
// No React, no DOM access at module scope: fully runnable under node --test.
// The provider in WindowProvider.tsx owns React state; every mutation funnels
// through these functions so behavior is deterministic and testable.

import type { AppRegistryEntry, WindowPolicy } from './registry.ts';

export type Rect = { x: number; y: number; width: number; height: number };
export type WindowMode = 'normal' | 'maximized' | 'minimized';
export type Viewport = { width: number; height: number };

// Desktop icon geometry. Position is the icon's top-left corner; the whole
// slot (tile + wrapped label) must stay inside the usable viewport.
export type Point = { x: number; y: number };
export type IconPrefsRecord = Record<string, Point>;

// Matches the legacy grid: w-20 (80px) tiles, and the tallest measured label
// wrap (132.75px) rounded up so an icon never clips its label at the bottom.
export const ICON_SLOT = { width: 80, height: 136 };
// Default layout mirrors the original left-column grid order (ICON_ORDER).
export const DEFAULT_ICON_POSITIONS: Record<string, Point> = {
  beszel: { x: 16, y: 16 },
  compass: { x: 16, y: 173 },
  copyparty: { x: 16, y: 330 },
  immich: { x: 16, y: 486 },
  munder: { x: 16, y: 643 },
  studio: { x: 16, y: 800 },
  terminal: { x: 120, y: 16 },
  winamp: { x: 120, y: 173 },
};

// Clamp so the full icon slot stays within the usable viewport (already
// excludes the taskbar), keeping icons visible and clear of the taskbar.
export function clampIconPosition(pos: Point, viewport: Viewport): Point {
  const maxX = Math.max(0, viewport.width - ICON_SLOT.width);
  const maxY = Math.max(0, viewport.height - ICON_SLOT.height);
  return {
    x: Math.min(Math.max(0, pos.x), maxX),
    y: Math.min(Math.max(0, pos.y), maxY),
  };
}

// Resolve an icon's rendered position: saved preference wins, otherwise the
// layout default; always clamped into the usable viewport on restore.
export function iconPosition(id: string, prefs: IconPrefsRecord | null, viewport: Viewport): Point {
  const source = prefs?.[id] ?? DEFAULT_ICON_POSITIONS[id] ?? { x: 16, y: 16 };
  return clampIconPosition(source, viewport);
}

// Persist only numeric {x,y} positions (never credentials or content).
export function serializeIconPrefs(positions: Record<string, Point>): IconPrefsRecord {
  const record: IconPrefsRecord = {};
  for (const [id, pos] of Object.entries(positions)) {
    if (typeof pos?.x === 'number' && typeof pos?.y === 'number') {
      record[id] = { x: pos.x, y: pos.y };
    }
  }
  return record;
}

export function parseIconPrefs(json: string | null): IconPrefsRecord {
  if (!json) return {};
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const record: IconPrefsRecord = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      const pos = value as { x?: unknown; y?: unknown } | null;
      if (!pos || typeof pos !== 'object') continue;
      if (typeof pos.x !== 'number' || !Number.isFinite(pos.x)) continue;
      if (typeof pos.y !== 'number' || !Number.isFinite(pos.y)) continue;
      record[id] = { x: pos.x, y: pos.y };
    }
    return record;
  } catch {
    return {};
  }
}

export type WindowInstance = {
  instanceId: string;            // unique per open window (one instance per app in this runtime)
  appId: string;
  mode: WindowMode;
  bounds: Rect | null;           // rendered bounds, null only when maximized
  restoreBounds: Rect | null;    // pre-maximize bounds, retained for the session
  z: number;                     // stacking order
};

export type WindowsState = {
  instances: WindowInstance[];
  activeId: string | null;
  nextZ: number;
};

// Safe layout preferences (Contract section 4, PersistentPrefs.windowPrefs).
export type WindowPrefs = {
  mode: 'normal' | 'minimized';
  bounds: Rect | null;
  restoreBounds: Rect | null;
};
export type WindowPrefsRecord = Record<string, WindowPrefs>;

export const TASKBAR_HEIGHT = 36;
// Keep enough of a window's titlebar reachable at every edge.
export const MIN_EDGE_VISIBLE = 64;
// Windows stack above the desktop icons grid (z-10) and below the taskbar
// and overlays (z-40/z-50), matching the original shell's initial z values.
export const WINDOW_Z_BASE = 11;

const DEFAULT_POSITIONS: Record<string, { x: number; y: number }> = {
  beszel: { x: 30, y: 40 },
  winamp: { x: 730, y: 40 },
  copyparty: { x: 60, y: 70 },
  immich: { x: 90, y: 90 },
  munder: { x: 120, y: 80 },
  studio: { x: 140, y: 90 },
  terminal: { x: 160, y: 110 },
};

export function getUsableViewport(): Viewport {
  if (typeof window === 'undefined') return { width: 1280, height: 720 };
  return { width: window.innerWidth, height: Math.max(0, window.innerHeight - TASKBAR_HEIGHT) };
}

export function maximizedBounds(viewport: Viewport): Rect {
  return { x: 0, y: 0, width: viewport.width, height: viewport.height };
}

export function defaultBounds(app: AppRegistryEntry, viewport: Viewport): Rect {
  const pos = DEFAULT_POSITIONS[app.id] ?? { x: 60, y: 60 };
  return {
    x: Math.min(pos.x, Math.max(0, viewport.width - MIN_EDGE_VISIBLE)),
    y: Math.min(pos.y, Math.max(0, viewport.height - MIN_EDGE_VISIBLE)),
    width: app.window.defaultWidth,
    height: app.window.defaultHeight,
  };
}

function clampPosition(rect: Rect, viewport: Viewport): { x: number; y: number } {
  const maxX = Math.max(0, viewport.width - MIN_EDGE_VISIBLE);
  const maxY = Math.max(0, viewport.height - MIN_EDGE_VISIBLE);
  return {
    x: Math.min(Math.max(0, rect.x), maxX),
    y: Math.min(Math.max(0, rect.y), maxY),
  };
}

// Size never exceeds the viewport space available at the window's top-left corner,
// and never drops below the policy minimums.
function fitSize(rect: Rect, viewport: Viewport, minWidth: number, minHeight: number): { width: number; height: number } {
  return {
    width: Math.max(minWidth, Math.min(rect.width, Math.max(minWidth, viewport.width - rect.x))),
    height: Math.max(minHeight, Math.min(rect.height, Math.max(minHeight, viewport.height - rect.y))),
  };
}

function clampRect(rect: Rect, viewport: Viewport, minWidth: number, minHeight: number): Rect {
  const pos = clampPosition(rect, viewport);
  const size = fitSize(rect, viewport, minWidth, minHeight);
  return { ...pos, ...size };
}

function find(state: WindowsState, appId: string): WindowInstance | undefined {
  return state.instances.find((i) => i.appId === appId);
}

// Fresh desktop: only the DEFAULT_OPEN apps appear, at safe saved (or default)
// bounds, normal mode, never maximized or minimized on start.
export function createInitialWindows(
  apps: readonly AppRegistryEntry[],
  prefs: WindowPrefsRecord | null,
  viewport: Viewport,
  defaultOpen: readonly string[],
): WindowsState {
  const instances: WindowInstance[] = [];
  let nextZ = WINDOW_Z_BASE - 1;
  for (const app of apps) {
    if (!defaultOpen.includes(app.id)) continue;
    const saved = prefs?.[app.id];
    const source = saved?.bounds ?? defaultBounds(app, viewport);
    const bounds = clampRect(source, viewport, app.window.minWidth, app.window.minHeight);
    instances.push({ instanceId: app.id, appId: app.id, mode: 'normal', bounds, restoreBounds: null, z: ++nextZ });
  }
  const top = instances[instances.length - 1];
  return { instances, activeId: top ? top.appId : null, nextZ };
}

export function openWindow(
  state: WindowsState,
  appId: string,
  apps: readonly AppRegistryEntry[],
  prefs: WindowPrefsRecord | null,
  viewport: Viewport,
): WindowsState {
  if (find(state, appId)) return focusWindow(state, appId);
  const app = apps.find((a) => a.id === appId);
  if (!app) return state;
  const saved = prefs?.[appId];
  const source = saved?.bounds ?? defaultBounds(app, viewport);
  const bounds = clampRect(source, viewport, app.window.minWidth, app.window.minHeight);
  const z = state.nextZ + 1;
  return {
    instances: [...state.instances, { instanceId: appId, appId, mode: 'normal', bounds, restoreBounds: null, z }],
    activeId: appId,
    nextZ: z,
  };
}

// Closing discards the window state; the application session keeps running
// and reopening restores normal mode (Contract rule 12).
export function closeWindow(state: WindowsState, appId: string): WindowsState {
  const remaining = state.instances.filter((i) => i.appId !== appId);
  const activeId = state.activeId === appId ? (remaining[remaining.length - 1]?.appId ?? null) : state.activeId;
  return { instances: remaining, activeId, nextZ: state.nextZ };
}

export function minimizeWindow(state: WindowsState, appId: string): WindowsState {
  if (!find(state, appId)) return state;
  return { ...state, instances: state.instances.map((i) => (i.appId === appId ? { ...i, mode: 'minimized' } : i)) };
}

// Restore from minimized, or from maximized (taskbar). Never restores maximized.
export function restoreWindow(state: WindowsState, appId: string): WindowsState {
  const inst = find(state, appId);
  if (!inst || inst.mode === 'normal') return focusWindow(state, appId);
  const mode: WindowMode = 'normal';
  const bounds = inst.mode === 'maximized' && inst.restoreBounds ? inst.restoreBounds : inst.bounds;
  const z = state.nextZ + 1;
  return {
    instances: state.instances.map((i) =>
      i.appId === appId ? { ...i, mode, bounds, restoreBounds: null, z } : i,
    ),
    activeId: appId,
    nextZ: z,
  };
}

export function toggleMaximize(
  state: WindowsState,
  appId: string,
  viewport: Viewport,
  policy: WindowPolicy,
): WindowsState {
  const inst = find(state, appId);
  if (!inst || inst.mode === 'minimized') return state;
  const z = state.nextZ + 1;
  return {
    instances: state.instances.map((i) => {
      if (i.appId !== appId) return i;
      if (i.mode === 'maximized') {
        const bounds = clampRect(i.restoreBounds ?? maximizedBounds(viewport), viewport, policy.minWidth, policy.minHeight);
        return { ...i, mode: 'normal', bounds, restoreBounds: null, z };
      }
      return { ...i, mode: 'maximized', restoreBounds: i.bounds, bounds: null, z };
    }),
    activeId: appId,
    nextZ: z,
  };
}

// Bring to front; also unminimizes (taskbar behavior mirrors the original shell).
export function focusWindow(state: WindowsState, appId: string): WindowsState {
  if (!find(state, appId)) return state;
  const z = state.nextZ + 1;
  return {
    ...state,
    instances: state.instances.map((i) =>
      i.appId === appId ? { ...i, z, mode: i.mode === 'minimized' ? 'normal' : i.mode } : i,
    ),
    activeId: appId,
    nextZ: z,
  };
}

export function moveWindow(
  state: WindowsState,
  appId: string,
  x: number,
  y: number,
  viewport: Viewport,
  policy: WindowPolicy,
): WindowsState {
  const inst = find(state, appId);
  if (!inst || inst.mode !== 'normal' || !inst.bounds) return state;
  const pos = clampPosition({ ...inst.bounds, x, y }, viewport);
  const bounds = { ...inst.bounds, ...pos };
  return { ...state, instances: state.instances.map((i) => (i.appId === appId ? { ...i, bounds } : i)) };
}

export function resizeWindow(
  state: WindowsState,
  appId: string,
  width: number,
  height: number,
  viewport: Viewport,
  policy: WindowPolicy,
): WindowsState {
  const inst = find(state, appId);
  if (!inst || inst.mode !== 'normal' || !inst.bounds || !policy.resizable) return state;
  const x = inst.bounds.x;
  const y = inst.bounds.y;
  const w = Math.max(policy.minWidth, Math.min(width, Math.max(policy.minWidth, viewport.width - x)));
  const h = Math.max(policy.minHeight, Math.min(height, Math.max(policy.minHeight, viewport.height - y)));
  return {
    ...state,
    instances: state.instances.map((i) => (i.appId === appId ? { ...i, bounds: { x, y, width: w, height: h } } : i)),
  };
}

// Rendered bounds: maximized fills the usable viewport (above the taskbar).
export function renderedBounds(instance: WindowInstance, viewport: Viewport): Rect {
  return instance.mode === 'maximized' ? maximizedBounds(viewport) : instance.bounds ?? maximizedBounds(viewport);
}

// Persist only safe layout preferences (Contract rule 6): never maximized,
// never minimized, never credentials or content.
export function serializePrefs(state: WindowsState): WindowPrefsRecord {
  const record: WindowPrefsRecord = {};
  for (const inst of state.instances) {
    if (inst.mode === 'minimized' || !inst.bounds) continue;
    record[inst.appId] = { mode: 'normal', bounds: { ...inst.bounds }, restoreBounds: null };
  }
  return record;
}

export function parsePrefs(json: string | null): WindowPrefsRecord {
  if (!json) return {};
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const record: WindowPrefsRecord = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      const prefs = value as { mode?: unknown; bounds?: unknown };
      if (!prefs || typeof prefs !== 'object') continue;
      const b = prefs.bounds as { x?: number; y?: number; width?: number; height?: number } | null;
      const validBounds =
        b && [b.x, b.y, b.width, b.height].every((n) => typeof n === 'number' && Number.isFinite(n))
          ? { x: b.x!, y: b.y!, width: b.width!, height: b.height! }
          : null;
      record[id] = { mode: prefs.mode === 'minimized' ? 'minimized' : 'normal', bounds: validBounds, restoreBounds: null };
    }
    return record;
  } catch {
    return {};
  }
}