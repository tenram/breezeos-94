import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Video, Layers, RefreshCw, ExternalLink, Clock } from 'lucide-react';
import { sound } from '../../../audio/soundEngine';
import { FixtureBadge } from '../FixtureBadge';
import { appById } from '../../../runtime/registry';
import { createImmichAdapter, type ImmichAlbum, type ImmichViewModel } from '../../../services/immich';
import { useHomelabCredentials, openControlPanel } from '../../../runtime/credentialStore';

// S04 Immich honest view. The envelope status drives the presentation; the demo
// grid below is a labeled local simulation and never a live claim
// (S04-Immich-Spec.md sections 4, 9, 10). Thumbnails render only from verified
// URLs; anything else shows an honest unavailable state (spec section 8 rule 1).

const DEMO_ALBUMS: Array<{ title: string; date: string; type: 'image' | 'video'; color: string }> = [
  { title: 'Turquoise Bay Reef', date: 'OCT 14, 2026', type: 'image', color: 'from-cyan-600 to-teal-800' },
  { title: 'Palm Silhouettes at Sunset', date: 'OCT 12, 2026', type: 'image', color: 'from-amber-600 to-rose-900' },
  { title: '486 DX2 Beige Tower Restoration', date: 'OCT 10, 2026', type: 'image', color: 'from-stone-600 to-stone-800' },
  { title: 'Waves Lapping White Sand', date: 'OCT 08, 2026', type: 'video', color: 'from-blue-600 to-emerald-700' },
];

function AlbumTile({ album }: { album: ImmichAlbum }) {
  const [failed, setFailed] = useState(false);
  const url = album.coverThumbnailUrl && !failed ? album.coverThumbnailUrl : null;
  return (
    <div className="rounded-lg overflow-hidden border border-gray-800 bg-gray-900 flex flex-col">
      <div className="h-32 bg-gray-950 flex items-center justify-center relative">
        {url ? (
          <img src={url} alt={`Cover of ${album.name}`} className="w-full h-full object-cover" onError={() => setFailed(true)} />
        ) : (
          <div className="flex flex-col items-center gap-1 text-gray-600">
            <Image size={24} />
            <span className="text-[9px] font-mono">thumbnail unavailable</span>
          </div>
        )}
      </div>
      <div className="p-2 bg-[#171a22] flex-1 flex flex-col justify-between">
        <h3 className="font-bold text-gray-200 text-[11px] truncate">{album.name}</h3>
        <span className="text-[10px] text-gray-400 mt-1">{album.photoCount === null ? 'count not reported' : `${album.photoCount} photos`}</span>
      </div>
    </div>
  );
}

