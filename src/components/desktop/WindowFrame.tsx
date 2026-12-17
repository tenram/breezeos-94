import React from 'react';
import { Minimize2, Maximize2, Copy, X } from 'lucide-react';
import { useWindowManager } from '../../runtime/WindowProvider';
import { appById, isFixture } from '../../runtime/registry';
import { getUsableViewport, renderedBounds } from '../../runtime/windowState';
import { appIcon } from './appIcons';
import { sound } from '../../audio/soundEngine';

// O01 + V03: shared window chrome (titlebar, menu strip, well, status bar,
// focus, drag/move, resize, minimize, maximize/restore, close) for every
// non-winamp application window following the V03 desktop visual language.
// Window visibility, bounds, and stacking come from the WindowProvider.
const MENU_ITEMS = [
  { key: 'F', rest: 'ile' },
  { key: 'E', rest: 'dit' },
  { key: 'V', rest: 'iew' },
  { key: 'H', rest: 'elp' },
] as const;

export function WindowFrame({ appId, children }: { appId: string; children: React.ReactNode }) {
  const wm = useWindowManager();
  const app = appById(appId);
  const win = wm.windows.instances.find((i) => i.appId === appId);
  if (!app || !win) return null;
  const Icon = appIcon(app.icon);
  const maximized = win.mode === 'maximized';
  const active = wm.windows.activeId === appId;
  const fixture = isFixture(appId);
  const fixtureCode = app.name.split(' ')[0].replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8) || 'FIXTURE';
  const viewport = getUsableViewport();
  const bounds = renderedBounds(win, viewport);

  const startDrag = (e: React.PointerEvent) => {
    if (maximized) return;
    e.stopPropagation();
    wm.focus(appId);
    const startX = e.clientX;
    const startY = e.clientY;
    const origin = win.bounds ? { x: win.bounds.x, y: win.bounds.y } : { x: 0, y: 0 };
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const onMove = (ev: PointerEvent) => wm.move(appId, origin.x + ev.clientX - startX, origin.y + ev.clientY - startY);
    const onUp = () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
  };

  const startResize = (e: React.PointerEvent) => {
    e.stopPropagation();
    wm.focus(appId);
    const startX = e.clientX;
    const startY = e.clientY;
    const origin = win.bounds ? { ...win.bounds } : { x: 0, y: 0, width: 0, height: 0 };
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const onMove = (ev: PointerEvent) =>
      wm.resize(appId, origin.width + ev.clientX - startX, origin.height + ev.clientY - startY);
    const onUp = () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
  };

  return (
    <div
      onClick={() => wm.focus(appId)}
      style={{ zIndex: win.z, left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height }}
      className={`breeze-window ${active ? 'active' : 'inactive'}`}
      data-app-id={appId}
      role="dialog"
      aria-label={`${app.name} window`}
    >
      {/* Titlebar (V03 5.1.2) */}
      <div onPointerDown={startDrag} className="breeze-titlebar" title={app.name}>
        <div className="flex items-center gap-1.5 truncate pointer-events-none">
          <Icon size={13} className="text-white/90 shrink-0" aria-hidden="true" />
          <span className="breeze-titlebar-text">{app.name}</span>
          {fixture && (
            <span className="breeze-fixture-pill" aria-label="Demo fixture">
              [FIXTURE]
            </span>
          )}
        </div>
        <div className="breeze-titlebar-controls" onPointerDown={(e) => e.stopPropagation()}>
          <button
            className="breeze-window-control"
            onClick={(e) => {
              e.stopPropagation();
              wm.minimize(appId);
            }}
            title="Minimize"
            aria-label="Minimize"
          >
            <Minimize2 size={9} aria-hidden="true" />
          </button>
          <button
            className="breeze-window-control"
            onClick={(e) => {
              e.stopPropagation();
              wm.toggleMaximize(appId);
            }}
            title={maximized ? 'Restore' : 'Maximize'}
            aria-label={maximized ? 'Restore' : 'Maximize'}
          >
            {maximized ? <Copy size={8} aria-hidden="true" /> : <Maximize2 size={8} aria-hidden="true" />}
          </button>
          <button
            className="breeze-window-control breeze-window-control-close"
            onClick={(e) => {
              e.stopPropagation();
              wm.close(appId);
            }}
            title="Close"
            aria-label="Close"
          >
            <X size={9} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Menu strip (V03 5.1.3) */}
      <nav className="breeze-menustrip" aria-label={`${app.name} menu`}>
        {MENU_ITEMS.map(({ key, rest }) => (
          <button
            key={key + rest}
            type="button"
            role="menuitem"
            className="breeze-menubutton"
            onClick={() => sound.playDing()}
          >
            <u>{key}</u>{rest}
          </button>
        ))}
      </nav>

      {/* Sunken client well (V03 5.1.5) */}
      <div className="breeze-well">{children}</div>

      {/* Segmented status bar (V03 5.1.6) */}
      <div className="breeze-statusbar" role="status">
        <span className="breeze-status-segment">Ready</span>
        {fixture && (
          <span className="breeze-status-segment fixture">[DEMO FIXTURE — {fixtureCode}]</span>
        )}
      </div>

      {/* Window resize grip (V03 5.1.7) */}
      {app.window.resizable && !maximized && (
        <div
          onPointerDown={startResize}
          className="breeze-resize-grip"
          role="separator"
          aria-label="Resize window"
          title="Resize"
        />
      )}
    </div>
  );
}