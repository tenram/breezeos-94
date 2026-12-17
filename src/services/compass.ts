// S02 Compass read-only adapter (S02-Compass.md). Accepts the envelope contract
// from Contract-Specification.md section 5 and the R02 view-model shape.
//
// Observed controller state (2026-10-17, anonymous):
//   - GET /api/services -> 200 application/json, { services: [...] }, count 20.
//     Entries carry id, name, url, source, source_type, primary_tag, tags,
//     description, icon, metadata, links, panels. No status field is present.
//
// Unknown fields are preserved safely: only the known display fields are read
// and the rest of the entry is never dropped or reinterpreted destructively.

import { classifyServicesPath, fetchJson, recordRequest } from './http.ts';
import { guardLatest } from './latest.ts';
import type { AuthState, ProbeMeta, RequestProbe, SanitizedError, ServiceEnvelope, ServiceStatus } from './types.ts';
import { isoFromMs } from './types.ts';

export type CompassStatus = 'up' | 'down' | 'unknown';
export type CompassKind = 'service' | 'document' | 'unknown';

export type CompassDirectoryEntry = {
  entryId: string;
  name: string;
  kind: CompassKind;
  url: string | null;
  status: CompassStatus;
  observedAt: string;
  description: string | null;
  tags: string[];
  primaryTag: string | null;
  sourceType: string | null;
};

export type CompassViewModel = {
  appId: 'compass';
  envelope: ServiceEnvelope<CompassDirectoryEntry[]>;
  data: CompassDirectoryEntry[] | null;
  transformation: 'derived-from-envelope';
};

export type CompassAdapterEnv = {
  baseUrl: string;
  token?: string;
  fetch: typeof fetch;
  now?: () => number;
  freshnessMs?: number;
};

export type CompassResult = { model: CompassViewModel; probe: ProbeMeta };

const DEFAULT_FRESHNESS_MS = 120_000;
const SERVICES = '/api/services';

function pickUrl(v: unknown): string | null {
  if (typeof v !== 'string' || v.trim() === '') return null;
  let parsed: URL;
  try {
    parsed = new URL(v);
  } catch {
    return null;
  }
  return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? v : null;
}

function statusOf(v: unknown): CompassStatus {
  const s = String(v ?? '').toLowerCase();
  if (['up', 'online', 'healthy', 'ok'].includes(s)) return 'up';
  if (['down', 'offline', 'unreachable'].includes(s)) return 'down';
  return 'unknown';
}

function toEntry(raw: unknown, observedAt: string): CompassDirectoryEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const entryId = String(r.id ?? '');
  const name = String(r.name ?? '');
  if (!entryId && !name) return null;
  const url = pickUrl(r.url);
  const sourceType = typeof r.source_type === 'string' && r.source_type ? r.source_type : null;
  const kind: CompassKind = url && /\.(pdf|md|html?)$/i.test(url)
    ? 'document'
    : String(sourceType ?? '').toLowerCase().includes('document')
      ? 'document'
      : 'service';
  const tags = Array.isArray(r.tags) ? r.tags.filter((t): t is string => typeof t === 'string') : [];
  return {
    entryId,
    name,
    kind,
    url,
    status: statusOf(r.status),
    observedAt,
    description: typeof r.description === 'string' && r.description ? r.description : null,
    tags,
    primaryTag: typeof r.primary_tag === 'string' && r.primary_tag ? r.primary_tag : null,
    sourceType,
  };
}

export function createCompassAdapter(env: CompassAdapterEnv): { probe: () => Promise<CompassResult | null> } {
  const fetcher = env.fetch;
  const baseUrl = env.baseUrl.replace(/\/+$/, '');
  const now = env.now ?? (() => Date.now());
  const freshnessMs = env.freshnessMs ?? DEFAULT_FRESHNESS_MS;
  const token = env.token;
  const auth: AuthState = token ? 'caller-supplied' : 'anonymous';
  const run = guardLatest();

  const probe = (): Promise<CompassResult | null> => run(async (): Promise<CompassResult> => {
    const observedAtMs = now();
    const observedAt = isoFromMs(observedAtMs);
    const result = await fetchJson(fetcher, baseUrl + SERVICES, token);
    const requests: RequestProbe[] = [
      recordRequest(SERVICES, result, result.kind === 'response' ? classifyServicesPath(result.probe) : undefined),
    ];

    const make = (status: ServiceStatus, error: SanitizedError | null, data: CompassDirectoryEntry[] | null, staleAfter: string | null): CompassResult => {
      const envelope: ServiceEnvelope<CompassDirectoryEntry[]> = {
        serviceId: 'compass',
        status,
        observedAt,
        staleAfter,
        capabilities: [],
        data,
        error,
      };
      const model: CompassViewModel = { appId: 'compass', envelope, data, transformation: 'derived-from-envelope' };
      return { model, probe: { auth, requests } };
    };

    if (result.kind === 'offline') {
      return make('offline', {
        code: 'network-unreachable',
        message: 'Compass did not respond from this browser. The service may be offline or the browser may block the request.',
        recovery: 'retry',
      }, null, null);
    }
    if (result.probe.status === 401) {
      return make('unauthorized', {
        code: 'unauthorized',
        message: 'Compass rejected this read. Sign in at the native address to continue.',
        recovery: 'native-login',
      }, null, null);
    }
    if (result.probe.status !== 200 || result.probe.shape === 'unexpected') {
      return make('error', {
        code: 'directory-check-failed',
        message: 'Compass answered the directory check with an unexpected result.',
        recovery: 'retry',
      }, null, null);
    }
    if (result.probe.shape === 'html') {
      return make('unsupported', {
        code: 'not-an-api',
        message: 'This Compass address serves the web shell, not the read API, from this browser context.',
        recovery: 'native-fallback',
      }, null, null);
    }
    if (result.probe.shape !== 'json' || result.probe.json === null || typeof result.probe.json !== 'object') {
      return make('error', {
        code: 'invalid-response',
        message: 'Compass returned a payload the read adapter could not parse.',
        recovery: 'retry',
      }, null, null);
    }
    const services = (result.probe.json as Record<string, unknown>).services;
    if (!Array.isArray(services)) {
      return make('error', {
        code: 'schema-mismatch',
        message: 'Compass catalog did not include the expected services list.',
        recovery: 'retry',
      }, null, null);
    }
    const entries = services.map((s) => toEntry(s, observedAt)).filter((e): e is CompassDirectoryEntry => e !== null);
    return make('ready', null, entries, isoFromMs(observedAtMs + freshnessMs));
  });

  return { probe };
}