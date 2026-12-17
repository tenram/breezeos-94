// S09 Multica read-only adapter (S09-Multica-Spec.md). Accepts the envelope
// contract from Contract-Specification.md section 5 and the R02 view-model
// shape.
//
// Verified by R01: the HTTPS endpoint https://multica.tenagarcia.es is
// reachable and the front page returns HTTP 200. The product API, the entity
// schema, the authentication model, and per-account visibility are all
// unresolved. Multica is an agent workspace, not a music-stem service.
//
// The adapter therefore claims no capability. A web-shell HTML response maps
// to 'unsupported' with a native-fallback recovery. Projected entity fields
// stay types only: no workspace entity, agent identity, or music/token metric
// is invented from an unverified response shape.

import { fetchJson, recordRequest } from './http.ts';
import { guardLatest } from './latest.ts';
import type { AuthState, ProbeMeta, RequestProbe, SanitizedError, ServiceEnvelope, ServiceStatus } from './types.ts';
import { isoFromMs } from './types.ts';

export type MulticaProject = { id: string; name: string };
export type MulticaTask = { id: string; project: string; title: string; state: string | null };
export type MulticaRun = { id: string; workflow: string; state: string | null };
export type MulticaReviewLink = { id: string; url: string; project: string };

// Projected entity set (S09 section 6). An agent is excluded: no identity,
// avatar, or status is invented. The concrete upstream field set is
// evidence-required and stays empty until a verified source records it.
// An entity id carries the `multica:` namespace prefix (R02 section 6).
export type MulticaWorkspaceData = {
  projects: MulticaProject[];
  tasks: MulticaTask[];
  runs: MulticaRun[];
  reviewLinks: MulticaReviewLink[];
};

export type MulticaViewModel = {
  appId: 'multica';
  envelope: ServiceEnvelope<MulticaWorkspaceData>;
  data: MulticaWorkspaceData | null;
  transformation: 'derived-from-envelope';
};

export type MulticaAdapterEnv = {
  baseUrl: string;
  fetch: typeof fetch;
  now?: () => number;
};

export type MulticaResult = { model: MulticaViewModel; probe: ProbeMeta };

export function createMulticaAdapter(env: MulticaAdapterEnv): { probe: () => Promise<MulticaResult | null> } {
  const fetcher = env.fetch;
  const baseUrl = env.baseUrl.replace(/\/+$/, '');
  const now = env.now ?? (() => Date.now());
  const auth: AuthState = 'anonymous';
  const run = guardLatest();

  const probe = (): Promise<MulticaResult | null> => run(async (): Promise<MulticaResult> => {
    const observedAtMs = now();
    const observedAt = isoFromMs(observedAtMs);
    const result = await fetchJson(fetcher, baseUrl, undefined);
    const requests: RequestProbe[] = [recordRequest('/', result)];

    const make = (status: ServiceStatus, error: SanitizedError | null, data: MulticaWorkspaceData | null, staleAfter: string | null): MulticaResult => {
      const envelope: ServiceEnvelope<MulticaWorkspaceData> = {
        serviceId: 'multica',
        status,
        observedAt,
        staleAfter,
        capabilities: [],
        data,
        error,
      };
      const model: MulticaViewModel = { appId: 'multica', envelope, data, transformation: 'derived-from-envelope' };
      return { model, probe: { auth, requests } };
    };

    if (result.kind === 'offline') {
      return make('offline', {
        code: 'network-unreachable',
        message: 'Multica did not respond from this browser. The service may be offline or the browser may block the request.',
        recovery: 'retry',
      }, null, null);
    }
    if (result.probe.status === 401) {
      return make('unauthorized', {
        code: 'unauthorized',
        message: 'Multica rejected this read. Sign in at the native address to continue.',
        recovery: 'native-login',
      }, null, null);
    }
    if (result.probe.status !== 200 || result.probe.shape === 'unexpected') {
      return make('error', {
        code: 'workspace-check-failed',
        message: 'Multica answered the workspace check with an unexpected result.',
        recovery: 'retry',
      }, null, null);
    }
    if (result.probe.shape === 'html') {
      return make('unsupported', {
        code: 'not-an-api',
        message: 'This Multica address serves the web shell, not a verified read API, from this browser context.',
        recovery: 'native-fallback',
      }, null, null);
    }
    // Any non-HTML body is an unverified shape. The adapter never invents a
    // schema or entity from it; data stays null until a probe records one.
    return make('error', {
      code: 'schema-unverified',
      message: 'Multica returned a payload with no verified read schema yet. No workspace data is claimed.',
      recovery: 'retry',
    }, null, null);
  });

  return { probe };
}