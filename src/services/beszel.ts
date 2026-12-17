// S01 Beszel read-only adapter (S01-Beszel.md). Accepts the envelope contract
// from Contract-Specification.md section 5 and the R02 view-model shape.
//
// Observed controller state (2026-10-17, anonymous):
//   - GET /api/health                      -> 200 json { message, code, data }
//   - GET /api/collections/systems/records -> 200 PocketBase envelope, items []
//   - GET /api/collections/system_stats/records -> 200 PocketBase envelope, items []
//
// The adapter never treats a 200 as authorization, and it never interprets an
// empty items array as zero telemetry. It records status, content type,
// response shape, and auth state separately.

import { fetchJson, recordRequest } from './http.ts';
import { guardLatest } from './latest.ts';
import type { AuthState, ProbeMeta, RequestProbe, SanitizedError, ServiceEnvelope, ServiceStatus } from './types.ts';
import { isoFromMs } from './types.ts';

export type BeszelHostStatus = 'up' | 'down' | 'unknown';

export type BeszelHost = {
  hostId: string;
  name: string;
  status: BeszelHostStatus;
  metrics: {
    cpuPct: number | null;
    memPct: number | null;
    diskPct: number | null;
    tempC: number | null;
    observedAt: string;
  };
};

export type BeszelViewModel = {
  appId: 'beszel';
  envelope: ServiceEnvelope<BeszelHost[]>;
  data: BeszelHost[] | null;
  transformation: 'derived-from-envelope';
};

export type BeszelAdapterEnv = {
  baseUrl: string;
  token?: string;
  fetch: typeof fetch;
  now?: () => number;
  freshnessMs?: number;
};

export type BeszelResult = { model: BeszelViewModel; probe: ProbeMeta };

const DEFAULT_FRESHNESS_MS = 60_000;
const HEALTH = '/api/health';
const SYSTEMS = '/api/collections/systems/records';
const SYSTEM_STATS = '/api/collections/system_stats/records';

function hostStatus(v: unknown): BeszelHostStatus {
  const s = String(v ?? '').toLowerCase();
  if (['up', 'online', 'healthy', 'ok'].includes(s)) return 'up';
  if (['down', 'offline', 'unreachable'].includes(s)) return 'down';
  return 'unknown';
}

function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) return Number(v);
  return null;
}

function field(rec: Record<string, unknown>, names: string[]): unknown {
  for (const n of names) {
    if (n in rec) return rec[n];
    const m = rec.metrics;
    if (m && typeof m === 'object' && !Array.isArray(m) && n in (m as Record<string, unknown>)) return (m as Record<string, unknown>)[n];
  }
  return undefined;
}

