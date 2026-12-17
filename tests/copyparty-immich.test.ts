// S03/S04 adapter unit checks (S03-Copyparty-Spec.md 12.2, S04-Immich-Spec.md 12.2).
// The upstream is mocked and every payload carries a fixture label. R01 verified
// only reachability (copyparty -> HTTP 401 Basic realm "restricted", immich root
// -> HTTP 200). No listing, album, thumbnail, permission, or freshness claim below
// is verified; each check only proves how the adapter must behave once a probe
// returns that shape. The adapter never fabricates data and never claims a
// capability it did not verify (capabilities stay empty in every envelope).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCopypartyAdapter } from '../src/services/copyparty.ts';
import { createImmichAdapter } from '../src/services/immich.ts';

const COPYPARTY = 'https://maletin.tenagarcia.es';
const IMMICH = 'https://immich.tenagarcia.es';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}
function html(body = '<!doctype html><title>login</title>', status = 200): Response {
  return new Response(body, { status, headers: { 'content-type': 'text/html' } });
}

function route(fetchImpl: (u: URL) => Response | Promise<Response>) {
  return async (_url: string | URL | Request, _init?: RequestInit) => fetchImpl(new URL(String(_url)));
}

// --- Copyparty ---------------------------------------------------------------

const entry = (name: string, type: 'file' | 'folder', size: number | null = null, modified = '2026-10-15T10:00:00.000Z') => ({ name, type, size, modified, url: null });
const listing = (items: unknown[]) => json({ items });

type CopypartyEnv = ReturnType<typeof makeCopypartyEnv>;
function makeCopypartyEnv(fetchImpl: typeof fetch, opts: { now?: () => number; token?: string; pageSize?: number } = {}) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return fetchImpl(url, init);
  };
  const adapter = createCopypartyAdapter({
    baseUrl: COPYPARTY,
    fetch: fetcher,
    now: opts.now ?? (() => 1_000_000),
    token: opts.token,
    pageSize: opts.pageSize ?? 100,
  });
  return { adapter, calls };
}

test('copyparty: a browse request returns a listing within freshness', async () => {
  const { adapter, calls } = makeCopypartyEnv(
    route(() => listing([entry('reports', 'folder'), entry('bytes.txt', 'file', 1024)])),
  );
  const result = await adapter.probe();
  assert.ok(result);
  const { model, probe } = result;
  assert.equal(model.appId, 'copyparty');
  assert.equal(model.transformation, 'derived-from-envelope');
  assert.equal(model.envelope.serviceId, 'copyparty');
  assert.equal(model.envelope.status, 'ready');
  assert.equal(model.envelope.capabilities.length, 0);
  assert.equal(model.envelope.observedAt, '1970-01-01T00:16:40.000Z');
  assert.equal(model.envelope.staleAfter, '1970-01-01T00:17:40.000Z');
  assert.equal(model.envelope.error, null);
  const page = model.envelope.data!;
  assert.equal(page.entries.length, 2);
  assert.equal(page.next, null);
  assert.equal(page.entries[0].name, 'reports');
  assert.equal(page.entries[0].kind, 'folder');
  assert.equal(page.entries[1].name, 'bytes.txt');
  assert.equal(page.entries[1].kind, 'file');
  assert.equal(page.entries[1].size, 1024);
  assert.equal(probe.auth, 'anonymous');
  assert.equal(probe.requests.length, 1);
  assert.equal(probe.requests[0].shape, 'json-listing');
  for (const c of calls) assert.equal(c.init?.method ?? 'GET', 'GET');
});

test('copyparty: pagination terminates with a null cursor on the last page', async () => {
  const files = Array.from({ length: 250 }, (_, i) => entry(`file_${String(i).padStart(4, '0')}.bin`, 'file', i));
  const { adapter } = makeCopypartyEnv(route(() => listing(files)), { pageSize: 100 });

  const first = await adapter.probe();
  assert.ok(first);
  assert.equal(first.model.envelope.status, 'ready');
  assert.equal(first.model.envelope.data!.entries.length, 100);
  assert.equal(first.model.envelope.data!.next, '100');

  const second = await adapter.probe('100');
  assert.ok(second);
  assert.equal(second.model.envelope.data!.entries.length, 100);
  assert.equal(second.model.envelope.data!.next, '200');

  const last = await adapter.probe('200');
  assert.ok(last);
  assert.equal(last.model.envelope.data!.entries.length, 50);
  assert.equal(last.model.envelope.data!.next, null);
});

test('copyparty: discards a page response that arrives after a newer request', async () => {
  let calls = 0;
  let release!: () => void;
  const fetcher = async () => {
    calls += 1;
    if (calls === 1) return new Promise<Response>((resolve) => { release = () => resolve(listing([])); });
    return listing([entry('new', 'file')]);
  };
  const { adapter } = makeCopypartyEnv(fetcher);
  const first = adapter.probe();
  const second = adapter.probe();
  release();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a, null);
  assert.ok(b && b.model.envelope.status === 'ready');
});

