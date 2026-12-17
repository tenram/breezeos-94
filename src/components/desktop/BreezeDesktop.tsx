import React, { useState, useRef, useEffect } from 'react';
import { sound } from '../../audio/soundEngine';
import { WinampPlayer } from './WinampPlayer';
import { BeszelView } from './apps/BeszelView';
import { CopypartyView } from './apps/CopypartyView';
import { CompassView } from './apps/CompassView';
import { ImmichView } from './apps/ImmichView';
import { MunderView } from './apps/MunderView';
import { StudioView } from './apps/StudioView';
import { TerminalView } from './apps/TerminalView';
import { ControlPanel } from './ControlPanel';
import { OPEN_CONTROL_PANEL_EVENT } from '../../runtime/credentialStore';
import { WindowFrame } from './WindowFrame';
import {
  Activity,
  HardDrive,
  Image,
  Users,
  Sliders,
  Terminal,
  Music,
} from 'lucide-react';
import { APP_REGISTRY } from '../../runtime/registry';
import { appIcon } from './appIcons';
import { appViewRoute } from '../../runtime/appViews';
import { useWindowManager } from '../../runtime/WindowProvider';
import { getUsableViewport, renderedBounds, ICON_SLOT, DEFAULT_ICON_POSITIONS } from '../../runtime/windowState';

interface BreezeDesktopProps {
  onBackToRoom: () => void;
  onTriggerPrinter?: (msg: string) => void;
}

// Desktop icon badge flavor per application. Presentation only.
const ICON_BADGES: Record<string, string> = {
  beszel: 'SRE',
  compass: 'DIR',
  copyparty: 'ZFS',
  immich: 'MEDIA',
  munder: 'AGENTS',
  studio: 'N8N',
  terminal: 'CLI',
  winamp: 'MUSIC',
};

// Desktop icon order (left column) mirrors the original shell.
const ICON_ORDER: string[] = ['beszel', 'compass', 'copyparty', 'immich', 'munder', 'studio', 'terminal', 'winamp'];

