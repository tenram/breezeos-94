import React from 'react';
import { Layers, Sliders, Zap, ShieldQuestion } from 'lucide-react';
import { FixtureBadge } from '../FixtureBadge';
import { n8nSummary } from '../../../services/n8n';
import { studioPanels } from '../../../services/studio';
import { MulticaView } from './MulticaView';

// Honest studio (D14, S08, S09). The studio is a labeled fixture: n8n
// workflow execution has no verified capability (only /healthz is recorded)
// and Multica has no runtime registry entry until S09 acceptance passes.
// The panel set and titles come from studioPanels() so the honesty tests
// guard exactly what renders. MulticaView is embedded as the honest Multica
// lane; no stem mixer, BPM, key, or live music metric is fabricated.

function N8nPanel({ lane }: { lane: ReturnType<typeof n8nSummary> }) {
  return (
    <div className="px-3 py-2 text-[10px] space-y-1.5">
      <p className="text-gray-400">
        Health endpoint: <span className="text-emerald-400 font-bold">verified</span>
        {lane.data.healthz.recorded ? ' · /healthz answered ok' : ''}.
      </p>
      <p className="text-gray-400">
        Workflow list API: <span className="text-amber-300 font-bold">{lane.data.workflow.listApi}</span>
        <span className="text-gray-500"> · </span>
        Execution API: <span className="text-amber-300 font-bold">{lane.data.workflow.executionApi}</span>
        <span className="text-gray-500"> · </span>
        Authentication: <span className="text-amber-300 font-bold">{lane.data.workflow.auth}</span>.
      </p>
      <p className="text-gray-500">
        No workflow name or run metric is listed: n8n workflow APIs are unresolved and no authenticated interface is verified.
      </p>
      <div className="flex items-start gap-1.5 text-[10px] text-amber-300/90 bg-amber-950/40 border border-amber-900/50 rounded px-2 py-1.5">
        <ShieldQuestion size={12} className="mt-0.5 shrink-0" />
        <span>This studio is a labeled fixture. No n8n run is ever issued.</span>
      </div>
    </div>
  );
}

export const StudioView: React.FC = () => {
  const panels = studioPanels();
  const lane = n8nSummary();

  return (
    <div className="flex flex-col h-full bg-[#161a22] text-gray-200 font-mono text-xs select-none overflow-y-auto">
      <FixtureBadge appId="studio" />
      {/* Top Banner */}
      <div className="bg-[#1f2430] p-2.5 border-b border-gray-700 flex items-center gap-2">
        <Sliders className="text-purple-400" size={18} />
        <div>
          <h2 className="font-bold text-sm text-purple-300">RECORDING STUDIO</h2>
          <p className="text-[10px] text-gray-400">n8n Orchestration Engine · Multica Agent Workspace</p>
        </div>
      </div>

      <div className="flex-1 p-3 space-y-3">
        {panels.map((panel) => (
          <section key={panel.key} aria-label={panel.title} className="bg-[#11131a] rounded-lg border border-gray-800">
            <div className="px-3 py-1.5 flex items-center justify-between border-b border-gray-800">
              <div className="flex items-center gap-1.5">
                {panel.key === 'multica'
                  ? <Layers size={14} className="text-cyan-400" />
                  : <Zap size={14} className="text-cyan-400" />}
                <span className="font-bold text-cyan-300 text-[11px]">{panel.title}</span>
              </div>
              <span className="uppercase text-[9px] font-bold border px-1.5 py-0.5 rounded bg-gray-900 text-gray-400 border-gray-700">
                {panel.capabilityVerified ? 'verified' : 'unresolved'} · no live data claimed
              </span>
            </div>
            <p className="px-3 py-1 text-[10px] text-gray-500">{panel.subtitle}</p>
            {panel.key === 'multica' ? (
              <MulticaView />
            ) : (
              <N8nPanel lane={lane} />
            )}
          </section>
        ))}
      </div>
    </div>
  );
};