function parseNested(v: unknown): Record<string, unknown> | null {
  if (!v) return null;
  if (typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
  if (typeof v === 'string') {
    try {
      const p = JSON.parse(v);
      if (typeof p === 'object' && !Array.isArray(p)) return p as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  return null;
}

function metricsOf(rec: Record<string, unknown>): { cpuPct: number | null; memPct: number | null; diskPct: number | null; tempC: number | null } {
  const info = parseNested(rec.info) ?? parseNested(rec.stats) ?? {};
  return {
    cpuPct: num(field(rec, ['cpu', 'cpuPct', 'cpu_percent', 'cpu_usage'])) ?? num(info.cpu),
    memPct: num(field(rec, ['mem', 'memPct', 'mem_percent', 'memory_percent', 'ram'])) ?? num(info.mp ?? info.mem ?? info.memPct),
    diskPct: num(field(rec, ['disk', 'diskPct', 'disk_percent'])) ?? num(info.dp ?? info.disk ?? info.diskPct),
    tempC: num(field(rec, ['temp', 'tempC', 'temperature'])) ?? num(info.dt ?? info.t),
  };
}

function classify(path: string, json: unknown): string {
  if (!json || typeof json !== 'object') return 'json';
  const obj = json as Record<string, unknown>;
  if (path === HEALTH) return 'json-health';
  if (Array.isArray(obj.items)) return obj.items.length === 0 ? 'json-pb-envelope-empty' : 'json-pb-envelope';
  return 'json';
}

function toHost(raw: unknown, observedAt: string): BeszelHost | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const hostId = String(r.id ?? r.host_id ?? r.name ?? '');
  const name = String(r.name ?? r.host ?? r.id ?? '');
  if (!hostId && !name) return null;
  const m = metricsOf(r);
  return {
    hostId,
    name,
    status: hostStatus(r.status),
    metrics: {
      cpuPct: m.cpuPct,
      memPct: m.memPct,
      diskPct: m.diskPct,
      tempC: m.tempC,
      observedAt,
    },
  };
}

export function createBeszelAdapter(env: BeszelAdapterEnv): { probe: () => Promise<BeszelResult | null> } {
  const fetcher = env.fetch;
  const baseUrl = env.baseUrl.replace(/\/+$/, '');
  const now = env.now ?? (() => Date.now());
  const freshnessMs = env.freshnessMs ?? DEFAULT_FRESHNESS_MS;
  const token = env.token;
  const auth: AuthState = token ? 'caller-supplied' : 'anonymous';
  const run = guardLatest();

  const probe = (): Promise<BeszelResult | null> => run(async (): Promise<BeszelResult> => {
    const observedAtMs = now();
    const observedAt = isoFromMs(observedAtMs);
    const requests: RequestProbe[] = [];
    const found: Record<string, Awaited<ReturnType<typeof fetchJson>>> = {};

    for (const path of [HEALTH, SYSTEMS, SYSTEM_STATS]) {
      const result = await fetchJson(fetcher, baseUrl + path, token);
      found[path] = result;
      const shape = result.kind === 'response' ? classify(path, result.probe.json) : undefined;
      requests.push(recordRequest(path, result, shape));
    }

    const make = (status: ServiceStatus, error: SanitizedError | null, data: BeszelHost[] | null, staleAfter: string | null): BeszelResult => {
      const envelope: ServiceEnvelope<BeszelHost[]> = {
        serviceId: 'beszel',
        status,
        observedAt,
        staleAfter,
        capabilities: [],
        data,
        error,
      };
      const model: BeszelViewModel = { appId: 'beszel', envelope, data, transformation: 'derived-from-envelope' };
      return { model, probe: { auth, requests } };
    };

    const health = found[HEALTH];
    if (health.kind === 'offline') {
      return make('offline', {
        code: 'network-unreachable',
        message: 'Beszel did not respond from this browser. The service may be offline or the browser may block the request.',
        recovery: 'retry',
      }, null, null);
    }
    if (health.probe.status === 401) {
      return make('unauthorized', {
        code: 'unauthorized',
        message: 'Beszel rejected this read. Sign in at the native address to continue.',
        recovery: 'native-login',
      }, null, null);
    }
    if (health.probe.status !== 200 || health.probe.shape === 'unexpected') {
      return make('error', {
        code: 'health-check-failed',
        message: 'Beszel answered the health check with an unexpected result.',
        recovery: 'retry',
      }, null, null);
    }
    if (health.probe.shape === 'html') {
      return make('unsupported', {
        code: 'not-an-api',
        message: 'This Beszel address serves the web shell, not the read API, from this browser context.',
        recovery: 'native-fallback',
      }, null, null);
    }
    if (health.probe.shape !== 'json' || !health.probe.json || typeof health.probe.json !== 'object') {
      return make('error', {
        code: 'invalid-response',
        message: 'Beszel returned a payload the read adapter could not parse.',
        recovery: 'retry',
      }, null, null);
    }

    const systems = found[SYSTEMS];
    if (systems.kind === 'response' && systems.probe.shape === 'json' && systems.probe.json && typeof systems.probe.json === 'object') {
      const items = (systems.probe.json as Record<string, unknown>).items;
      const hosts = Array.isArray(items) ? items.map((it) => toHost(it, observedAt)).filter((h): h is BeszelHost => h !== null) : [];

      const stats = found[SYSTEM_STATS];
      const statsByHost = new Map<string, Record<string, unknown>>();
      if (stats.kind === 'response' && stats.probe.shape === 'json' && stats.probe.json && typeof stats.probe.json === 'object') {
        const statsItems = (stats.probe.json as Record<string, unknown>).items;
        if (Array.isArray(statsItems)) {
          for (const it of statsItems) {
            if (!it || typeof it !== 'object') continue;
            const rec = it as Record<string, unknown>;
            const key = String(field(rec, ['host', 'host_id', 'system', 'system_id']) ?? '').trim().toLowerCase();
            if (key) statsByHost.set(key, rec);
          }
        }
      }
      for (const host of hosts) {
        const statsRec = statsByHost.get(host.hostId.trim().toLowerCase());
        if (!statsRec) continue;
        const s = metricsOf(statsRec);
        host.metrics.cpuPct = s.cpuPct ?? host.metrics.cpuPct;
        host.metrics.memPct = s.memPct ?? host.metrics.memPct;
        host.metrics.diskPct = s.diskPct ?? host.metrics.diskPct;
        host.metrics.tempC = s.tempC ?? host.metrics.tempC;
      }
      return make('ready', null, hosts, isoFromMs(observedAtMs + freshnessMs));
    }
    return make('ready', {
      code: 'systems-unavailable',
      message: 'The Beszel read API answered, but no system telemetry is verified for this lane yet.',
      recovery: 'retry',
    }, [], isoFromMs(observedAtMs + freshnessMs));
  });

  return { probe };
}