import React from 'react';
import { AlertTriangle, Lock, WifiOff, RefreshCw, ExternalLink, HelpCircle } from 'lucide-react';
import type { AuthState, ServiceStatus } from '../../../services/types.ts';

// Honest service-state panel shared by the read-only views (S01/S02 section 8).
// Renders the normalized envelope state, the sanitized recovery action, and a
// probe line that separates authorization state from the response verdict.

const STATUS_LABEL: Record<ServiceStatus, string> = {
  ready: 'Ready',
  unauthorized: 'Unauthorized',
  offline: 'Offline',
  unsupported: 'Not supported',
  error: 'Error',
  unknown: 'No result yet',
};

const CHIP: Record<ServiceStatus, string> = {
  ready: 'bg-green-950 text-green-400 border-green-700',
  unauthorized: 'bg-amber-950 text-amber-300 border-amber-700',
  offline: 'bg-gray-800 text-gray-300 border-gray-600',
  unsupported: 'bg-purple-950 text-purple-300 border-purple-700',
  error: 'bg-red-950 text-red-300 border-red-700',
  unknown: 'bg-gray-900 text-gray-400 border-gray-700',
};

type Props = {
  loading: boolean;
  status: ServiceStatus | null;
  message: string | null;
  recovery: string | null;
  auth: AuthState | null;
  nativeUrl: string | null;
  onRetry: () => void;
};

export function HonestStatePanel({ loading, status, message, recovery, auth, nativeUrl, onRetry }: Props) {
  if (loading || status === null) {
    return (
      <div role="status" aria-live="polite" data-service-state="checking" className="p-3 rounded border border-gray-700 bg-[#151922] flex items-center gap-2">
        <HelpCircle size={14} className="text-gray-400" />
        <span className="text-gray-300">Checking service…</span>
      </div>
    );
  }
  const Icon = status === 'unauthorized' ? Lock : status === 'offline' ? WifiOff : status === 'unsupported' ? HelpCircle : AlertTriangle;
  const linkLabel =
    recovery === 'native-login' ? 'Sign in at the native address ↗'
      : recovery === 'native-fallback' ? 'Open native page ↗'
        : 'Open original ↗';
  return (
    <div data-service-state={status} className="p-3 rounded border border-gray-700 bg-[#151922]">
      <div className="flex items-center gap-2">
        <Icon size={14} className="text-gray-300" />
        <span className={`font-mono text-[10px] font-bold px-1.5 py-0.5 border ${CHIP[status]}`}>{STATUS_LABEL[status].toUpperCase()}</span>
      </div>
      {message && <p className="text-[11px] text-gray-400 mt-2">{message}</p>}
      <div className="flex flex-wrap gap-2 mt-3">
        <button onClick={onRetry} className="flex items-center gap-1 bg-teal-800 hover:bg-teal-700 text-teal-200 px-2 py-1 rounded border border-teal-600 text-[11px]">
          <RefreshCw size={11} /> Check again
        </button>
        {nativeUrl && (
          <a href={nativeUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 bg-[#2a2d3a] hover:bg-[#343846] text-gray-200 px-2 py-1 rounded border border-gray-600 text-[11px]">
            <ExternalLink size={11} /> {linkLabel}
          </a>
        )}
      </div>
      {auth !== null && (
        <p className="text-[9px] text-gray-500 mt-3">
          Probe: <span className="font-mono">{auth}</span> · read-only · a 200 response does not imply authorized access.
        </p>
      )}
    </div>
  );
}