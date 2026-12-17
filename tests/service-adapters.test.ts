// S01/S02 adapter unit checks (S01-Beszel.md 12.2, S02-Compass.md 12.2).
// The upstream is mocked. Every response maps from the recorded controller
// observations: compass /api/services -> { services: [...] } (read-only catalog),
// beszel /api/health -> { code, data, message }, and the two PocketBase
// collection records with empty items arrays.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBeszelAdapter } from '../src/services/beszel.ts';
import { createCompassAdapter } from '../src/services/compass.ts';

const BESZEL = 'https://beszel.tenagarcia.es';
const COMPASS = 'https://compass.tenagarcia.es';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}
function html(body = '<!doctype html><title>shell</title>', status = 200): Response {
  return new Response(body, { status, headers: { 'content-type': 'text/html' } });
}

const healthOk = () => json({ message: 'API is healthy.', code: 200, data: {} });
const pocketBaseEmpty = () => json({ items: [], page: 1, perPage: 30, totalItems: 0, totalPages: 0 });

function route(fetchImpl: (u: URL) => Response | Promise<Response>) {
  return async (_url: string | URL | Request, _init?: RequestInit) => fetchImpl(new URL(String(_url)));
}

// --- Beszel -----------------------------------------------------------------

type BeszelEnv = ReturnType<typeof makeBeszelEnv>;
function makeBeszelEnv(fetchImpl: typeof fetch, opts: { now?: () => number; token?: string } = {}) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return fetchImpl(url, init);
  };
  const adapter = createBeszelAdapter({ baseUrl: BESZEL, fetch: fetcher, now: opts.now ?? (() => 1_000_000), token: opts.token });
  return { adapter, calls };
}

test('beszel: health plus empty PocketBase records report a ready verified envelope', async () => {
  const { adapter, calls } = makeBeszelEnv(
    route((u) => (u.pathname === '/api/health' ? healthOk() : pocketBaseEmpty())),
  );
  const result = await adapter.probe();
  assert.ok(result);
  const { model, probe } = result;
  assert.equal(model.appId, 'beszel');
  assert.equal(model.transformation, 'derived-from-envelope');
  assert.equal(model.envelope.status, 'ready');
  assert.equal(model.envelope.capabilities.length, 0);
  assert.equal(model.envelope.data!.length, 0);
  assert.equal(model.envelope.observedAt, '1970-01-01T00:16:40.000Z');
  assert.equal(model.envelope.staleAfter, '1970-01-01T00:17:40.000Z');
  assert.equal(model.envelope.error, null);
  assert.equal(probe.auth, 'anonymous');
  assert.equal(probe.requests.length, 3);
  for (const r of probe.requests) {
    assert.equal(r.method, 'GET');
    assert.equal(r.status, 200);
    assert.equal(r.contentType, 'application/json');
  }
  assert.ok(probe.requests.some((r) => r.shape === 'json-health'));
  assert.ok(probe.requests.some((r) => r.shape === 'json-pb-envelope-empty'));
  for (const c of calls) assert.equal(c.init?.method ?? 'GET', 'GET');
});

test('beszel: a null metric maps to unknown, never to zero', async () => {
  const systems = () => json({ items: [{ id: 'h1', name: 'main', status: 'up' }], page: 1, perPage: 30, totalItems: 1, totalPages: 1 });
  const stats = () => json({ items: [{ host: 'h1', cpu: 75, mem: null }], page: 1, perPage: 30, totalItems: 1, totalPages: 1 });
  const { adapter } = makeBeszelEnv(
    route((u) => (u.pathname === '/api/health' ? healthOk() : u.pathname === '/api/collections/system_stats/records' ? stats() : systems())),
  );
  const result = await adapter.probe();
  assert.ok(result);
  const hosts = result.model.envelope.data ?? [];
  assert.equal(hosts.length, 1);
  assert.equal(hosts[0].hostId, 'h1');
  assert.equal(hosts[0].metrics.cpuPct, 75);
  assert.equal(hosts[0].metrics.memPct, null);
  assert.equal(hosts[0].metrics.diskPct, null);
  assert.equal(hosts[0].metrics.tempC, null);
});

