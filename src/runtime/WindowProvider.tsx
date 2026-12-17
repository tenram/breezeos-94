// O01: persistent window/application state and unified launch routing,
// mounted above App so room/desktop navigation never resets it.
// Session state (Spotify playback, playlists, terminal jobs) stays in its
// own providers; this context owns window visibility, stacking, bounds, and
// the room/desktop view switch.

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { APP_REGISTRY, appById, DEFAULT_OPEN } from './registry.ts';
import {
  clampIconPosition,
  createInitialWindows,
  closeWindow,
  focusWindow,
  getUsableViewport,
  iconPosition,
  minimizeWindow,
  moveWindow,
  openWindow,
  parseIconPrefs,
  parsePrefs,
  resizeWindow,
  restoreWindow,
  serializeIconPrefs,
  serializePrefs,
  toggleMaximize,
  type Point,
  type WindowsState,
  type WindowPrefsRecord,
} from './windowState.ts';

const PREFS_KEY = 'breezeos.windowPrefs';
const ICON_PREFS_KEY = 'breezeos.iconPrefs';

type WindowManager = {
  view: 'room' | 'desktop';
  setView: (view: 'room' | 'desktop') => void;
  windows: WindowsState;
  open: (appId: string) => void;
  close: (appId: string) => void;
  minimize: (appId: string) => void;
  restore: (appId: string) => void;
  toggleMaximize: (appId: string) => void;
  focus: (appId: string) => void;
  move: (appId: string, x: number, y: number) => void;
  resize: (appId: string, width: number, height: number) => void;
  // Unified launch path for props, shortcuts, menu, taskbar, and notifications.
  launch: (appId: string) => void;
  isOpen: (appId: string) => boolean;
  isFixture: (appId: string) => boolean;
  // Desktop icon positions (persisted like window bounds).
  icons: Record<string, Point>;
  moveIcon: (appId: string, x: number, y: number) => void;
};

const WindowContext = createContext<WindowManager | null>(null);

export function WindowProvider({ children, initialView = 'room' }: { children: React.ReactNode; initialView?: 'room' | 'desktop' }) {
  const [view, setView] = useState<'room' | 'desktop'>(initialView);
  const [windows, setWindows] = useState<WindowsState>(() => {
    const prefs: WindowPrefsRecord | null = typeof localStorage === 'undefined' ? null : parsePrefs(localStorage.getItem(PREFS_KEY));
    return createInitialWindows(APP_REGISTRY, prefs, getUsableViewport(), DEFAULT_OPEN);
  });

  const prefsRef = useRef<WindowPrefsRecord>(serializePrefs(windows));
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Desktop icon positions, restored from localStorage and clamped into the
  // usable viewport; persisted with the same debounce as window bounds.
  const [icons, setIcons] = useState<Record<string, Point>>(() => {
    const iconPrefs = typeof localStorage === 'undefined' ? null : parseIconPrefs(localStorage.getItem(ICON_PREFS_KEY));
    const record: Record<string, Point> = {};
    for (const app of APP_REGISTRY) record[app.id] = iconPosition(app.id, iconPrefs, getUsableViewport());
    return record;
  });
  const iconSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep safe layout preferences in sync, debounced so dragging does not write per move.
  useEffect(() => {
    prefsRef.current = serializePrefs(windows);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(prefsRef.current));
      } catch {
        // preferences are best-effort; never block the shell on storage
      }
    }, 400);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [windows]);

  useEffect(() => {
    if (iconSaveTimer.current) clearTimeout(iconSaveTimer.current);
    iconSaveTimer.current = setTimeout(() => {
      try {
        localStorage.setItem(ICON_PREFS_KEY, JSON.stringify(serializeIconPrefs(icons)));
      } catch {
        // icon preferences are best-effort; never block the shell on storage
      }
    }, 400);
    return () => {
      if (iconSaveTimer.current) clearTimeout(iconSaveTimer.current);
    };
  }, [icons]);

  const open = useCallback((appId: string) => {
    setWindows((s) => openWindow(s, appId, APP_REGISTRY, prefsRef.current, getUsableViewport()));
  }, []);
  const close = useCallback((appId: string) => setWindows((s) => closeWindow(s, appId)), []);
  const minimize = useCallback((appId: string) => setWindows((s) => minimizeWindow(s, appId)), []);
  const restore = useCallback((appId: string) => setWindows((s) => restoreWindow(s, appId)), []);
  const toggleMaximizeCb = useCallback((appId: string) => {
    const app = appById(appId);
    if (!app) return;
    setWindows((s) => toggleMaximize(s, appId, getUsableViewport(), app.window));
  }, []);
  const focus = useCallback((appId: string) => setWindows((s) => focusWindow(s, appId)), []);
  const move = useCallback((appId: string, x: number, y: number) => {
    const app = appById(appId);
    if (!app) return;
    setWindows((s) => moveWindow(s, appId, x, y, getUsableViewport(), app.window));
  }, []);
  const resize = useCallback((appId: string, width: number, height: number) => {
    const app = appById(appId);
    if (!app) return;
    setWindows((s) => resizeWindow(s, appId, width, height, getUsableViewport(), app.window));
  }, []);

  const launch = useCallback((appId: string) => {
    open(appId);
    setView('desktop');
  }, [open]);

  const isOpen = useCallback((appId: string) => windows.instances.some((i) => i.appId === appId), [windows]);
  const isFixtureCb = useCallback((appId: string) => appById(appId)?.integrationSource === 'fixture', []);

  const moveIcon = useCallback((appId: string, x: number, y: number) => {
    setIcons((prev) => ({ ...prev, [appId]: clampIconPosition({ x, y }, getUsableViewport()) }));
  }, []);

  const value: WindowManager = {
    view,
    setView,
    windows,
    open,
    close,
    minimize,
    restore,
    toggleMaximize: toggleMaximizeCb,
    focus,
    move,
    resize,
    launch,
    isOpen,
    isFixture: isFixtureCb,
    icons,
    moveIcon,
  };

  return <WindowContext.Provider value={value}>{children}</WindowContext.Provider>;
}

export function useWindowManager(): WindowManager {
  const value = useContext(WindowContext);
  if (!value) throw new Error('WindowProvider is missing');
  return value;
}