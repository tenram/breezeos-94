import React, { useMemo } from 'react';
import { Layers } from 'lucide-react';
import { FixtureBadge } from '../FixtureBadge';
import { HonestStatePanel } from './HonestStatePanel';
import { createMulticaAdapter } from '../../../services/multica.ts';
import { useServiceProbe } from '../../../services/useServiceProbe.ts';

// S09: honest Multica workspace view. No capability is verified yet: R01
// verified only that the front page is reachable, so the adapter probes the
// native address and the envelope decides what renders. Projected
// project/task/run/review-link entities stay out of the UI until a recorded
// read-only probe verifies the schema. No agent identity or music metric is
// invented. Multica is an agent workspace, not a music-stem service.

const MULTICA_NATIVE_URL = 'https://multica.tenagarcia.es';

export const MulticaView: React.FC = () => {
  const nativeUrl = MULTICA_NATIVE_URL;
  const adapter = useMemo(
    () => createMulticaAdapter({ baseUrl: nativeUrl, fetch: globalThis.fetch }),
    [nativeUrl],
  );
  const { loading, result, refresh } = useServiceProbe(adapter);

  const envelope = result?.model.envelope ?? null;

  return (
    <div className="p-3 bg-[#1e2430] text-gray-200 font-mono text-xs flex flex-col gap-3 h-full overflow-y-auto">
      <FixtureBadge appId="multica" />
      <div className="flex items-center justify-between border-b border-gray-700 pb-2">
        <div className="flex items-center gap-2">
          <Layers className="text-cyan-400" size={18} />
          <div>
            <h2 className="font-bold text-sm text-cyan-300">MULTICA — AGENT WORKSPACE</h2>
            <p className="text-[10px] text-gray-400">Read-only lane · anonymous probe · product API unverified</p>
          </div>
        </div>
        {envelope && (
          <div className="flex flex-col items-end gap-0.5">
            <span className="border px-2 py-0.5 rounded text-[10px] font-bold text-gray-300 border-gray-600 bg-gray-900">
              {envelope.status.toUpperCase()}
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

      {!result && (
        <HonestStatePanel loading={loading} status={envelope?.status ?? null} message={null} recovery={null} auth={null} nativeUrl={nativeUrl} onRetry={() => void refresh()} />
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

      {envelope && envelope.status === 'ready' && (
        <div role="status" data-service-state="ready-empty" className="p-3 rounded border border-gray-700 bg-[#151922]">
          <p className="text-gray-300 text-[11px]">No verified workspace records.</p>
          <p className="text-[10px] text-gray-500 mt-1">
            Projects, tasks, runs, and review links are projected entities. They render only after a recorded read-only probe verifies the schema.
          </p>
        </div>
      )}

      <div className="mt-auto flex items-center gap-2 text-[10px] text-gray-500">
        No agent identity, avatar, or music/token metric is invented. The runtime registry keeps Multica excluded until S09 acceptance passes.
      </div>
    </div>
  );
};