test('beszel: discards a response that arrives after a newer request', async () => {
  let healthCalls = 0;
  let release!: () => void;
  const fetcher = async (url: string | URL | Request) => {
    const u = new URL(String(url));
    if (u.pathname === '/api/health') {
      healthCalls += 1;
      if (healthCalls === 1) return new Promise<Response>((resolve) => { release = () => resolve(healthOk()); });
    }
    return pocketBaseEmpty();
  };
  const { adapter } = makeBeszelEnv(fetcher);
  const first = adapter.probe();
  const second = adapter.probe();
  release();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a, null);
  assert.ok(b && b.model.envelope.status === 'ready');
});

test('beszel: a mid-session HTTP 401 transitions to unauthorized', async () => {
  const { adapter } = makeBeszelEnv(
    route((u) => (u.pathname === '/api/health' ? json({ message: 'no' }, 401) : pocketBaseEmpty())),
  );
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'unauthorized');
  assert.equal(result.model.envelope.data, null);
  assert.equal(result.model.envelope.error?.code, 'unauthorized');
  assert.ok(result.model.envelope.error?.recovery);
});

test('beszel: an unreachable host is offline', async () => {
  const { adapter } = makeBeszelEnv(async () => { throw new TypeError('connection reset'); });
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'offline');
  assert.equal(result.model.envelope.data, null);
  assert.equal(result.model.envelope.error?.code, 'network-unreachable');
});

test('beszel: a web-shell HTML response is unsupported, never ready', async () => {
  const { adapter } = makeBeszelEnv(route(() => html()));
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'unsupported');
  assert.equal(result.model.envelope.data, null);
});

test('beszel: caller-supplied auth is recorded separately and the token is never leaked', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return new URL(String(url)).pathname === '/api/health' ? healthOk() : pocketBaseEmpty();
  };
  const adapter = createBeszelAdapter({ baseUrl: BESZEL, fetch: fetcher, now: () => 1_000_000, token: 'super-secret-token' });
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.probe.auth, 'caller-supplied');
  for (const c of calls) assert.equal(c.init?.headers?.['authorization'], 'Bearer super-secret-token');
  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes('super-secret-token'), false);
  assert.equal(serialized.includes('Bearer'), false);
  for (const c of calls) assert.equal(c.init?.method ?? 'GET', 'GET');
});

test('beszel: sanitized failure leaks no credential, token, or host path', async () => {
  const { adapter } = makeBeszelEnv(
    route((u) => (u.pathname === '/api/health' ? json({ message: 'boom' }, 500) : pocketBaseEmpty())),
    { token: 'sekret' },
  );
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'error');
  const message = result.model.envelope.error!.message;
  assert.equal(message.includes('sekret'), false);
  assert.equal(message.includes('/api/'), false);
  assert.equal(message.toLowerCase().includes('beszel.tenagarcia'), false);
});

// --- Compass ----------------------------------------------------------------

const servicesBody = () =>
  json({
    services: [
      {
        id: 'static-host-beszel-telemetry',
        name: 'Beszel Telemetry',
        url: 'https://beszel.tenagarcia.es',
        source: 'host',
        source_type: 'static',
        primary_tag: 'telemetry',
        tags: ['telemetry', 'monitoring'],
        description: 'Lightweight host monitoring hub',
        icon: '',
        metadata: {},
        links: null,
        panels: null,
      },
      {
        id: 'doc-operations-runbook',
        name: 'Ops Runbook',
        url: 'https://compass.tenagarcia.es/docs/runbook.md',
        source_type: 'document',
        tags: [],
      },
      {
        id: 'entry-no-url',
        name: 'No URL service',
        url: '',
      },
    ],
  });

function makeCompassEnv(fetchImpl: typeof fetch, opts: { now?: () => number; token?: string } = {}) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return fetchImpl(url, init);
  };
  const adapter = createCompassAdapter({ baseUrl: COMPASS, fetch: fetcher, now: opts.now ?? (() => 2_000_000), token: opts.token });
  return { adapter, calls };
}

