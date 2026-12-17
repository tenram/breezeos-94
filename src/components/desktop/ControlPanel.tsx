import React, { useState, useEffect, useRef } from 'react';
import {
  Sliders,
  X,
  Key,
  Shield,
  Server,
  HardDrive,
  Image,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Eye,
  EyeOff,
  Trash2,
} from 'lucide-react';
import { sound } from '../../audio/soundEngine';
import { useHomelabCredentials, type HomelabCredentials } from '../../runtime/credentialStore';
import { createBeszelAdapter } from '../../services/beszel';
import { createCopypartyAdapter } from '../../services/copyparty';
import { createImmichAdapter } from '../../services/immich';
import { appById } from '../../runtime/registry';

interface ControlPanelProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: string;
}

type TabKey = 'beszel' | 'copyparty' | 'immich' | 'studio' | 'privacy';

type ProbeStatus = 'idle' | 'testing' | 'success' | 'unauthorized' | 'offline' | 'error';

export const ControlPanel: React.FC<ControlPanelProps> = ({ isOpen, onClose, defaultTab = 'beszel' }) => {
  const { credentials, save, clear } = useHomelabCredentials();
  const [activeTab, setActiveTab] = useState<TabKey>((defaultTab as TabKey) || 'beszel');

  // Form state
  const [beszelToken, setBeszelToken] = useState(credentials.beszelToken || '');
  const [copypartyUser, setCopypartyUser] = useState(credentials.copypartyUser || '');
  const [copypartyPass, setCopypartyPass] = useState(credentials.copypartyPass || '');
  const [immichApiKey, setImmichApiKey] = useState(credentials.immichApiKey || '');
  const [multicaPin, setMulticaPin] = useState(credentials.multicaPin || '');
  const [multicaToken, setMulticaToken] = useState(credentials.multicaToken || '');
  const [n8nApiKey, setN8nApiKey] = useState(credentials.n8nApiKey || '');

  // Visibility toggles
  const [showBeszelToken, setShowBeszelToken] = useState(false);
  const [showCopypartyPass, setShowCopypartyPass] = useState(false);
  const [showImmichKey, setShowImmichKey] = useState(false);

  // Beszel direct login helper state
  const [beszelEmail, setBeszelEmail] = useState('');
  const [beszelPass, setBeszelPass] = useState('');
  const [beszelLoggingIn, setBeszelLoggingIn] = useState(false);

  // Probe testing state
  const [probeStatus, setProbeStatus] = useState<Record<string, { status: ProbeStatus; message?: string }>>({});

  // Window drag positioning
  const [pos, setPos] = useState({ x: 120, y: 70 });
  const isDragging = useRef(false);
  const dragOrigin = useRef({ startX: 0, startY: 0, initialX: 0, initialY: 0 });

  // Sync state if credentials change externally
  useEffect(() => {
    setBeszelToken(credentials.beszelToken || '');
    setCopypartyUser(credentials.copypartyUser || '');
    setCopypartyPass(credentials.copypartyPass || '');
    setImmichApiKey(credentials.immichApiKey || '');
    setMulticaPin(credentials.multicaPin || '');
    setMulticaToken(credentials.multicaToken || '');
    setN8nApiKey(credentials.n8nApiKey || '');
  }, [credentials]);

  useEffect(() => {
    if (defaultTab && ['beszel', 'copyparty', 'immich', 'studio', 'privacy'].includes(defaultTab)) {
      setActiveTab(defaultTab as TabKey);
    }
  }, [defaultTab]);

  if (!isOpen) return null;

  const handlePointerDown = (e: React.PointerEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, input, a, [data-no-drag]')) return;
    isDragging.current = true;
    dragOrigin.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: pos.x,
      initialY: pos.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging.current) return;
    const dx = e.clientX - dragOrigin.current.startX;
    const dy = e.clientY - dragOrigin.current.startY;
    setPos({
      x: Math.max(10, Math.min(window.innerWidth - 300, dragOrigin.current.initialX + dx)),
      y: Math.max(10, Math.min(window.innerHeight - 200, dragOrigin.current.initialY + dy)),
    });
  };

  const handlePointerUp = () => {
    isDragging.current = false;
  };

  const handleSave = () => {
    sound.playDing();
    const updated: HomelabCredentials = {
      beszelToken: beszelToken.trim() || undefined,
      copypartyUser: copypartyUser.trim() || undefined,
      copypartyPass: copypartyPass || undefined,
      immichApiKey: immichApiKey.trim() || undefined,
      multicaPin: multicaPin.trim() || undefined,
      multicaToken: multicaToken.trim() || undefined,
      n8nApiKey: n8nApiKey.trim() || undefined,
    };
    save(updated);
  };

  const handleClear = () => {
    if (confirm('Are you sure you want to clear all stored homelab credentials from this browser?')) {
      sound.playDing();
      clear();
      setBeszelToken('');
      setCopypartyUser('');
      setCopypartyPass('');
      setImmichApiKey('');
      setMulticaPin('');
      setMulticaToken('');
      setN8nApiKey('');
      setProbeStatus({});
    }
  };

  // Direct login to Beszel PocketBase to fetch user/superuser JWT token
  const loginBeszel = async () => {
    if (!beszelEmail.trim() || !beszelPass) {
      setProbeStatus((p) => ({ ...p, beszel: { status: 'error', message: 'Please enter both Email and Password.' } }));
      return;
    }
    setBeszelLoggingIn(true);
    setProbeStatus((p) => ({ ...p, beszel: { status: 'testing', message: 'Authenticating with Beszel PocketBase...' } }));
    try {
      const url = (appById('beszel')?.nativeUrl ?? 'https://beszel.tenagarcia.es').replace(/\/+$/, '');
      let token: string | null = null;
      let userEmail: string = beszelEmail.trim();

      // 1. Try user auth
      const userRes = await globalThis.fetch(`${url}/api/collections/users/auth-with-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identity: beszelEmail.trim(), password: beszelPass }),
      });
      if (userRes.ok) {
        const data = await userRes.json();
        token = data.token;
        userEmail = data.record?.email || userEmail;
      } else {
        // 2. Try superuser auth (PocketBase v0.23+)
        const superRes = await globalThis.fetch(`${url}/api/collections/_superusers/auth-with-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identity: beszelEmail.trim(), password: beszelPass }),
        });
        if (superRes.ok) {
          const data = await superRes.json();
          token = data.token;
          userEmail = data.record?.email || userEmail;
        }
      }

      if (token) {
        setBeszelToken(token);
        const updated = { ...credentials, beszelToken: token };
        save(updated);
        setBeszelPass('');
        sound.playDing();
        setProbeStatus((p) => ({
          ...p,
          beszel: { status: 'success', message: `Signed in as ${userEmail}! Token acquired and saved.` },
        }));
      } else {
        setProbeStatus((p) => ({
          ...p,
          beszel: { status: 'unauthorized', message: 'Authentication failed. Please verify your Beszel email and password.' },
        }));
      }
    } catch (err: unknown) {
      setProbeStatus((p) => ({
        ...p,
        beszel: { status: 'offline', message: `Connection failed: ${String(err)}` },
      }));
    } finally {
      setBeszelLoggingIn(false);
    }
  };

  // Test live probes from the browser
  const testBeszel = async () => {
    setProbeStatus((p) => ({ ...p, beszel: { status: 'testing', message: 'Testing connection to Beszel...' } }));
    try {
      const url = appById('beszel')?.nativeUrl ?? 'https://beszel.tenagarcia.es';
      const adapter = createBeszelAdapter({
        baseUrl: url,
        token: beszelToken.trim() || undefined,
        fetch: globalThis.fetch,
      });
      const res = await adapter.probe();
      if (!res) {
        setProbeStatus((p) => ({ ...p, beszel: { status: 'error', message: 'No response' } }));
        return;
      }
      const st = res.model.envelope.status;
      if (st === 'ready') {
        const count = res.model.envelope.data?.length ?? 0;
        if (count > 0) {
          const names = res.model.envelope.data?.map((h) => h.name).join(', ');
          if (beszelToken.trim()) {
            save({ ...credentials, beszelToken: beszelToken.trim() });
          }
          setProbeStatus((p) => ({
            ...p,
            beszel: {
              status: 'success',
              message: `Authenticated: ${count} host(s) reported (${names}). Token saved!`,
            },
          }));
        } else {
          setProbeStatus((p) => ({
            ...p,
            beszel: {
              status: 'unauthorized',
              message: 'Connected to PocketBase, but 0 systems returned. An authenticated user or admin token is required to view host telemetry.',
            },
          }));
        }
      } else if (st === 'unauthorized') {
        setProbeStatus((p) => ({ ...p, beszel: { status: 'unauthorized', message: '401 Unauthorized: Invalid PocketBase token.' } }));
      } else if (st === 'offline') {
        setProbeStatus((p) => ({ ...p, beszel: { status: 'offline', message: 'Offline or CORS blocked by browser.' } }));
      } else {
        setProbeStatus((p) => ({ ...p, beszel: { status: 'error', message: res.model.envelope.error?.message ?? 'Probe error' } }));
      }
    } catch (err: unknown) {
      setProbeStatus((p) => ({ ...p, beszel: { status: 'offline', message: String(err) } }));
    }
  };

  const testCopyparty = async () => {
    setProbeStatus((p) => ({ ...p, copyparty: { status: 'testing', message: 'Testing connection to Copyparty...' } }));
    try {
      const url = appById('copyparty')?.nativeUrl ?? 'https://maletin.tenagarcia.es';
      let authHeader: string | undefined;
      if (copypartyUser && copypartyPass) {
        authHeader = `Basic ${btoa(`${copypartyUser}:${copypartyPass}`)}`;
      }
      const adapter = createCopypartyAdapter({
        baseUrl: url,
        token: authHeader,
        fetch: globalThis.fetch,
      });
      const res = await adapter.probe();
      if (!res) {
        setProbeStatus((p) => ({ ...p, copyparty: { status: 'error', message: 'No response' } }));
        return;
      }
      const st = res.model.envelope.status;
      if (st === 'ready') {
        const count = res.model.envelope.data?.entries.length ?? 0;
        if (copypartyUser && copypartyPass) {
          save({ ...credentials, copypartyUser: copypartyUser.trim(), copypartyPass });
        }
        setProbeStatus((p) => ({
          ...p,
          copyparty: { status: 'success', message: `Authenticated: ${count} file/folder entries found. Credentials saved!` },
        }));
      } else if (st === 'unauthorized') {
        setProbeStatus((p) => ({ ...p, copyparty: { status: 'unauthorized', message: '401 Unauthorized: Basic Auth rejected.' } }));
      } else if (st === 'offline') {
        setProbeStatus((p) => ({ ...p, copyparty: { status: 'offline', message: 'Offline or CORS blocked by browser.' } }));
      } else {
        setProbeStatus((p) => ({ ...p, copyparty: { status: 'error', message: res.model.envelope.error?.message ?? 'Probe error' } }));
      }
    } catch (err: unknown) {
      setProbeStatus((p) => ({ ...p, copyparty: { status: 'offline', message: String(err) } }));
    }
  };

  const testImmich = async () => {
    setProbeStatus((p) => ({ ...p, immich: { status: 'testing', message: 'Testing connection to Immich...' } }));
    try {
      const url = appById('immich')?.nativeUrl ?? 'https://immich.tenagarcia.es';
      const adapter = createImmichAdapter({
        baseUrl: url,
        token: immichApiKey.trim() || undefined,
        fetch: globalThis.fetch,
      });
      const res = await adapter.probe();
      if (!res) {
        setProbeStatus((p) => ({ ...p, immich: { status: 'error', message: 'No response' } }));
        return;
      }
      const st = res.model.envelope.status;
      if (st === 'ready') {
        const count = res.model.envelope.data?.albums.length ?? 0;
        if (immichApiKey.trim()) {
          save({ ...credentials, immichApiKey: immichApiKey.trim() });
        }
        setProbeStatus((p) => ({
          ...p,
          immich: { status: 'success', message: `Authenticated: ${count} album(s) verified. API key saved!` },
        }));
      } else if (st === 'unauthorized') {
        setProbeStatus((p) => ({ ...p, immich: { status: 'unauthorized', message: '401 Unauthorized: Invalid Immich API key.' } }));
      } else if (st === 'offline') {
        setProbeStatus((p) => ({ ...p, immich: { status: 'offline', message: 'Offline or CORS blocked by browser.' } }));
      } else {
        setProbeStatus((p) => ({ ...p, immich: { status: 'error', message: res.model.envelope.error?.message ?? 'Probe error' } }));
      }
    } catch (err: unknown) {
      setProbeStatus((p) => ({ ...p, immich: { status: 'offline', message: String(err) } }));
    }
  };

  const renderStatus = (key: string) => {
    const item = probeStatus[key];
    if (!item || item.status === 'idle') return null;
    return (
      <div className="mt-2 text-[11px] font-mono flex items-center gap-1.5 p-1.5 border border-gray-400 bg-[#e8e4d8]">
        {item.status === 'testing' && <RefreshCw size={13} className="animate-spin text-teal-700" />}
        {item.status === 'success' && <CheckCircle2 size={13} className="text-emerald-700" />}
        {item.status === 'unauthorized' && <AlertTriangle size={13} className="text-amber-700" />}
        {(item.status === 'offline' || item.status === 'error') && <XCircle size={13} className="text-red-700" />}
        <span className="text-gray-900">{item.message}</span>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-label="Control Panel: Homelab Connection & Credentials"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      style={{ left: pos.x, top: pos.y, width: 560, zIndex: 90 }}
      className="breeze-window absolute shadow-2xl flex flex-col font-sans select-none"
    >
      {/* Titlebar */}
      <div className="breeze-titlebar flex items-center justify-between cursor-move">
        <div className="flex items-center gap-1.5">
          <Sliders size={13} className="text-white" aria-hidden="true" />
          <span className="breeze-titlebar-text">Control Panel: Homelab Connection & Credentials</span>
        </div>
        <div className="breeze-titlebar-controls" data-no-drag="true">
          <button
            onClick={() => {
              sound.playDing();
              onClose();
            }}
            className="breeze-window-control breeze-window-control-close"
            title="Close"
            aria-label="Close"
          >
            <X size={9} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Retro Tab Strip */}
      <div className="flex bg-[#d9cdb8] pt-1.5 px-2 border-b border-[#808080] gap-1 text-[11px] font-bold" data-no-drag="true">
        <button
          onClick={() => {
            sound.playDing();
            setActiveTab('beszel');
          }}
          className={`px-3 py-1 border-t border-l border-r rounded-t ${
            activeTab === 'beszel'
              ? 'bg-[#ede4d4] border-white border-b-0 -mb-[1px] text-teal-950 font-bold z-10'
              : 'bg-[#d0c4af] border-[#808080] text-gray-700 hover:bg-[#e4dcce]'
          }`}
        >
          Beszel (SRE)
        </button>
        <button
          onClick={() => {
            sound.playDing();
            setActiveTab('copyparty');
          }}
          className={`px-3 py-1 border-t border-l border-r rounded-t ${
            activeTab === 'copyparty'
              ? 'bg-[#ede4d4] border-white border-b-0 -mb-[1px] text-teal-950 font-bold z-10'
              : 'bg-[#d0c4af] border-[#808080] text-gray-700 hover:bg-[#e4dcce]'
          }`}
        >
          Copyparty (Storage)
        </button>
        <button
          onClick={() => {
            sound.playDing();
            setActiveTab('immich');
          }}
          className={`px-3 py-1 border-t border-l border-r rounded-t ${
            activeTab === 'immich'
              ? 'bg-[#ede4d4] border-white border-b-0 -mb-[1px] text-teal-950 font-bold z-10'
              : 'bg-[#d0c4af] border-[#808080] text-gray-700 hover:bg-[#e4dcce]'
          }`}
        >
          Immich (Photos)
        </button>
        <button
          onClick={() => {
            sound.playDing();
            setActiveTab('studio');
          }}
          className={`px-3 py-1 border-t border-l border-r rounded-t ${
            activeTab === 'studio'
              ? 'bg-[#ede4d4] border-white border-b-0 -mb-[1px] text-teal-950 font-bold z-10'
              : 'bg-[#d0c4af] border-[#808080] text-gray-700 hover:bg-[#e4dcce]'
          }`}
        >
          Studio / n8n
        </button>
        <button
          onClick={() => {
            sound.playDing();
            setActiveTab('privacy');
          }}
          className={`px-3 py-1 border-t border-l border-r rounded-t ${
            activeTab === 'privacy'
              ? 'bg-[#ede4d4] border-white border-b-0 -mb-[1px] text-teal-950 font-bold z-10'
              : 'bg-[#d0c4af] border-[#808080] text-gray-700 hover:bg-[#e4dcce]'
          }`}
        >
          Privacy & Storage
        </button>
      </div>

      {/* Tab Content Body */}
      <div className="p-3 bg-[#ede4d4] flex-1 text-xs select-text overflow-y-auto max-h-[380px]" data-no-drag="true">
        {/* Tab 1: Beszel */}
        {activeTab === 'beszel' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 pb-2 border-b border-gray-400">
              <Server className="text-teal-800" size={18} />
              <div>
                <h3 className="font-bold text-gray-900">Beszel Hardware Monitoring & SRE</h3>
                <p className="text-[11px] text-gray-600">Endpoint: https://beszel.tenagarcia.es</p>
              </div>
            </div>
            <p className="text-[11px] text-gray-700">
              Beszel runs on PocketBase. System metrics are protected by PocketBase user authentication. Choose how to connect:
            </p>

            {/* Quick Login Form */}
            <div className="bg-[#f2ecdf] p-2.5 border border-gray-400 rounded flex flex-col gap-2">
              <span className="font-bold text-teal-950 text-[11px]">Option A: Sign in with your Beszel Account</span>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-0.5">
                  <label className="text-[10px] text-gray-700 font-semibold">Email / Username:</label>
                  <input
                    type="text"
                    placeholder="admin@the-hand.local"
                    value={beszelEmail}
                    onChange={(e) => setBeszelEmail(e.target.value)}
                    className="p-1 border border-gray-400 bg-white text-black font-mono text-[11px]"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <label className="text-[10px] text-gray-700 font-semibold">Password:</label>
                  <input
                    type="password"
                    placeholder="••••••••"
                    value={beszelPass}
                    onChange={(e) => setBeszelPass(e.target.value)}
                    className="p-1 border border-gray-400 bg-white text-black font-mono text-[11px]"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={beszelLoggingIn}
                onClick={loginBeszel}
                className="self-start px-2.5 py-1 bg-teal-800 hover:bg-teal-700 active:bg-teal-900 text-white font-bold text-[10px] rounded flex items-center gap-1.5"
              >
                {beszelLoggingIn ? <RefreshCw size={11} className="animate-spin" /> : <Key size={11} />}
                Sign In & Acquire Token
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-bold text-gray-800 text-[11px] flex items-center justify-between">
                <span>Option B: Direct PocketBase Token (Bearer):</span>
                <button
                  type="button"
                  onClick={() => setShowBeszelToken(!showBeszelToken)}
                  className="text-gray-600 hover:text-black flex items-center gap-1 font-normal text-[10px]"
                >
                  {showBeszelToken ? <EyeOff size={11} /> : <Eye size={11} />} {showBeszelToken ? 'Hide' : 'Show'}
                </button>
              </label>
              <input
                type={showBeszelToken ? 'text' : 'password'}
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                value={beszelToken}
                onChange={(e) => setBeszelToken(e.target.value)}
                className="p-1.5 border border-gray-500 bg-white text-black font-mono text-[11px] shadow-inner"
              />
            </div>
            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                onClick={testBeszel}
                className="px-3 py-1 bg-[#d9cdb8] hover:bg-[#f0e6d6] active:bg-[#c2b6a2] border-t border-l border-white border-b border-r border-[#808080] font-bold text-gray-900 text-[11px]"
              >
                Test Beszel Probe
              </button>
            </div>
            {renderStatus('beszel')}
          </div>
        )}

        {/* Tab 2: Copyparty */}
        {activeTab === 'copyparty' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 pb-2 border-b border-gray-400">
              <HardDrive className="text-amber-800" size={18} />
              <div>
                <h3 className="font-bold text-gray-900">Copyparty ZFS File Storage</h3>
                <p className="text-[11px] text-gray-600">Endpoint: https://maletin.tenagarcia.es</p>
              </div>
            </div>
            <p className="text-[11px] text-gray-700">
              Copyparty uses HTTP Basic Authentication. Enter your homelab storage credentials (e.g. user: <strong>brainiac</strong>):
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="font-bold text-gray-800 text-[11px]">Username:</label>
                <input
                  type="text"
                  placeholder="brainiac"
                  value={copypartyUser}
                  onChange={(e) => setCopypartyUser(e.target.value)}
                  className="p-1.5 border border-gray-500 bg-white text-black font-mono text-[11px] shadow-inner"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-bold text-gray-800 text-[11px] flex items-center justify-between">
                  <span>Password:</span>
                  <button
                    type="button"
                    onClick={() => setShowCopypartyPass(!showCopypartyPass)}
                    className="text-gray-600 hover:text-black flex items-center gap-1 font-normal text-[10px]"
                  >
                    {showCopypartyPass ? <EyeOff size={11} /> : <Eye size={11} />} {showCopypartyPass ? 'Hide' : 'Show'}
                  </button>
                </label>
                <input
                  type={showCopypartyPass ? 'text' : 'password'}
                  placeholder="••••••••••••"
                  value={copypartyPass}
                  onChange={(e) => setCopypartyPass(e.target.value)}
                  className="p-1.5 border border-gray-500 bg-white text-black font-mono text-[11px] shadow-inner"
                />
              </div>
            </div>
            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                onClick={testCopyparty}
                className="px-3 py-1 bg-[#d9cdb8] hover:bg-[#f0e6d6] active:bg-[#c2b6a2] border-t border-l border-white border-b border-r border-[#808080] font-bold text-gray-900 text-[11px]"
              >
                Test Copyparty Probe
              </button>
            </div>
            {renderStatus('copyparty')}
          </div>
        )}

        {/* Tab 3: Immich */}
        {activeTab === 'immich' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 pb-2 border-b border-gray-400">
              <Image className="text-teal-800" size={18} />
              <div>
                <h3 className="font-bold text-gray-900">Immich Caribbean Photo & Media Vault</h3>
                <p className="text-[11px] text-gray-600">Endpoint: https://immich.tenagarcia.es</p>
              </div>
            </div>
            <p className="text-[11px] text-gray-700">
              To browse albums and thumbnails directly inside BreezeOS, enter an Immich API Key created from your self-hosted account:
            </p>
            <div className="bg-[#f2ecdf] p-2.5 border border-gray-400 rounded text-[11px] text-gray-800 space-y-1">
              <p className="font-bold text-teal-950">How to get your Immich API Key:</p>
              <ol className="list-decimal list-inside space-y-1 text-[10px] text-gray-700">
                <li>Open Immich in browser: <a href="https://immich.tenagarcia.es" target="_blank" rel="noreferrer" className="text-teal-800 underline font-bold">https://immich.tenagarcia.es</a></li>
                <li>Log in to your account.</li>
                <li>Click your profile icon (top right) → <strong>Account Settings</strong>.</li>
                <li>In the menu, select <strong>API Keys</strong>.</li>
                <li>Click <strong>New API Key</strong>, name it <code>BreezeOS</code>, and click <strong>Create</strong>.</li>
                <li>Copy the key and paste it below.</li>
              </ol>
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-bold text-gray-800 text-[11px] flex items-center justify-between">
                <span>Immich API Key (x-api-key):</span>
                <button
                  type="button"
                  onClick={() => setShowImmichKey(!showImmichKey)}
                  className="text-gray-600 hover:text-black flex items-center gap-1 font-normal text-[10px]"
                >
                  {showImmichKey ? <EyeOff size={11} /> : <Eye size={11} />} {showImmichKey ? 'Hide' : 'Show'}
                </button>
              </label>
              <input
                type={showImmichKey ? 'text' : 'password'}
                placeholder="Paste Immich API key here..."
                value={immichApiKey}
                onChange={(e) => setImmichApiKey(e.target.value)}
                className="p-1.5 border border-gray-500 bg-white text-black font-mono text-[11px] shadow-inner"
              />
            </div>
            <div className="flex items-center gap-2 mt-1">
              <button
                type="button"
                onClick={testImmich}
                className="px-3 py-1 bg-[#d9cdb8] hover:bg-[#f0e6d6] active:bg-[#c2b6a2] border-t border-l border-white border-b border-r border-[#808080] font-bold text-gray-900 text-[11px]"
              >
                Test Immich Probe
              </button>
            </div>
            {renderStatus('immich')}
          </div>
        )}

        {/* Tab 4: Studio & Agent Workspaces */}
        {activeTab === 'studio' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 pb-2 border-b border-gray-400">
              <Key className="text-teal-800" size={18} />
              <div>
                <h3 className="font-bold text-gray-900">Multica Workspace & n8n Automation</h3>
                <p className="text-[11px] text-gray-600">Multica: https://multica.tenagarcia.es · n8n: https://pacheco.tenagarcia.es</p>
              </div>
            </div>
            <div className="bg-[#f2ecdf] p-2.5 border border-gray-400 rounded text-[11px] text-gray-800 space-y-1">
              <p className="font-bold text-teal-950">Authentication & Status Notice:</p>
              <ul className="list-disc list-inside space-y-1 text-[10px] text-gray-700">
                <li><strong>Multica:</strong> Multica is an agent workspace web portal. BreezeOS performs anonymous read checks. <em>No PIN or JWT is required</em> for standard operation.</li>
                <li><strong>n8n:</strong> BreezeOS verifies health via public <code>/healthz</code> anonymously (status: ok). An API key is optional for future workflow trigger actions.</li>
              </ul>
            </div>
            <div className="grid grid-cols-2 gap-2 opacity-80">
              <div className="flex flex-col gap-1">
                <label className="font-bold text-gray-800 text-[11px]">Multica PIN (optional):</label>
                <input
                  type="text"
                  placeholder="Not required"
                  value={multicaPin}
                  onChange={(e) => setMulticaPin(e.target.value)}
                  className="p-1.5 border border-gray-400 bg-gray-50 text-gray-700 font-mono text-[11px]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-bold text-gray-800 text-[11px]">Multica Session JWT (optional):</label>
                <input
                  type="password"
                  placeholder="Not required"
                  value={multicaToken}
                  onChange={(e) => setMulticaToken(e.target.value)}
                  className="p-1.5 border border-gray-400 bg-gray-50 text-gray-700 font-mono text-[11px]"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1 mt-1 opacity-80">
              <label className="font-bold text-gray-800 text-[11px]">n8n API Key (optional):</label>
              <input
                type="password"
                placeholder="Optional: n8n_api_key_... (Settings → n8n API in n8n)"
                value={n8nApiKey}
                onChange={(e) => setN8nApiKey(e.target.value)}
                className="p-1.5 border border-gray-400 bg-gray-50 text-gray-700 font-mono text-[11px]"
              />
            </div>
          </div>
        )}

        {/* Tab 5: Privacy & Storage */}
        {activeTab === 'privacy' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 pb-2 border-b border-gray-400">
              <Shield className="text-teal-800" size={18} />
              <div>
                <h3 className="font-bold text-gray-900">Client-Side Isolation Policy</h3>
                <p className="text-[11px] text-gray-600">BreezeOS Master Plan §4.8 Compliance</p>
              </div>
            </div>
            <div className="bg-[#f7f3eb] p-2.5 border border-gray-400 text-gray-800 space-y-2 text-[11px]">
              <p>
                <strong>Zero Server Secrets:</strong> BreezeOS is a static client-side web application. The server hosting BreezeOS does not possess your passwords or API tokens.
              </p>
              <p>
                <strong>Browser-Local Storage:</strong> All credentials saved in this Control Panel are written strictly to this web browser&apos;s <code className="font-mono bg-gray-200 px-1">localStorage</code> on this computer.
              </p>
              <p>
                <strong>Direct HTTPS Connections:</strong> When an adapter makes a probe, the request is sent directly from your browser to your homelab HTTPS domain. Credentials are never sent through third-party proxies.
              </p>
            </div>
            <div className="pt-2 flex justify-between items-center border-t border-gray-400">
              <span className="text-[11px] text-gray-600">Need to reset this browser?</span>
              <button
                type="button"
                onClick={handleClear}
                className="px-3 py-1 bg-red-100 hover:bg-red-200 text-red-900 border border-red-400 font-bold text-[11px] flex items-center gap-1"
              >
                <Trash2 size={12} /> Clear All Stored Credentials
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Retro Dialog Footer Buttons */}
      <div className="bg-[#d9cdb8] p-2 border-t border-white flex justify-end gap-2 text-xs" data-no-drag="true">
        <button
          type="button"
          onClick={handleSave}
          className="px-4 py-1 bg-[#ede4d4] hover:bg-[#f7f0e4] active:bg-[#d0c4af] text-teal-950 font-bold border-t border-l border-white border-b border-r border-[#808080] shadow"
        >
          Save & Apply
        </button>
        <button
          type="button"
          onClick={() => {
            sound.playDing();
            onClose();
          }}
          className="px-4 py-1 bg-[#d9cdb8] hover:bg-[#ede4d4] text-gray-800 border-t border-l border-white border-b border-r border-[#808080]"
        >
          Close
        </button>
      </div>
    </div>
  );
};