test('copyparty: a non-ASCII file name survives the round trip unchanged', async () => {
  const name = 'carpeta a\u00f1o 2019 \u65e5\u672c\u8a9e.txt';
  const { adapter } = makeCopypartyEnv(route(() => listing([entry(name, 'file', 5)])));
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'ready');
  assert.equal(result.model.envelope.data!.entries[0].name, name);
});

test('copyparty: a name that is not valid UTF-8 is a recorded error, never a guess', async () => {
  const { adapter } = makeCopypartyEnv(route(() => listing([entry('broken\uFFFDname.txt', 'file')])));
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'error');
  assert.equal(result.model.envelope.error?.code, 'invalid-utf8');
  assert.equal(result.model.envelope.data, null);
});

test('copyparty: a mid-session HTTP 401 transitions to unauthorized', async () => {
  const { adapter } = makeCopypartyEnv(route(() => json({ error: 'no' }, 401)));
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'unauthorized');
  assert.equal(result.model.envelope.data, null);
  assert.equal(result.model.envelope.error?.code, 'unauthorized');
  assert.equal(result.model.envelope.error?.recovery, 'native-login');
});

test('copyparty: an unreachable host is offline', async () => {
  const { adapter } = makeCopypartyEnv(async () => { throw new TypeError('connection reset'); });
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'offline');
  assert.equal(result.model.envelope.data, null);
  assert.equal(result.model.envelope.error?.code, 'network-unreachable');
});

test('copyparty: no mutation command appears in any adapter call', async () => {
  const { adapter, calls } = makeCopypartyEnv(route(() => listing([entry('x.txt', 'file', 1)])));
  await adapter.probe();
  await adapter.probe('0');
  assert.ok(calls.length >= 2);
  for (const c of calls) assert.equal(c.init?.method ?? 'GET', 'GET');
});

test('copyparty: an error message leaks no credential or host path', async () => {
  const { adapter } = makeCopypartyEnv(route(() => json({ error: 'boom' }, 500)), { token: 'copyparty-sekret' });
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'error');
  const message = result.model.envelope.error!.message;
  assert.equal(message.includes('copyparty-sekret'), false);
  assert.equal(message.toLowerCase().includes('maletin.tenagarcia'), false);
  assert.equal(JSON.stringify(result).includes('copyparty-sekret'), false);
});

test('copyparty: caller-supplied auth is recorded separately and never persisted', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return listing([entry('reports', 'folder')]);
  };
  const adapter = createCopypartyAdapter({ baseUrl: COPYPARTY, fetch: fetcher, now: () => 1_000_000, token: 'cp-token-abc' });
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.probe.auth, 'caller-supplied');
  for (const c of calls) assert.equal(c.init?.headers?.['authorization'], 'Bearer cp-token-abc');
  assert.equal(JSON.stringify(result).includes('cp-token-abc'), false);
});

// --- Immich ------------------------------------------------------------------

const album = (id: string, albumName: string, assetCount: number, coverThumbnailUrl: string | null = null) => ({ id, albumName, assetCount, coverThumbnailUrl });
const albumsBody = (albums: unknown[]) => json(albums);

type ImmichEnv = ReturnType<typeof makeImmichEnv>;
function makeImmichEnv(fetchImpl: typeof fetch, opts: { now?: () => number; token?: string; pageSize?: number } = {}) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return fetchImpl(url, init);
  };
  const adapter = createImmichAdapter({
    baseUrl: IMMICH,
    fetch: fetcher,
    now: opts.now ?? (() => 2_000_000),
    token: opts.token,
    pageSize: opts.pageSize ?? 100,
  });
  return { adapter, calls };
}

test('immich: an album listing returns within freshness', async () => {
  const { adapter, calls } = makeImmichEnv(
    route((u) => (u.pathname === '/api/albums' ? albumsBody([album('a1', 'Island Trip', 42)]) : json(null, 404))),
  );
  const result = await adapter.probe();
  assert.ok(result);
  const { model, probe } = result;
  assert.equal(model.appId, 'immich');
  assert.equal(model.transformation, 'derived-from-envelope');
  assert.equal(model.envelope.serviceId, 'immich');
  assert.equal(model.envelope.status, 'ready');
  assert.equal(model.envelope.capabilities.length, 0);
  assert.equal(model.envelope.observedAt, '1970-01-01T00:33:20.000Z');
  assert.equal(model.envelope.staleAfter, '1970-01-01T00:34:20.000Z');
  const page = model.envelope.data!;
  assert.equal(page.albums.length, 1);
  assert.equal(page.next, null);
  assert.equal(page.albums[0].id, 'a1');
  assert.equal(page.albums[0].name, 'Island Trip');
  assert.equal(page.albums[0].photoCount, 42);
  assert.equal(page.albums[0].coverThumbnailUrl, null);
  assert.equal(probe.auth, 'anonymous');
  assert.equal(probe.requests[0].shape, 'json-albums');
  for (const c of calls) assert.equal(c.init?.method ?? 'GET', 'GET');
});