test('compass: the services catalog renders as a ready directory within freshness', async () => {
  const { adapter, calls } = makeCompassEnv(route(() => servicesBody()));
  const result = await adapter.probe();
  assert.ok(result);
  const { model, probe } = result;
  assert.equal(model.appId, 'compass');
  assert.equal(model.envelope.status, 'ready');
  assert.equal(model.envelope.capabilities.length, 0);
  assert.equal(model.envelope.observedAt, '1970-01-01T00:33:20.000Z');
  assert.equal(model.envelope.staleAfter, '1970-01-01T00:35:20.000Z');
  assert.equal(model.envelope.data!.length, 3);
  const entry = model.envelope.data![0];
  assert.equal(entry.entryId, 'static-host-beszel-telemetry');
  assert.equal(entry.url, 'https://beszel.tenagarcia.es');
  assert.deepEqual(entry.tags, ['telemetry', 'monitoring']);
  assert.equal(entry.primaryTag, 'telemetry');
  assert.equal(entry.sourceType, 'static');
  assert.equal(entry.description, 'Lightweight host monitoring hub');
  assert.equal(probe.auth, 'anonymous');
  assert.deepEqual(probe.requests.map((r) => [r.method, r.status, r.contentType, r.shape]), [
    ['GET', 200, 'application/json', 'json-services'],
  ]);
  for (const c of calls) assert.equal(c.init?.method ?? 'GET', 'GET');
});

test('compass: unknown status renders as unknown, never as up', async () => {
  const body = () =>
    json({
      services: [
        { id: 'a', name: 'No status', url: 'https://a.example' },
        { id: 'b', name: 'Down', url: 'https://b.example', status: 'down' },
        { id: 'c', name: 'Online', url: 'https://c.example', status: 'online' },
      ],
    });
  const { adapter } = makeCompassEnv(route(() => body()));
  const result = await adapter.probe();
  assert.ok(result);
  const entries = result.model.envelope.data ?? [];
  assert.equal(entries[0].status, 'unknown');
  assert.equal(entries[1].status, 'down');
  assert.equal(entries[2].status, 'up');
});

test('compass: a null or unsafe url renders disabled, never a broken link', async () => {
  const body = () =>
    json({
      services: [
        { id: 'a', name: 'None', url: null },
        { id: 'b', name: 'Empty', url: '' },
        { id: 'c', name: 'JS', url: 'javascript:alert(1)' },
        { id: 'd', name: 'FTP', url: 'ftp://files.example/share' },
        { id: 'e', name: 'HTTPS', url: 'https://safe.example/path' },
      ],
    });
  const { adapter } = makeCompassEnv(route(() => body()));
  const result = await adapter.probe();
  assert.ok(result);
  const urls = (result.model.envelope.data ?? []).map((e) => e.url);
  assert.deepEqual(urls, [null, null, null, null, 'https://safe.example/path']);
});

test('compass: discards a response that arrives after a newer request', async () => {
  let calls = 0;
  let release!: () => void;
  const fetcher = async () => {
    calls += 1;
    if (calls === 1) return new Promise<Response>((resolve) => { release = () => resolve(servicesBody()); });
    return servicesBody();
  };
  const { adapter } = makeCompassEnv(fetcher);
  const first = adapter.probe();
  const second = adapter.probe();
  release();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a, null);
  assert.ok(b && b.model.envelope.status === 'ready');
});

test('compass: a 401 transitions to unauthorized with a recovery action', async () => {
  const { adapter } = makeCompassEnv(route(() => json({ message: 'no' }, 401)));
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'unauthorized');
  assert.equal(result.model.envelope.data, null);
  assert.ok(result.model.envelope.error?.recovery);
});

test('compass: an unreachable host is offline', async () => {
  const { adapter } = makeCompassEnv(async () => { throw new TypeError('fetch failed'); });
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'offline');
});

test('compass: an HTML web shell is unsupported', async () => {
  const { adapter } = makeCompassEnv(route(() => html()));
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'unsupported');
});

test('compass: malformed or foreign shapes produce a sanitized error, never a ready claim', async () => {
  const { adapter } = makeCompassEnv(
    route(() => json({ total: 5 })),
    { token: 'tok-999' },
  );
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'error');
  const message = result.model.envelope.error!.message;
  assert.equal(message.includes('tok-999'), false);
});

test('compass: caller-supplied auth is recorded separately, never persisted', async () => {
  const calls: Array<{ init?: RequestInit }> = [];
  const fetcher = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ init });
    return servicesBody();
  };
  const adapter = createCompassAdapter({ baseUrl: COMPASS, fetch: fetcher, now: () => 2_000_000, token: 'compass-token-x' });
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.probe.auth, 'caller-supplied');
  assert.equal(calls[0].init?.headers?.['authorization'], 'Bearer compass-token-x');
  assert.equal(JSON.stringify(result).includes('compass-token-x'), false);
});