export const BreezeDesktop: React.FC<BreezeDesktopProps> = ({
  onBackToRoom,
  onTriggerPrinter
}) => {
  const wm = useWindowManager();
  const [startMenuOpen, setStartMenuOpen] = useState(false);
  const [crtFilter, setCrtFilter] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [controlPanelOpen, setControlPanelOpen] = useState(false);
  const [controlPanelTab, setControlPanelTab] = useState<string>('beszel');
  const [isMuted, setIsMuted] = useState(sound.isMuted());
  const [masterVolume, setMasterVolume] = useState(85);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: string }>).detail;
      if (detail?.tab) setControlPanelTab(detail.tab);
      setControlPanelOpen(true);
    };
    window.addEventListener(OPEN_CONTROL_PANEL_EVENT, handler);
    return () => window.removeEventListener(OPEN_CONTROL_PANEL_EVENT, handler);
  }, []);

  const desktopRef = useRef<HTMLDivElement | null>(null);

  // Desktop icon selection + drag. Pointer capture keeps the drag alive when
  // the pointer leaves the icon; a drag past a small slop threshold wins over
  // a click, so single-click selects and double-click still opens.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const iconDrag = useRef<{ appId: string; startX: number; startY: number; origX: number; origY: number; dragging: boolean } | null>(null);

  const iconPos = (appId: string) => wm.icons[appId] ?? DEFAULT_ICON_POSITIONS[appId] ?? { x: 16, y: 16 };

  const onIconPointerDown = (e: React.PointerEvent, appId: string) => {
    if (e.button !== 0) return;
    const pos = iconPos(appId);
    iconDrag.current = { appId, startX: e.clientX, startY: e.clientY, origX: pos.x, origY: pos.y, dragging: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onIconPointerMove = (e: React.PointerEvent, appId: string) => {
    const d = iconDrag.current;
    if (!d || d.appId !== appId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.dragging && Math.hypot(dx, dy) < 4) return;
    if (!d.dragging) {
      d.dragging = true;
      setSelectedId(appId);
    }
    wm.moveIcon(appId, d.origX + dx, d.origY + dy);
  };

  const onIconPointerEnd = (e: React.PointerEvent) => {
    const el = e.currentTarget as HTMLElement;
    if (el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId);
    iconDrag.current = null;
  };

  // O04/O05 keyboard return: Escape closes any open popup first and otherwise
  // returns to the room. Never hijacks typing (inputs, textareas, contenteditable)
  // or keys already handled by the focused view.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, [contenteditable="true"]')) return;
      if (controlPanelOpen) {
        setControlPanelOpen(false);
        return;
      }
      if (startMenuOpen) {
        setStartMenuOpen(false);
        return;
      }
      if (volumeOpen) {
        setVolumeOpen(false);
        return;
      }
      sound.playDing();
      onBackToRoom();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [controlPanelOpen, startMenuOpen, volumeOpen, onBackToRoom]);

  const isActive = (appId: string) => {
    const win = wm.windows.instances.find((i) => i.appId === appId);
    return Boolean(win && win.mode !== 'minimized' && wm.windows.activeId === appId);
  };

  const renderAppContent = (id: string) => {
    switch (id) {
      case 'beszel': return <BeszelView />;
      case 'compass': return <CompassView />;
      case 'winamp': return <WinampPlayer onClose={() => wm.close('winamp')} onMinimize={() => wm.minimize('winamp')} onTitlePointerDown={handleWinampTitlePointerDown} />;
      case 'copyparty': return <CopypartyView />;
      case 'immich': return <ImmichView />;
      case 'munder': return appViewRoute(id) === 'honest' ? <MunderView /> : null;
      case 'studio': return <StudioView />;
      case 'terminal': return <TerminalView />;
      default: return null;
    }
  };

  // Winamp renders its own chassis, so it keeps a dedicated drag path.
  const handleWinampTitlePointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    wm.focus('winamp');
    const win = wm.windows.instances.find((i) => i.appId === 'winamp');
    if (!win?.bounds) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const origin = { x: win.bounds.x, y: win.bounds.y };
    const el = e.target as HTMLElement;
    el.setPointerCapture?.(e.pointerId);
    const onMove = (ev: PointerEvent) => wm.move('winamp', origin.x + ev.clientX - startX, origin.y + ev.clientY - startY);
    const onUp = () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
  };

  const winampWin = wm.windows.instances.find((i) => i.appId === 'winamp');
  const winampBounds = winampWin ? renderedBounds(winampWin, getUsableViewport()) : null;

  return (
    <div
      ref={desktopRef}
      className="breeze-desktop relative w-full h-full bg-[#008080] overflow-clip select-none font-sans"
    >
      {/* Optional CRT Scanlines */}
      {crtFilter && (
        <div className="pointer-events-none absolute inset-0 z-50 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0)_0%,rgba(0,0,0,0.35)_100%)] shadow-inner">
          <div
            className="w-full h-full opacity-20"
            style={{
              backgroundImage: 'linear-gradient(rgba(18, 16, 16, 0) 50%, rgba(0, 0, 0, 0.6) 50%)',
              backgroundSize: '100% 4px'
            }}
          />
        </div>
      )}


      {/* Desktop Icons (draggable, clamped to the usable viewport) */}
      {ICON_ORDER.map((id) => {
        const app = APP_REGISTRY.find((a) => a.id === id);
        if (!app) return null;
        const Icon = appIcon(app.icon);
        const pos = iconPos(app.id);
        const selected = selectedId === app.id;
        return (
          <div
            key={app.id}
            data-app-id={app.id}
            data-icon-x={pos.x}
            data-icon-y={pos.y}
            role="button"
            aria-label={`${app.name} icon`}
            onPointerDown={(e) => onIconPointerDown(e, app.id)}
            onPointerMove={(e) => onIconPointerMove(e, app.id)}
            onPointerUp={onIconPointerEnd}
            onPointerCancel={onIconPointerEnd}
            onDoubleClick={() => wm.open(app.id)}
            onClick={() => {
              sound.playDing();
              setSelectedId(app.id);
            }}
            className={`absolute flex flex-col items-center justify-center w-20 p-1.5 cursor-pointer text-center group touch-none select-none ${
              selected
                ? 'bg-cyan-900/40 outline outline-1 outline-dashed outline-cyan-200'
                : 'hover:bg-cyan-900/40'
            }`}
            style={{ left: pos.x, top: pos.y, width: ICON_SLOT.width, zIndex: 10 }}
          >
            <div className="breeze-icon-tile">
              <Icon size={26} className="text-teal-800" aria-hidden="true" />
              <span className="absolute -top-1 -right-1 bg-amber-500 text-black font-mono font-bold text-[8px] px-1 shadow">
                {ICON_BADGES[app.id] ?? 'APP'}
              </span>
            </div>
            <span className="text-white text-[11px] font-sans font-medium mt-1 drop-shadow leading-tight group-hover:bg-blue-900 px-1">
              {app.name}
            </span>
          </div>
        );
      })}

      {/* Winamp renders its own window chrome (single titlebar, no frame). */}
      {winampWin && winampWin.mode !== 'minimized' && winampBounds && (
        <div
          key="winamp"
          className="winamp-window"
          data-app-id="winamp"
          onPointerDown={() => wm.focus('winamp')}
          style={{ zIndex: winampWin.z, left: `clamp(8px, ${winampBounds.x}px, calc(100vw - 450px))`, top: `${winampBounds.y}px` }}
        >
          {renderAppContent('winamp')}
        </div>
      )}

      {/* Render Open Windows through the shared frame */}
      {wm.windows.instances.map((win) => {
        if (win.appId === 'winamp') return null;
        if (win.mode === 'minimized') return null;
        return (
          <WindowFrame key={win.instanceId} appId={win.appId}>
            {renderAppContent(win.appId)}
          </WindowFrame>
        );
      })}

      {/* Start Menu Drawer */}
      {startMenuOpen && (
        <div className="breeze-popout absolute bottom-10 left-1 w-64 z-50 flex">
          <div className="w-8 bg-gradient-to-t from-[#00546b] via-[#008080] to-[#1A9E96] flex items-center justify-center py-2">
            <span
              data-start-label="true"
              className="rotate-180 text-white font-bold text-sm tracking-widest whitespace-nowrap [writing-mode:vertical-rl]"
              aria-label="BREEZE 94"
            >
              BREEZE '94
            </span>
          </div>

          <div className="flex-1 p-1 flex flex-col gap-0.5 text-[11px]">
            {APP_REGISTRY.map((app) => {
              const Icon = appIcon(app.icon);
              return (
                <button
                  key={app.id}
                  onClick={() => {
                    wm.open(app.id);
                    setStartMenuOpen(false);
                  }}
                  className="breeze-popout-item"
                >
                  <Icon size={15} className="text-teal-700 shrink-0" aria-hidden="true" />
                  <span>{app.name}</span>
                  {app.integrationSource === 'fixture' && (
                    <span className="breeze-fixture-pill ml-auto">[FIXTURE]</span>
                  )}
                </button>
              );
            })}
            <div className="border-t border-gray-400 my-1"></div>
            <button
              onClick={() => {
                sound.playDing();
                setControlPanelTab('beszel');
                setControlPanelOpen(true);
                setStartMenuOpen(false);
              }}
              className="breeze-popout-item"
            >
              <Sliders size={15} className="text-teal-700 shrink-0" aria-hidden="true" />
              <span>Control Panel...</span>
            </button>
            <button
              onClick={() => {
                sound.playDing();
                alert("BreezeOS '94: It is now safe to turn off your computer.");
              }}
              className="breeze-popout-item"
            >
              <span>🔴 Shut Down...</span>
            </button>
          </div>
        </div>
      )}

      {/* 1994 Bottom Taskbar (V03 5.2 Shelf) */}
      <div className="breeze-taskbar absolute bottom-0 left-0 right-0 h-9 z-40">
        <div className="breeze-taskbar-left">
          <button
            onClick={() => {
              sound.playDing();
              setStartMenuOpen(!startMenuOpen);
            }}
            className={`breeze-start-button ${startMenuOpen ? 'open' : ''}`}
            aria-expanded={startMenuOpen}
          >
            <span className="text-amber-600 font-bold" aria-hidden="true">🌴</span>
            <span>BreezeOS '94</span>
          </button>

          {/* Running App Buttons on Taskbar */}
          <div className="breeze-taskbar-running">
            {wm.windows.instances.map((win) => {
              const app = APP_REGISTRY.find((a) => a.id === win.appId);
              if (!app) return null;
              const Icon = appIcon(app.icon);
              return (
                <button
                  key={win.instanceId}
                  onClick={() => {
                    if (win.mode === 'minimized') wm.restore(win.appId);
                    else if (isActive(win.appId)) wm.minimize(win.appId);
                    else wm.focus(win.appId);
                  }}
                  className={`breeze-task-tab truncate ${isActive(win.appId) ? 'active' : ''}`}
                >
                  <Icon size={12} className="text-teal-800 flex-shrink-0" aria-hidden="true" />
                  <span className="truncate">{app.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* System Tray with Room Switcher, CRT Filter, Volume & Mute, and Clock */}
        <div className="breeze-tray text-[11px] font-mono">
          {/* Return to 3D Room button */}
          <button
            onClick={() => {
              sound.playDing();
              onBackToRoom();
            }}
            className="breeze-tray-icon-button bg-[#d9cdb8] hover:bg-[#ede4d4] text-gray-900 px-2 py-0.5 border-t border-l border-white border-b border-r border-[#808080] font-bold active:border-t-[#808080] active:border-l-[#808080]"
            title="Return to 3D Caribbean Room Overview"
          >
            <span aria-hidden="true">🏝️</span>
            <span>3D ROOM</span>
          </button>

          {/* CRT Scanline Toggle */}
          <button
            onClick={() => {
              sound.playDing();
              setCrtFilter(!crtFilter);
            }}
            className={`px-1.5 py-0.5 border text-[10px] font-bold ${
              crtFilter
                ? 'bg-teal-700 text-white border-teal-900'
                : 'bg-[#d9cdb8] hover:bg-[#ede4d4] text-gray-800 border-[#808080]'
            }`}
            title="Toggle CRT Glass Scanlines"
          >
            CRT: {crtFilter ? 'ON' : 'OFF'}
          </button>

          <span className="text-gray-500">|</span>

          {/* Control Panel Toggle */}
          <button
            onClick={() => {
              sound.playDing();
              setControlPanelOpen(!controlPanelOpen);
            }}
            className={`px-1.5 py-0.5 border text-[10px] font-bold flex items-center gap-1 ${
              controlPanelOpen
                ? 'bg-teal-700 text-white border-teal-900'
                : 'bg-[#d9cdb8] hover:bg-[#ede4d4] text-gray-800 border-[#808080]'
            }`}
            title="Open Control Panel (Homelab Connection & Credentials)"
          >
            <Sliders size={11} aria-hidden="true" />
            <span>CONTROL PANEL</span>
          </button>

          <span className="text-gray-500">|</span>

          {/* Speaker Icon with Volume Control & Mute Popup */}
          <button
            onClick={() => {
              sound.playDing();
              setVolumeOpen(!volumeOpen);
            }}
            className={`breeze-tray-icon-button px-1 py-0.5 hover:bg-[#a0a0a0] flex items-center gap-0.5 ${
              isMuted ? 'text-red-700 font-bold' : 'text-gray-900'
            }`}
            title={isMuted ? 'System Sounds Muted (Click for Volume Control)' : 'System Sounds Active (Click for Volume Control)'}
          >
            <span aria-hidden="true">{isMuted ? '🔇' : '🔊'}</span>
          </button>

          {/* Spotify Status Indicator */}
          <div className="flex items-center gap-1 text-emerald-800 font-bold px-1" title="Spotify Sentinel Active">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-[10px]">SPOTIFY</span>
          </div>

          <span className="text-gray-400">|</span>

          {/* Unobtrusive shell status (D14): authorized synthetic prototype */}
          <span
            className="breeze-tray-status"
            title="Authorized synthetic prototype — non-Spotify data is simulated, not live"
          >
            PROTOTYPE · FIXTURE DATA
          </span>

          {/* Live Retro Clock */}
          <span className="text-gray-900 font-bold">
            {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      </div>

      {/* Windows 95 Volume Control Dialog Popup */}
      {volumeOpen && (
        <div className="breeze-popout absolute bottom-10 right-2 z-50 w-52 select-none font-sans text-xs">
          {/* Titlebar */}
          <div className="bg-gradient-to-r from-[#008080] to-[#1A9E96] text-white px-2 py-0.5 flex items-center justify-between font-bold text-[11px]">
            <span>Volume Control</span>
            <button
              onClick={() => {
                sound.playDing();
                setVolumeOpen(false);
              }}
              className="text-[9px] bg-[#c0c0c0] text-black px-1.5 hover:bg-red-600 hover:text-white border border-gray-600"
            >
              ✕
            </button>
          </div>

          {/* Body */}
          <div className="p-2 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span>Master Volume</span>
              <span className="font-bold">{isMuted ? '0%' : `${masterVolume}%`}</span>
            </div>

            <input
              type="range"
              min="0"
              max="100"
              value={isMuted ? 0 : masterVolume}
              disabled={isMuted}
              onChange={(e) => setMasterVolume(Number(e.target.value))}
              className="w-full accent-teal-700 h-2 bg-gray-400 rounded cursor-pointer"
            />

            <div className="border-t border-gray-400 pt-2 flex flex-col gap-1.5">
              <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium">
                <input
                  type="checkbox"
                  checked={isMuted}
                  onChange={() => {
                    const next = sound.toggleMute();
                    setIsMuted(next);
                    if (!next) sound.playDing();
                  }}
                  className="rounded"
                />
                <span className={isMuted ? 'text-red-700 font-bold' : 'text-gray-900'}>
                  Mute all system sounds
                </span>
              </label>

              <button
                onClick={() => sound.playDing()}
                className="mt-1 bg-[#d9cdb8] hover:bg-[#ede4d4] text-gray-900 px-2 py-1 border-t border-l border-white border-b border-r border-[#808080] text-[10px] font-bold active:border-t-[#808080] active:border-l-[#808080]"
              >
                Test Ding Sound 🔔
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Retro Control Panel Dialog */}
      <ControlPanel
        isOpen={controlPanelOpen}
        onClose={() => setControlPanelOpen(false)}
        defaultTab={controlPanelTab}
      />
    </div>
  );
};