import React, { useMemo } from 'react';
import { Compass, ExternalLink, Tag, FolderOpen } from 'lucide-react';
import { FixtureBadge } from '../FixtureBadge';
import { HonestStatePanel } from './HonestStatePanel';
import { createCompassAdapter, type CompassDirectoryEntry } from '../../../services/compass.ts';
import { useServiceProbe } from '../../../services/useServiceProbe.ts';
import { appById } from '../../../runtime/registry.ts';

// S02: Compass read-only directory view. Renders the sanitized catalog entries
// the adapter mapped from the verified /api/services route. Unknown status is
// unknown, never up. Missing or unsafe urls render disabled.

function EntryRow({ entry }: { entry: CompassDirectoryEntry }) {
  const statusText = entry.status === 'up' ? 'UP' : entry.status === 'down' ? 'DOWN' : 'UNKNOWN';
  const statusClass = entry.status === 'up' ? 'text-green-400 border-green-700 bg-green-950' : entry.status === 'down' ? 'text-red-400 border-red-700 bg-red-950' : 'text-gray-500 border-gray-700 bg-gray-900';
  const kindText = entry.kind === 'document' ? 'DOC' : entry.kind === 'service' ? 'SVC' : '?';
  return (
    <div className="border border-gray-700 bg-[#151922] rounded p-2 flex items-start justify-between gap-2">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className={`font-mono text-[8px] font-bold px-1 border ${kindText === 'SVC' ? 'text-teal-300 border-teal-700 bg-teal-950' : 'text-purple-300 border-purple-700 bg-purple-950'}`}>{kindText}</span>
          <span className="text-cyan-300 font-bold text-[11px]">{entry.name}</span>
        </div>
        {entry.description && <p className="text-[10px] text-gray-400 mt-0.5 truncate" title={entry.description}>{entry.description}</p>}
        {entry.primaryTag && (
          <p className="flex items-center gap-1 text-[9px] text-amber-300 mt-1">
            <Tag size={9} /> {entry.primaryTag}
          </p>
        )}
        {entry.tags.length > 0 && (
          <p className="flex flex-wrap gap-1 mt-1">
            {entry.tags.slice(0, 6).map((t) => (
              <span key={t} className="text-[8px] text-gray-400 border border-gray-700 bg-gray-900 px-1 rounded">{t}</span>
            ))}
          </p>
        )}
      </div>
      <div className="flex flex-col items-end gap-1 shrink-0">
        <span className={`font-mono text-[9px] font-bold px-1 border ${statusClass}`}>{statusText}</span>
        {entry.url ? (
          <a
            href={entry.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-[9px] text-cyan-300 hover:text-cyan-200"
          >
            <ExternalLink size={9} /> open
          </a>
        ) : (
          <span className="text-[9px] text-gray-600" title="No verified link">disabled</span>
        )}
      </div>
    </div>
  );
}

export const CompassView: React.FC = () => {
  const app = appById('compass');
  const nativeUrl = app?.nativeUrl ?? 'https://compass.tenagarcia.es/';
  const adapter = useMemo(
    () => createCompassAdapter({ baseUrl: nativeUrl, fetch: globalThis.fetch }),
    [nativeUrl],
  );
  const { loading, result, refresh } = useServiceProbe(adapter);

  const envelope = result?.model.envelope ?? null;
  const stale = envelope?.staleAfter ? Date.now() > new Date(envelope.staleAfter).getTime() : false;

  return (
    <div className="p-3 bg-[#1e2430] text-gray-200 font-mono text-xs flex flex-col gap-3 h-full overflow-y-auto">
      <FixtureBadge appId="compass" />
      <div className="flex items-center justify-between border-b border-gray-700 pb-2">
        <div className="flex items-center gap-2">
          <Compass className="text-cyan-400" size={18} />
          <div>
            <h2 className="font-bold text-sm text-cyan-300">COMPASS — SERVICE DIRECTORY</h2>
            <p className="text-[10px] text-gray-400">Read-only catalog · anonymous probe unless a token is supplied</p>
          </div>
        </div>
        {envelope && (
          <div className="flex flex-col items-end gap-0.5">
            <span className={`flex items-center gap-1 border px-2 py-0.5 rounded text-[10px] font-bold ${stale ? 'text-amber-300 border-amber-700 bg-amber-950' : 'text-green-400 border-green-700 bg-green-950'}`}>
              {stale ? 'STALE' : envelope.status.toUpperCase()}
            </span>
            {envelope.observedAt && <span className="text-[9px] text-gray-500">observed {new Date(envelope.observedAt).toLocaleTimeString()}</span>}
            <button
              onClick={() => void refresh()}
              className="self-end text-[9px] px-1.5 py-0.5 bg-[#2a2d3a] hover:bg-[#343846] text-gray-300 border border-gray-600 rounded"
            >
              RE-CHECK
            </button>
          </div>
        )}
      </div>

      {!result && <HonestStatePanel loading={loading} status={envelope?.status ?? null} message={null} recovery={null} auth={null} nativeUrl={nativeUrl} onRetry={() => void refresh()} />}

      {result && envelope && envelope.status === 'ready' && (
        <>
          {envelope.error && (
            <div role="status" className="text-[10px] text-amber-300 bg-amber-950/60 p-2 rounded border border-amber-800">
              {envelope.error.message}
            </div>
          )}
          {(envelope.data ?? []).length === 0 ? (
            <div role="status" className="p-3 rounded border border-gray-700 bg-[#151922] text-[11px] text-gray-400">
              The directory returned no entries for this lane.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="flex items-center gap-1 text-[10px] text-gray-500">
                <FolderOpen size={11} /> {envelope.data!.length} entries · unknown fields preserved as reported
              </p>
              {(envelope.data ?? []).map((e) => <EntryRow key={e.entryId} entry={e} />)}
            </div>
          )}
          <p className="text-[9px] text-gray-500">
            Status, HTTP code, content type, response shape, and authorization state are recorded separately. Read-only.
          </p>
        </>
      )}

      {envelope && envelope.status !== 'ready' && (
        <HonestStatePanel
          loading={loading}
          status={envelope.status}
          message={envelope.error?.message ?? null}
          recovery={envelope.error?.recovery ?? null}
          auth={result?.probe.auth ?? null}
          nativeUrl={nativeUrl}
          onRetry={() => void refresh()}
        />
      )}

      <div className="mt-auto flex items-center gap-2 text-[10px] text-gray-500">
        <Tag size={11} /> Import, update, and delete capabilities stay out of scope until separate bounded action tickets pass.
      </div>
    </div>
  );
};