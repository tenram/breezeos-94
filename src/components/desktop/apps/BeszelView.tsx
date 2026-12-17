import React, { useMemo } from 'react';
import { Server, Cpu, Activity, HardDrive, Thermometer, Mail } from 'lucide-react';
import { FixtureBadge } from '../FixtureBadge';
import { HonestStatePanel } from './HonestStatePanel';
import { createBeszelAdapter, type BeszelHost } from '../../../services/beszel.ts';
import { useServiceProbe } from '../../../services/useServiceProbe.ts';
import { appById } from '../../../runtime/registry.ts';
import { useHomelabCredentials, openControlPanel } from '../../../runtime/credentialStore.ts';

// S01: honest Beszel view. No synthetic metrics. The adapter probes the read
// API; the envelope decides what renders. An empty host list is shown as
// "no verified telemetry", never as zero measurements.

function SegBar({ level }: { level: number }) {
  const on = Math.max(0, Math.min(10, Math.round(level / 10)));
  return (
    <div className="breeze-segbar" role="img" aria-label={`${level}%`}>
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className={`breeze-seg ${i < on ? (i >= 8 ? 'seg-warn' : i >= 6 ? 'seg-amber' : 'seg-on') : ''}`} />
      ))}
    </div>
  );
}

function MetricRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: number | null }) {
  return (
    <div className="bg-[#151922] p-2 rounded border border-gray-700">
      <div className="flex items-center justify-between text-gray-400 text-[11px] mb-1">
        <span className="flex items-center gap-1">{icon} {label}</span>
        <span className="text-gray-200 font-bold font-mono">
          {value === null ? 'unknown' : `${value}%`}
        </span>
      </div>
      <SegBarOrUnknown value={value} />
    </div>
  );
}

function SegBarOrUnknown({ value }: { value: number | null }) {
  if (value === null || !Number.isFinite(value)) {
    return <span className="text-[9px] text-gray-500">no value recorded</span>;
  }
  return <SegBar level={value} />;
}

function HostCard({ host }: { host: BeszelHost }) {
  const statusText = host.status === 'up' ? 'UP' : host.status === 'down' ? 'DOWN' : 'UNKNOWN';
  const statusClass = host.status === 'up' ? 'text-green-400 border-green-700 bg-green-950' : host.status === 'down' ? 'text-red-400 border-red-700 bg-red-950' : 'text-gray-400 border-gray-700 bg-gray-900';
  return (
    <div className="border border-gray-700 bg-[#151922] rounded p-2">
      <div className="flex items-center justify-between mb-2">
        <span className="text-cyan-300 font-bold text-[11px]">{host.name}</span>
        <span className={`font-mono text-[9px] font-bold px-1 border ${statusClass}`}>{statusText}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <MetricRow icon={<Cpu size={11} className="text-cyan-400" />} label="CPU" value={host.metrics.cpuPct} />
        <MetricRow icon={<Activity size={11} className="text-emerald-400" />} label="RAM" value={host.metrics.memPct} />
        <MetricRow icon={<HardDrive size={11} className="text-amber-400" />} label="Disk" value={host.metrics.diskPct} />
        <div className="bg-[#151922] p-2 rounded border border-gray-700">
          <div className="flex items-center justify-between text-gray-400 text-[11px] mb-1">
            <span className="flex items-center gap-1"><Thermometer size={11} className="text-indigo-400" /> Temp</span>
            <span className="text-gray-200 font-bold font-mono">
              {host.metrics.tempC === null ? 'unknown' : `${Number(host.metrics.tempC).toFixed(0)}°C`}
            </span>
          </div>
          {host.metrics.tempC === null ? <span className="text-[9px] text-gray-500">no value recorded</span> : <SegBar level={Math.max(0, Math.min(100, host.metrics.tempC))} />}
        </div>
      </div>
    </div>
  );
}

export const BeszelView: React.FC = () => {
  const app = appById('beszel');
  const nativeUrl = app?.nativeUrl ?? 'https://beszel.tenagarcia.es';
  const { credentials } = useHomelabCredentials();
  const adapter = useMemo(
    () => createBeszelAdapter({ baseUrl: nativeUrl, token: credentials.beszelToken, fetch: globalThis.fetch }),
    [nativeUrl, credentials.beszelToken],
  );
  const { loading, result, refresh } = useServiceProbe(adapter);

  const envelope = result?.model.envelope ?? null;
  const stale = envelope?.staleAfter ? Date.now() > new Date(envelope.staleAfter).getTime() : false;

  return (
    <div className="p-3 bg-[#1e2430] text-gray-200 font-mono text-xs flex flex-col gap-3 h-full overflow-y-auto">
      <FixtureBadge appId="beszel" />
      <div className="flex items-center justify-between border-b border-gray-700 pb-2">
        <div className="flex items-center gap-2">
          <Server className="text-cyan-400" size={18} />
          <div>
            <h2 className="font-bold text-sm text-cyan-300">BESZEL — HOST MONITORING</h2>
            <p className="text-[10px] text-gray-400">Read-only lane · anonymous probe unless a token is supplied</p>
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
            <div role="status" data-service-state="ready-empty" className="p-3 rounded border border-gray-700 bg-[#151922]">
              <p className="text-gray-300 text-[11px]">No verified host telemetry records.</p>
              <p className="text-[10px] text-gray-500 mt-1">
                The read endpoint returned an empty record set in this lane. PocketBase requires an authenticated admin or user token to expose system stats.
              </p>
              <button
                type="button"
                onClick={() => openControlPanel('beszel')}
                className="mt-2.5 px-2.5 py-1 bg-teal-900/80 hover:bg-teal-800 text-teal-200 border border-teal-600 rounded text-[11px] flex items-center gap-1.5"
              >
                <span>⚙️</span> Configure PocketBase Token in Control Panel
              </button>
            </div>
          ) : (
            <div className="grid gap-2">
              {(envelope.data ?? []).map((h) => <HostCard key={h.hostId} host={h} />)}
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
        <Mail size={11} /> Host list, history, and metric freshness stay unverified until a recorded read-only probe of the real API passes acceptance.
      </div>
    </div>
  );
};