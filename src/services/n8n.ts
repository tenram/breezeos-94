// S08 n8n honest-state contracts (S08-n8n.md).
//
// Recorded evidence (R01, Service-Inventory.md): the n8n /healthz endpoint
// returns 200 with {"status":"ok"}. Workflow list/execution APIs, n8n
// authentication, and real state transitions are unresolved.
//
// This module issues exactly one read-only GET probe for the verified health
// endpoint. It contains no workflow mutation API: a run can only be driven
// by a future verified authenticated action gateway. The workflow run state
// machine below is the contract that gateway will honour.

import { fetchJson, recordRequest } from './http.ts';
import type { RequestProbe, SanitizedError, ServiceEnvelope } from './types.ts';
import { isoFromMs } from './types.ts';

export type N8nHealth = { status: 'ok' };

export type N8nProbeResult = {
  envelope: ServiceEnvelope<N8nHealth | null>;
  requests: RequestProbe[];
};

const DEFAULT_FRESHNESS_MS = 60_000;
const HEALTH_PATH = '/healthz';

export async function probeN8nHealth(env: {
  baseUrl: string;
  fetch: typeof fetch;
  now?: () => number;
  freshnessMs?: number;
}): Promise<N8nProbeResult> {
  const baseUrl = env.baseUrl.replace(/\/+$/, '');
  const now = env.now ?? (() => Date.now());
  const freshnessMs = env.freshnessMs ?? DEFAULT_FRESHNESS_MS;
  const observedAtMs = now();
  const observedAt = isoFromMs(observedAtMs);

  const result = await fetchJson(env.fetch, baseUrl + HEALTH_PATH, undefined);
  const requests = [recordRequest(HEALTH_PATH, result, result.kind === 'response' ? result.probe.shape : undefined)];

  const sanitize = (code: string, message: string, recovery: string | null): N8nProbeResult => ({
    envelope: {
      serviceId: 'n8n',
      status: 'error',
      observedAt,
      staleAfter: null,
      capabilities: [],
      data: null,
      error: { code, message, recovery },
    },
    requests,
  });

  if (result.kind === 'offline') {
    return {
      envelope: {
        serviceId: 'n8n',
        status: 'offline',
        observedAt,
        staleAfter: null,
        capabilities: [],
        data: null,
        error: {
          code: 'network-unreachable',
          message: 'n8n did not respond from this network context. The service may be offline or the check may not reach it.',
          recovery: 'retry',
        },
      },
      requests,
    };
  }

  const probe = result.probe;
  if (probe.status === 401) {
    return {
      envelope: {
        serviceId: 'n8n',
        status: 'unauthorized',
        observedAt,
        staleAfter: null,
        capabilities: [],
        data: null,
        error: {
          code: 'unauthorized',
          message: 'n8n rejected this read. Sign in at the n8n address to continue.',
          recovery: 'native-login',
        },
      },
      requests,
    };
  }
  if (probe.shape === 'html') {
    return {
      envelope: {
        serviceId: 'n8n',
        status: 'unsupported',
        observedAt,
        staleAfter: null,
        capabilities: [],
        data: null,
        error: {
          code: 'not-an-api',
          message: 'This n8n address serves the web shell, not the health API, from this context.',
          recovery: 'native-fallback',
        },
      },
      requests,
    };
  }
  if (probe.status !== 200 || probe.shape === 'unexpected' || probe.shape !== 'json') {
    return sanitize('health-check-failed', 'n8n answered the health check with an unexpected result.', 'retry');
  }

  const body = probe.json as Record<string, unknown> | null;
  if (!body || typeof body !== 'object' || body.status !== 'ok') {
    return sanitize('unhealthy', 'The n8n health endpoint answered, but it did not report a healthy status.', 'retry');
  }

  return {
    envelope: {
      serviceId: 'n8n',
      status: 'ready',
      observedAt,
      staleAfter: isoFromMs(observedAtMs + freshnessMs),
      capabilities: [],
      data: { status: 'ok' },
      error: null,
    },
    requests,
  };
}

// R01 record for the read-only summary: health verified, workflow unresolved.
export function n8nSummary(): {
  appId: 'n8n';
  envelope: ServiceEnvelope<null>;
  data: {
    healthz: { recorded: boolean };
    workflow: { listApi: 'unresolved'; executionApi: 'unresolved'; auth: 'unresolved' };
  };
  transformation: 'derived-from-envelope';
} {
  const envelope: ServiceEnvelope<null> = {
    serviceId: 'n8n',
    status: 'unknown',
    observedAt: isoFromMs(Date.now()),
    staleAfter: null,
    capabilities: [],
    data: null,
    error: null,
  };
  return {
    appId: 'n8n',
    envelope,
    data: {
      healthz: { recorded: true },
      workflow: { listApi: 'unresolved', executionApi: 'unresolved', auth: 'unresolved' },
    },
    transformation: 'derived-from-envelope',
  };
}

// A verified action can only appear once its capability is verified.
export function workflowActionAvailable(capabilities: string[]): boolean {
  return capabilities.includes('n8n.run-workflow');
}

// --- Workflow run state machine (contract, not an API) ----------------------

export type WorkflowRunState =
  | { phase: 'unknown' }
  | { phase: 'requested'; idempotencyKey: string }
  | { phase: 'running'; idempotencyKey: string }
  | { phase: 'completed'; result: unknown }
  | { phase: 'failed'; error: SanitizedError }
  | { phase: 'ambiguous'; idempotencyKey: string };

export type WorkflowRunEvent =
  | { type: 'issue'; idempotencyKey: string }
  | { type: 'receipt' }
  | { type: 'result'; result: unknown }
  | { type: 'failure'; error: SanitizedError }
  | { type: 'ambiguous' }
  | { type: 'retry'; idempotencyKey: string };

export const initialWorkflowRun: WorkflowRunState = { phase: 'unknown' };

export function reduceWorkflowRun(state: WorkflowRunState, event: WorkflowRunEvent): WorkflowRunState {
  switch (state.phase) {
    case 'unknown':
      if (event.type === 'issue') return { phase: 'requested', idempotencyKey: event.idempotencyKey };
      return state;

    case 'requested': {
      if (event.type === 'receipt') return { phase: 'running', idempotencyKey: state.idempotencyKey };
      if (event.type === 'failure') return { phase: 'failed', error: event.error };
      if (event.type === 'ambiguous') return { phase: 'ambiguous', idempotencyKey: state.idempotencyKey };
      // A result without a confirmed receipt may not report completion.
      return state;
    }

    case 'running': {
      if (event.type === 'result') return { phase: 'completed', result: event.result };
      if (event.type === 'failure') return { phase: 'failed', error: event.error };
      if (event.type === 'ambiguous') return { phase: 'ambiguous', idempotencyKey: state.idempotencyKey };
      return state;
    }

    case 'ambiguous': {
      if (event.type === 'retry') return { phase: 'requested', idempotencyKey: event.idempotencyKey };
      // The user decides. No automatic transition, and never a completion.
      return state;
    }

    case 'completed':
    case 'failed':
      return state;
  }
}