export const ImmichView: React.FC = () => {
  const app = appById('immich');
  const nativeUrl = app?.nativeUrl ?? null;
  const { credentials } = useHomelabCredentials();
  const adapter = useMemo(
    () => createImmichAdapter({ baseUrl: nativeUrl ?? '', token: credentials.immichApiKey, fetch }),
    [nativeUrl, credentials.immichApiKey],
  );
  const [model, setModel] = useState<ImmichViewModel | null>(null);
  const [loading, setLoading] = useState(true);
  const [cursor, setCursor] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'albums' | 'demo'>('albums');

  const load = useCallback(async (nextCursor: string | null) => {
    setLoading(true);
    try {
      const res = await adapter.probe(nextCursor ?? null);
      if (res) {
        setModel(res.model);
        setCursor(nextCursor);
      }
    } catch {
      // The adapter normalizes its own outcomes; keep the last accepted state.
    } finally {
      setLoading(false);
    }
  }, [adapter]);

  useEffect(() => {
    void load(null);
  }, [load]);

  const status = model?.envelope.status ?? 'unknown';
  const page = model?.envelope.data ?? null;
  const stale = (() => {
    if (!model?.envelope.staleAfter) return false;
    const at = Date.parse(model.envelope.staleAfter);
    return Number.isFinite(at) && Date.now() > at;
  })();

  return (
    <div className="flex flex-col h-full bg-[#13161c] text-gray-200 font-sans text-xs select-none">
      <FixtureBadge appId="immich" />

      {/* Status banner */}
      <div className="px-2 pt-1.5 flex flex-wrap items-center gap-2 text-[10px]">
        {status === 'ready' && (
          <span className="px-1.5 py-0.5 rounded border border-emerald-700 bg-emerald-950 text-emerald-300 font-mono">
            READY{stale ? ' · STALE' : ''} · {model?.envelope.observedAt ? new Date(model.envelope.observedAt).toLocaleTimeString() : ''}
          </span>
        )}
        {loading && status === 'unknown' && (
          <span className="px-1.5 py-0.5 rounded border border-gray-600 bg-gray-800 text-gray-300 font-mono">CHECKING…</span>
        )}
        {status === 'unauthorized' && (
          <span className="px-1.5 py-0.5 rounded border border-amber-700 bg-amber-950 text-amber-300 font-mono">
            UNAUTHORIZED — this browser cannot read the media vault. Sign in at the native address.
          </span>
        )}
        {status === 'offline' && (
          <span className="px-1.5 py-0.5 rounded border border-rose-800 bg-rose-950 text-rose-300 font-mono">
            OFFLINE / BLOCKED — Immich did not answer from this browser.
          </span>
        )}
        {status === 'unsupported' && (
          <span className="px-1.5 py-0.5 rounded border border-gray-600 bg-gray-800 text-gray-300 font-mono">
            UNSUPPORTED — this address serves the login page or web shell, not the read API here.
          </span>
        )}
        {status === 'error' && (
          <span className="px-1.5 py-0.5 rounded border border-rose-800 bg-rose-950 text-rose-300 font-mono">
            ERROR — {model?.envelope.error?.message}
          </span>
        )}
        {status === 'unauthorized' && nativeUrl && (
          <a
            href={nativeUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-cyan-700 bg-cyan-950 text-cyan-300 font-mono hover:bg-cyan-900"
          >
            <ExternalLink size={10} /> Open Immich login
          </a>
        )}
        {status === 'unauthorized' && (
          <button
            type="button"
            onClick={() => openControlPanel('immich')}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-600 bg-amber-900 text-amber-200 font-mono hover:bg-amber-800"
          >
            <span>⚙️</span> Configure API Key
          </button>
        )}
        {status !== 'unknown' && (
          <button
            onClick={() => void load(cursor)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-gray-600 bg-gray-800 text-gray-300 font-mono hover:bg-gray-700"
          >
            <RefreshCw size={10} /> Re-check
          </button>
        )}
        {stale && (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-700 bg-amber-950 text-amber-300 font-mono">
            <Clock size={10} /> DATA STALE
          </span>
        )}
      </div>

      {/* Top Header */}
      <div className="bg-[#1b2029] p-2.5 border-b border-gray-700 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-gradient-to-tr from-cyan-500 to-emerald-400 flex items-center justify-center font-bold text-black text-xs">
            I
          </div>
          <div>
            <h2 className="font-bold text-sm text-cyan-300">IMMICH — MEDIA VAULT</h2>
            <p className="text-[10px] text-gray-400">{nativeUrl ?? 'unconfigured'}</p>
          </div>
        </div>
        <div className="flex items-center gap-1 bg-[#10141b] p-0.5 rounded border border-gray-800 text-[11px]">
          <button
            onClick={() => {
              sound.playMouseClick();
              setActiveTab('albums');
            }}
            className={`px-3 py-1 rounded transition-colors ${activeTab === 'albums' ? 'bg-cyan-700 text-white font-bold' : 'text-gray-400 hover:text-white'}`}
          >
            Albums
          </button>
          <button
            onClick={() => {
              sound.playMouseClick();
              setActiveTab('demo');
            }}
            className={`px-3 py-1 rounded transition-colors ${activeTab === 'demo' ? 'bg-cyan-700 text-white font-bold' : 'text-gray-400 hover:text-white'}`}
          >
            Demo
          </button>
        </div>
      </div>

      {/* Verified album grid (only when a verified listing exists) */}
      {status === 'ready' && page && activeTab === 'albums' && (
        <div className="flex-1 overflow-y-auto p-3">
          <div className="mb-1 text-[10px] text-emerald-500 font-mono">VERIFIED ALBUMS (server data)</div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {page.albums.map((album) => <AlbumTile key={album.id} album={album} />)}
          </div>
          <div className="flex items-center gap-2 mt-2">
            <button
              disabled={cursor === null}
              onClick={() => void load(null)}
              className="px-2 py-0.5 rounded border border-gray-600 bg-gray-800 text-gray-300 hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              ← First
            </button>
            <button
              disabled={!page.next}
              onClick={() => void load(page.next)}
              className="px-2 py-0.5 rounded border border-gray-600 bg-gray-800 text-gray-300 hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next →
            </button>
            <span className="text-[10px] text-gray-500">{page.next ? 'more pages follow' : 'last page'}</span>
          </div>
        </div>
      )}

      {/* Localized demo simulation — clearly labeled, never a live claim */}
      {status !== 'ready' && activeTab === 'albums' && (
        <div className="flex-1 overflow-y-auto p-3">
          <div className="mb-1 text-[10px] text-amber-500 font-mono">[FIXTURE / DEMO] LOCAL SIMULATION — NOT SERVER DATA</div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {DEMO_ALBUMS.map((photo, i) => (
              <div key={i} onClick={() => sound.playMouseClick()} className="group rounded-lg overflow-hidden border border-gray-800 bg-gray-900 cursor-pointer flex flex-col">
                <div className={`h-32 bg-gradient-to-br ${photo.color} flex items-center justify-center relative p-3`}>
                  {photo.type === 'video' ? <Video className="text-white/40" size={32} /> : <Image className="text-white/40" size={32} />}
                  <div className="absolute top-2 right-2 bg-black/60 backdrop-blur px-1.5 py-0.5 rounded text-[9px] text-gray-300 font-mono">
                    {photo.type.toUpperCase()}
                  </div>
                </div>
                <div className="p-2 bg-[#171a22] flex-1 flex flex-col justify-between">
                  <h3 className="font-bold text-gray-200 text-[11px] group-hover:text-cyan-300 truncate">{photo.title}</h3>
                  <span className="text-[10px] text-gray-400 mt-1">{photo.date}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'demo' && (
        <div className="flex-1 overflow-y-auto p-3">
          <div className="mb-1 text-[10px] text-amber-500 font-mono">[FIXTURE / DEMO] LOCAL SIMULATION — NOT SERVER DATA</div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {DEMO_ALBUMS.map((photo, i) => (
              <div key={i} onClick={() => sound.playMouseClick()} className="group rounded-lg overflow-hidden border border-gray-800 bg-gray-900 cursor-pointer flex flex-col">
                <div className={`h-32 bg-gradient-to-br ${photo.color} flex items-center justify-center relative p-3`}>
                  {photo.type === 'video' ? <Video className="text-white/40" size={32} /> : <Image className="text-white/40" size={32} />}
                  <div className="absolute top-2 right-2 bg-black/60 backdrop-blur px-1.5 py-0.5 rounded text-[9px] text-gray-300 font-mono">
                    {photo.type.toUpperCase()}
                  </div>
                </div>
                <div className="p-2 bg-[#171a22] flex-1 flex flex-col justify-between">
                  <h3 className="font-bold text-gray-200 text-[11px] group-hover:text-cyan-300 truncate">{photo.title}</h3>
                  <span className="text-[10px] text-gray-400 mt-1">{photo.date}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Footer Info */}
      <div className="bg-[#151720] px-3 py-1 border-t border-gray-800 text-[10px] text-gray-400 flex items-center justify-between">
        <span>Immich — read-only phase 2 (no upload or edit)</span>
        <span className="flex items-center gap-1"><Layers size={10} /> capabilities: none verified</span>
      </div>
    </div>
  );
};