// S06/S07 terminal honest-state contracts (S06-S07-Terminals.md).
//
// Recorded evidence (R01, Service-Inventory.md): OpenCode and AGY CLI shims
// exist, but no browser-facing URL and no maintained authenticated terminal
// bridge are verified. Secure attach is unresolved.
//
// This module therefore issues no shell and performs no network call. It
// exposes (1) an honest read-only summary that reports `unknown`, and (2) the
// session state-machine contract that a future verified bridge will drive.
// A live session never appears behind an unverified bridge.

import type { SanitizedError, ServiceEnvelope } from './types.ts';
import { isoFromMs } from './types.ts';

export type AgentId = 'opencode' | 'agy';

export type TerminalEvidence = {
  agent: AgentId;
  nativeUrl: string | null;   // verified browser-facing URL, null when unresolved
  bridgeVerified: boolean;    // a maintained authenticated terminal bridge is verified
};

// R01 record: CLI shims verified, everything about attachment unresolved.
export const TERMINAL_RECORD: Record<AgentId, TerminalEvidence> = {
  opencode: { agent: 'opencode', nativeUrl: null, bridgeVerified: false },
  agy: { agent: 'agy', nativeUrl: null, bridgeVerified: false },
};

export type SessionContext = {
  bridgeVerified: boolean;
  authenticated: boolean;
};

// A session lives above the view. `jobAlive` marks the running job on the
// server; `viewAttached` marks whether this window renders it.
export type SessionState =
  | { phase: 'none'; agent: AgentId }                       // no session exists
  | { phase: 'unavailable'; error: SanitizedError }         // no verified bridge
  | { phase: 'unauthorized'; recovery: string }             // bridge present, user not authenticated
  | { phase: 'active'; agent: AgentId; viewAttached: boolean; jobAlive: boolean }
  | { phase: 'ended'; agent: AgentId };

export type SessionEvent =
  | { type: 'attach' }
  | { type: 'disconnect' }
  | { type: 'reconnect' }
  | { type: 'interrupt' }
  | { type: 'terminate'; explicit: boolean };

const NO_BRIDGE_ERROR: SanitizedError = {
  code: 'no-verified-bridge',
  message: 'No verified terminal bridge exists for this agent yet. The fixture session remains the only available view.',
  recovery: null,
};

export function reduceTerminalSession(
  state: SessionState,
  event: SessionEvent,
  ctx: SessionContext,
): SessionState {
  switch (state.phase) {
    case 'none':
      if (event.type === 'attach') {
        if (!ctx.bridgeVerified) return { phase: 'unavailable', error: NO_BRIDGE_ERROR };
        if (!ctx.authenticated) return { phase: 'unauthorized', recovery: 'retry' };
        return { phase: 'active', agent: state.agent, viewAttached: true, jobAlive: true };
      }
      // disconnect, reconnect, interrupt, terminate need an existing session.
      return state;

    case 'active':
      switch (event.type) {
        case 'disconnect':
          return { phase: 'active', agent: state.agent, viewAttached: false, jobAlive: state.jobAlive };
        case 'reconnect':
          if (!ctx.authenticated) return { phase: 'unauthorized', recovery: 'retry' };
          return { phase: 'active', agent: state.agent, viewAttached: true, jobAlive: state.jobAlive };
        case 'interrupt':
          if (!ctx.authenticated) return { phase: 'unauthorized', recovery: 'retry' };
          // Interrupt reaches the running job. The session stays alive.
          return { phase: 'active', agent: state.agent, viewAttached: state.viewAttached, jobAlive: true };
        case 'terminate':
          if (!event.explicit) return state; // explicit user action required
          return { phase: 'ended', agent: state.agent };
        case 'attach':
          return state;
      }
      return state;

    case 'unavailable':
    case 'unauthorized':
    case 'ended':
      return state;
  }
}

// Honest read-only summary. `unknown` is not zero and never renders healthy.
export function terminalSummary(): {
  appId: 'terminal';
  envelope: ServiceEnvelope<null>;
  data: { agents: Record<AgentId, { nativeUrl: string | null; attach: 'unresolved' }> };
  transformation: 'derived-from-envelope';
} {
  const envelope: ServiceEnvelope<null> = {
    serviceId: 'terminal',
    status: 'unknown',
    observedAt: isoFromMs(Date.now()),
    staleAfter: null,
    capabilities: [],
    data: null,
    error: null,
  };
  const agents = {
    opencode: { nativeUrl: TERMINAL_RECORD.opencode.nativeUrl, attach: 'unresolved' as const },
    agy: { nativeUrl: TERMINAL_RECORD.agy.nativeUrl, attach: 'unresolved' as const },
  };
  return { appId: 'terminal', envelope, data: { agents }, transformation: 'derived-from-envelope' };
}

export type TerminalCommandId = 'killmonger' | 'beszel';

const COMMAND_LABEL: Record<TerminalCommandId, string> = {
  killmonger: 'HERMES SRE AGENT (KILLMONGER)',
  beszel: 'BESZEL CLUSTER TELEMETRY',
};

// Honest report for terminal commands whose live interfaces are unverified.
// Derived from the recorded evidence (R01): the summary is `unknown`, attach
// is `unresolved`, and no native launch URL exists. It never invents a status,
// health score, metric value, or action log.
export function terminalCommandReport(id: TerminalCommandId): string {
  const summary = terminalSummary();
  const attach = summary.data.agents.opencode.attach;
  const nativeUrl = summary.data.agents.opencode.nativeUrl ?? summary.data.agents.agy.nativeUrl;
  return `[${COMMAND_LABEL[id]}] Status ${summary.envelope.status.toUpperCase()} / secure attach ${attach.toUpperCase()} / native launch ${nativeUrl ?? 'none'}. No verified interface exists, so no live status, health score, metric values, or action log are reported. This terminal is a labeled fixture. No real session is open.`;
}