test('immich: pagination terminates with a null cursor on the last page', async () => {
  const items = Array.from({ length: 250 }, (_, i) => album(`al${i}`, `Album ${i}`, i));
  const { adapter } = makeImmichEnv(route((u) => (u.pathname === '/api/albums' ? albumsBody(items) : json(null, 404))), { pageSize: 100 });

  const first = await adapter.probe();
  assert.ok(first);
  assert.equal(first.model.envelope.data!.albums.length, 100);
  assert.equal(first.model.envelope.data!.next, '100');

  const second = await adapter.probe('100');
  assert.ok(second);
  assert.equal(second.model.envelope.data!.albums.length, 100);
  assert.equal(second.model.envelope.data!.next, '200');

  const last = await adapter.probe('200');
  assert.ok(last);
  assert.equal(last.model.envelope.data!.albums.length, 50);
  assert.equal(last.model.envelope.data!.next, null);
});

test('immich: discards an album page that arrives after a newer request', async () => {
  let calls = 0;
  let release!: () => void;
  const fetcher = async (url: string | URL | Request) => {
    calls += 1;
    if (calls === 1) return new Promise<Response>((resolve) => { release = () => resolve(albumsBody([album('a1', 'First', 1)])); });
    return albumsBody([album('a2', 'Second', 2)]);
  };
  const { adapter } = makeImmichEnv(fetcher);
  const first = adapter.probe();
  const second = adapter.probe();
  release();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a, null);
  assert.ok(b && b.model.envelope.status === 'ready');
});

test('immich: a failed thumbnail fetch produces a null URL and an unavailable state', async () => {
  const body = albumsBody([
    album('a1', 'Verified', 3, `${IMMICH}/thumb/ok.jpg`),
    album('a2', 'Broken', 3, `${IMMICH}/thumb/missing.jpg`),
  ]);
  const { adapter } = makeImmichEnv(
    route((u) => (u.pathname === '/api/albums' ? body : u.pathname === '/thumb/ok.jpg' ? json({ ok: true }) : json({ error: 'no' }, 404))),
  );
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'ready');
  const albums = result.model.envelope.data!.albums;
  assert.equal(albums[0].coverThumbnailUrl, `${IMMICH}/thumb/ok.jpg`);
  assert.equal(albums[1].coverThumbnailUrl, null);
});

test('immich: a mid-session HTTP 401 transitions to unauthorized', async () => {
  const { adapter } = makeImmichEnv(route(() => json({ message: 'no' }, 401)));
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'unauthorized');
  assert.equal(result.model.envelope.data, null);
  assert.equal(result.model.envelope.error?.recovery, 'native-login');
});

test('immich: an unreachable host is offline', async () => {
  const { adapter } = makeImmichEnv(async () => { throw new TypeError('fetch failed'); });
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'offline');
  assert.equal(result.model.envelope.data, null);
});

test('immich: an HTML login or web shell is unsupported, never ready', async () => {
  const { adapter } = makeImmichEnv(route(() => html()));
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'unsupported');
  assert.equal(result.model.envelope.data, null);
});

test('immich: no mutation command appears in any adapter call', async () => {
  const body = albumsBody([
    album('a1', 'Verified', 3, `${IMMICH}/thumb/ok.jpg`),
    album('a2', 'Broken', 3, `${IMMICH}/thumb/missing.jpg`),
  ]);
  const { adapter, calls } = makeImmichEnv(
    route((u) => (u.pathname === '/api/albums' ? body : u.pathname === '/thumb/ok.jpg' ? json({ ok: true }) : json({ error: 'no' }, 404))),
  );
  await adapter.probe();
  assert.ok(calls.length >= 3);
  for (const c of calls) assert.equal(c.init?.method ?? 'GET', 'GET');
});

test('immich: an error message leaks no credential or host path', async () => {
  const { adapter } = makeImmichEnv(route(() => json({ error: 'boom' }, 500)), { token: 'immich-sekret' });
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.model.envelope.status, 'error');
  const message = result.model.envelope.error!.message;
  assert.equal(message.includes('immich-sekret'), false);
  assert.equal(message.toLowerCase().includes('immich.tenagarcia'), false);
  assert.equal(JSON.stringify(result).includes('immich-sekret'), false);
});

test('immich: caller-supplied auth is recorded separately and never persisted', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return albumsBody([album('a1', 'Island', 1)]);
  };
  const adapter = createImmichAdapter({ baseUrl: IMMICH, fetch: fetcher, now: () => 2_000_000, token: 'imm-token-xyz' });
  const result = await adapter.probe();
  assert.ok(result);
  assert.equal(result.probe.auth, 'caller-supplied');
  for (const c of calls) assert.equal(c.init?.headers?.['authorization'], 'Bearer imm-token-xyz');
  assert.equal(JSON.stringify(result).includes('imm-token-xyz'), false);
});