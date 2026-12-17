import React, { useMemo } from 'react';
import { Users } from 'lucide-react';
import { FixtureBadge } from '../FixtureBadge';
import { createMunderState } from '../../../services/munder.ts';

// S10: honest Munder-Difflin view. No address and no interface evidence
// exist, so no adapter probe runs and no entity, avatar, or status is
// invented. The view shows the unresolved state (unknown is not zero) and
// keeps the fixture label. There is no fallback URL to invent.

export const MunderView: React.FC = () => {
  const model = useMemo(() => createMunderState(), []);
  const envelope = model.envelope;

  return (
    <div className="p-3 bg-[#1e2430] text-gray-200 font-mono text-xs flex flex-col gap-3 h-full overflow-y-auto">
      <FixtureBadge appId="munder" />
      <div className="flex items-center justify-between border-b border-gray-700 pb-2">
        <div className="flex items-center gap-2">
          <Users className="text-amber-400" size={18} />
          <div>
            <h2 className="font-bold text-sm text-amber-300">MUNDER-DIFFLIN — MULTI-AGENT OFFICE FLOOR</h2>
            <p className="text-[10px] text-gray-400">Unresolved service · no verified address or interface</p>
          </div>
        </div>
        <span className="border px-2 py-0.5 rounded text-[10px] font-bold text-gray-400 border-gray-700 bg-gray-900">
          UNRESOLVED
        </span>
      </div>

      <div data-service-state={envelope.status} className="p-3 rounded border border-gray-700 bg-[#151922]">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 border bg-gray-900 text-gray-400 border-gray-700">
            NO RESULT YET
          </span>
        </div>
        <p className="text-[11px] text-gray-400 mt-2">{envelope.error?.message ?? null}</p>
        <p className="text-[9px] text-gray-500 mt-3">
          Unknown is not zero. No discovery evidence exists, so no action is offered and no entity is shown.
        </p>
      </div>

      <div className="mt-auto flex items-center gap-2 text-[10px] text-gray-500">
        Every agent, station, and status maps to a verified entity before it renders. Until S10 records discovery evidence, none do.
      </div>
    </div>
  );
};