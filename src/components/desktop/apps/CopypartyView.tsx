import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Folder, File, Search, HardDrive, RefreshCw, ExternalLink, Clock } from 'lucide-react';
import { sound } from '../../../audio/soundEngine';
import { FixtureBadge } from '../FixtureBadge';
import { appById } from '../../../runtime/registry';
import { createCopypartyAdapter, type CopypartyEntry, type CopypartyViewModel } from '../../../services/copyparty';
import { useHomelabCredentials, openControlPanel } from '../../../runtime/credentialStore';

// S03 Copyparty honest view. The envelope status drives the presentation; the
// demo listing below is a labeled local simulation and never a live claim
// (S03-Copyparty-Spec.md sections 4, 9, 10). No upload or mutation control is
// offered: Phase 2 is read-only (spec section 5.2).

function sizeLabel(bytes: number | null): string {
  if (bytes === null) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function entryIcon(kind: CopypartyEntry['kind']) {
  return kind === 'folder' ? <Folder className="text-amber-400" size={16} /> : <File className="text-gray-400" size={16} />;
}

const DEMO_ENTRIES: CopypartyEntry[] = [
  { name: 'caribbean_ambient_stems', kind: 'folder', size: null, modifiedAt: null, url: null },
  { name: 'byte_magazine_aug94_scans', kind: 'folder', size: null, modifiedAt: null, url: null },
  { name: 'vintage_sound_effects_wav', kind: 'folder', size: null, modifiedAt: null, url: null },
  { name: 'homelab_architecture_v1.md', kind: 'file', size: 24576, modifiedAt: null, url: null },
  { name: 'tropical_sunset_4k_immich.jpg', kind: 'file', size: 5033164, modifiedAt: null, url: null },
  { name: 'caribbean_dub_master_track.wav', kind: 'file', size: 60817408, modifiedAt: null, url: null },
];

export const CopypartyView: React.FC = () => {
  const app = appById('copyparty');
  const nativeUrl = app?.nativeUrl ?? null;
  const { copypartyAuth } = useHomelabCredentials();
  const adapter = useMemo(
    () => createCopypartyAdapter({ baseUrl: nativeUrl ?? '', token: copypartyAuth, fetch }),
    [nativeUrl, copypartyAuth],
  );
  const [model, setModel] = useState<CopypartyViewModel | null>(null);
  const [loading, setLoading] = useState(true);
  const [cursor, setCursor] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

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
    <div className="flex flex-col h-full bg-[#1e2029] text-gray-200 font-mono text-xs select-none">
      <FixtureBadge appId="copyparty" />

      {/* Status banner */}
      <div className="px-2 pt-1.5 flex flex-wrap items-center gap-2 text-[10px]">
        {status === 'ready' && (
          <span className="px-1.5 py-0.5 rounded border border-emerald-700 bg-emerald-950 text-emerald-300">
            READY{stale ? ' · STALE' : ''} · {model?.envelope.observedAt ? new Date(model.envelope.observedAt).toLocaleTimeString() : ''}
          </span>
        )}
        {loading && status === 'unknown' && (
          <span className="px-1.5 py-0.5 rounded border border-gray-600 bg-gray-800 text-gray-300">
            CHECKING…
          </span>
        )}
        {status === 'unauthorized' && (
          <span className="px-1.5 py-0.5 rounded border border-amber-700 bg-amber-950 text-amber-300">
            UNAUTHORIZED — this browser cannot read the storage server. Sign in at the native address.
          </span>
        )}
        {status === 'offline' && (
          <span className="px-1.5 py-0.5 rounded border border-rose-800 bg-rose-950 text-rose-300">
            OFFLINE / BLOCKED — Copyparty did not answer from this browser.
          </span>
        )}
        {status === 'unsupported' && (
          <span className="px-1.5 py-0.5 rounded border border-gray-600 bg-gray-800 text-gray-300">
            UNSUPPORTED — this address serves the web shell, not the read API here.
          </span>
        )}
        {status === 'error' && (
          <span className="px-1.5 py-0.5 rounded border border-rose-800 bg-rose-950 text-rose-300">
            ERROR — {model?.envelope.error?.message}
          </span>
        )}
        {status === 'unauthorized' && nativeUrl && (
          <a
            href={nativeUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-cyan-700 bg-cyan-950 text-cyan-300 hover:bg-cyan-900"
          >
            <ExternalLink size={10} /> Open Copyparty login
          </a>
        )}
        {status === 'unauthorized' && (
          <button
            type="button"
            onClick={() => openControlPanel('copyparty')}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-600 bg-amber-900 text-amber-200 hover:bg-amber-800"
          >
            <span>⚙️</span> Configure Credentials
          </button>
        )}
        {status !== 'unknown' && (
          <button
            onClick={() => void load(cursor)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-gray-600 bg-gray-800 text-gray-300 hover:bg-gray-700"
          >
            <RefreshCw size={10} /> Re-check
          </button>
        )}
        {stale && (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-700 bg-amber-950 text-amber-300">
            <Clock size={10} /> DATA STALE
          </span>
        )}
      </div>

      {/* Top Address & Controls Bar */}
      <div className="bg-[#2a2d3a] p-2 border-b border-gray-700 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-1">
          <HardDrive size={16} className="text-amber-400" />
          <span className="text-gray-400 text-[11px]">LOCATION:</span>
          <div className="bg-[#151720] px-2 py-1 rounded border border-gray-700 text-cyan-300 flex-1 text-[11px]">
            {nativeUrl ?? 'unconfigured'}
          </div>
        </div>
        <div className="flex items-center gap-1 bg-[#151720] px-2 py-0.5 rounded border border-gray-700">
          <Search size={12} className="text-gray-400" />
          <input
            type="text"
            placeholder="Search demo…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-transparent border-none text-[11px] text-gray-200 focus:outline-none w-32"
          />
        </div>
      </div>

      {/* Live data table (only when a verified listing exists) */}
      {status === 'ready' && page && (
        <div className="flex-1 overflow-y-auto p-2">
          <div className="mb-1 text-[10px] text-gray-400">VERIFIED LISTING (server data)</div>
          <table className="w-full text-left text-[11px]">
            <thead>
              <tr className="border-b border-gray-700 text-gray-400 font-bold">
                <th className="pb-1 w-1/2">NAME</th>
                <th className="pb-1 w-24">SIZE</th>
                <th className="pb-1">MODIFIED</th>
                <th className="pb-1 text-right">LINK</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {page.entries.map((f, idx) => (
                <tr key={`${f.name}-${idx}`} className="hover:bg-cyan-950/40 transition-colors">
                  <td className="py-1.5 flex items-center gap-2">
                    {entryIcon(f.kind)}
                    <span className="group-hover:text-cyan-300">{f.name}</span>
                  </td>
                  <td className="py-1.5 text-gray-400">{sizeLabel(f.size)}</td>
                  <td className="py-1.5 text-gray-500">{f.modifiedAt ?? '—'}</td>
                  <td className="py-1.5 text-right">
                    {f.url ? (
                      <a href={f.url} target="_blank" rel="noreferrer" className="text-cyan-400 hover:text-cyan-300">open</a>
                    ) : (
                      <span className="text-gray-600 cursor-not-allowed" title="No verified link">disabled</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
            <span className="text-[10px] text-gray-500">{page.next ? `more pages follow` : 'last page'}</span>
          </div>
        </div>
      )}

      {/* Localized demo simulation — clearly labeled, never a live claim */}
      {status !== 'ready' && (
        <div className="flex-1 overflow-y-auto p-2">
          <div className="mb-1 text-[10px] text-amber-500">[FIXTURE / DEMO] LOCAL SIMULATION — NOT SERVER DATA</div>
          <table className="w-full text-left text-[11px]">
            <thead>
              <tr className="border-b border-gray-700 text-gray-400 font-bold">
                <th className="pb-1 w-1/2">NAME</th>
                <th className="pb-1 w-24">SIZE</th>
                <th className="pb-1">MODIFIED</th>
                <th className="pb-1 text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {DEMO_ENTRIES.filter((f) => f.name.toLowerCase().includes(searchQuery.toLowerCase())).map((f, idx) => (
                <tr key={idx} onClick={() => sound.playMouseClick()} className="hover:bg-cyan-950/40 cursor-pointer transition-colors">
                  <td className="py-1.5 flex items-center gap-2">
                    {entryIcon(f.kind)}
                    <span className="group-hover:text-cyan-300">{f.name}</span>
                  </td>
                  <td className="py-1.5 text-gray-400">{sizeLabel(f.size)}</td>
                  <td className="py-1.5 text-gray-500">{f.modifiedAt ?? '—'}</td>
                  <td className="py-1.5 text-right">
                    <span className="text-gray-600 cursor-not-allowed" title="Demo entries have no link">disabled</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Footer Info */}
      <div className="bg-[#151720] px-3 py-1 border-t border-gray-800 text-[10px] text-gray-400 flex items-center justify-between">
        <span>Copyparty — read-only phase 2 (no upload, move, or delete)</span>
        <span>capabilities: none verified</span>
      </div>
    </div>
  );
};