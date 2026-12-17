// S09/S10 adapter unit checks (S09-Multica-Spec.md 12.2, S10-Munder-Difflin-Spec.md).
//
// Multica: the upstream is mocked. R01 verified only that the front page is
// reachable; the product API, entity schema, and authentication model are all
// unresolved. The adapter therefore claims no capability and invents no
// workspace entity, agent identity, or music/token metric. A web-shell HTML
// response maps to 'unsupported' with a native-fallback recovery.
//
// Munder-Difflin: no address and no interface evidence exist. Its state is
// asserted without any network call. Unknown is not zero.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMulticaAdapter } from '../src/services/multica.ts';
import { createMunderState } from '../src/services/munder.ts';

const MULTICA = 'https://multica.tenagarcia.es';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}
function html(body = '<!doctype html><title>Multica</title>', status = 200): Response {
  return new Response(body, { status, headers: { 'content-type': 'text/html' } });
}

function route(fetchImpl: (u: URL) => Response | Promise<Response>) {
  return async (_url: string | URL | Request, _init?: RequestInit) => fetchImpl(new URL(String(_url)));
}

function makeMulticaEnv(fetchImpl: typeof fetch, opts: { now?: () => number } = {}) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return fetchImpl(url, init);
  };
  const adapter = createMulticaAdapter({ baseUrl: MULTICA, fetch: fetcher, now: opts.now ?? (() => 1_000_000) });
  return { adapter, calls };
}

// --- Multica ---------------------------------------------------------------

test('multica: a web-shell HTML response is unsupported with a native-fallback recovery', async () => {
  const { adapter, calls } = makeMulticaEnv(route(() => html()));
  const result = await adapter.probe();
  assert.ok(result);
  const { model, probe } = result;
  assert.equal(model.appId, 'multica');
  assert.equal(model.transformation, 'derived-from-envelope');
  assert.equal(model.envelope.serviceId, 'multica');
  assert.equal(model.envelope.status, 'unsupported');
  assert.equal(model.envelope.capabilities.length, 0);
  assert.equal(model.envelope.data, null);
  assert.equal(model.envelope.error?.code, 'not-an-api');
  assert.equal(model.envelope.error?.recovery, 'native-fallback');
  assert.equal(model.envelope.observedAt, '1970-01-01T00:16:40.000Z');
  assert.equal(model.envelope.staleAfter, null);
  assert.equal(probe.auth, 'anonymous');
  assert.deepEqual(probe.requests.map((r) => [r.method, r.status, r.contentType, r.shape]), [
    ['GET', 200, 'text/html', 'html'],
  ]);
  for (const c of calls) assert.equal(c.init?.method ?? 'GET', 'GET');
});

test('multica: an unreachable host reports offline with a sanitized recovery', async () => {
  const { adapter } = makeMulticaEnv(async () => { throw new TypeError('connection reset'); });
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'offline');
  assert.equal(result.model.envelope.data, null);
  assert.equal(result.model.envelope.error?.code, 'network-unreachable');
  assert.equal(result.model.envelope.error?.recovery, 'retry');
});

test('multica: a mid-session 401 reports unauthorized with a native-login recovery', async () => {
  const { adapter } = makeMulticaEnv(route(() => json({ message: 'no' }, 401)));
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'unauthorized');
  assert.equal(result.model.envelope.data, null);
  assert.equal(result.model.envelope.error?.code, 'unauthorized');
  assert.equal(result.model.envelope.error?.recovery, 'native-login');
});

test('multica: an unexpected JSON shape reports a sanitized error, never a ready claim', async () => {
  const { adapter } = makeMulticaEnv(route(() => json({ total: 5 })));
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'error');
  assert.equal(result.model.envelope.data, null);
  const message = result.model.envelope.error!.message;
  assert.equal(message.includes('multica.tenagarcia'), false);
  assert.equal(message.includes('/api/'), false);
});

test('multica: no invented entity, agent, or music/token metric appears in any probe result', async () => {
  const { adapter } = makeMulticaEnv(route(() => html()));
  const result = await adapter.probe();
  assert.ok(result);
  const serialized = JSON.stringify(result).toLowerCase();
  for (const forbidden of ['projects', 'tasks', 'runs', 'reviewlinks', 'stem', 'bpm', 'avatar', 'agents online']) {
    assert.equal(serialized.includes(forbidden), false, `found "${forbidden}"`);
  }
});

test('multica: discards a response that arrives after a newer request', async () => {
  let calls = 0;
  let release!: () => void;
  const fetcher = async (url: string | URL | Request) => {
    calls += 1;
    if (calls === 1) return new Promise<Response>((resolve) => { release = () => resolve(html()); });
    return html();
  };
  const { adapter } = makeMulticaEnv(fetcher);
  const first = adapter.probe();
  const second = adapter.probe();
  release();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a, null);
  assert.ok(b && b.model.envelope.status === 'unsupported');
});

test('multica: every adapter call is a read-only GET', async () => {
  const { adapter, calls } = makeMulticaEnv(route(() => html()));
  await adapter.probe();
  assert.ok(calls.length >= 1);
  for (const c of calls) {
    const method = c.init?.method ?? 'GET';
    assert.equal(method, 'GET');
  }
});

// --- Munder-Difflin --------------------------------------------------------

test('munder: the unresolved state reports unknown, never ready or verified', () => {
  const model = createMunderState(() => 3_600_000);
  assert.equal(model.appId, 'munder');
  assert.equal(model.transformation, 'derived-from-envelope');
  assert.equal(model.envelope.serviceId, 'munder');
  assert.equal(model.envelope.status, 'unknown');
  assert.equal(model.envelope.data, null);
  assert.equal(model.envelope.staleAfter, null);
  assert.deepEqual(model.envelope.capabilities, []);
  assert.equal(model.envelope.error?.code, 'service-unresolved');
  assert.equal(model.envelope.observedAt, '1970-01-01T01:00:00.000Z');
});

test('munder: the state carries no address and invents no fallback URL', () => {
  const model = createMunderState();
  const serialized = JSON.stringify(model);
  assert.equal(serialized.includes('http'), false);
  assert.equal(serialized.includes('nativeUrl'), false);
});

test('munder: no invented agent, avatar, status badge, or metric appears', () => {
  const model = createMunderState();
  const serialized = JSON.stringify(model).toLowerCase();
  for (const forbidden of ['michael', 'dwight', 'jim', 'pam', 'avatar', 'coding', 'reviewing', 'tokens', 'agents online']) {
    assert.equal(serialized.includes(forbidden), false, `found "${forbidden}"`);
  }
});