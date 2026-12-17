import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAuth } from '../src/spotify/auth.ts';
import { createApi } from '../src/spotify/api.ts';

const callback = 'https://breezy.tenagarcia.es/auth/spotify/callback';
const token = { access_token: 'access', refresh_token: 'refresh', expires_in: 3600 };
function setup() {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } };
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  let now = 1000000;
  let response = async () => Response.json(token);
  const fetcher = async (url: string | URL | Request, init?: RequestInit) => { calls.push({ url: String(url), init }); return response(); };
  const auth = createAuth('public-client', { storage, origin: 'https://breezy.tenagarcia.es', fetch: fetcher, now: () => now, crypto: globalThis.crypto });
  return { auth, storage, calls, setTime: (v: number) => { now = v; }, reply: (f: typeof response) => { response = f; } };
}
async function login(s: ReturnType<typeof setup>) {
  const url = new URL(await s.auth.beginLogin());
  await s.auth.completeLogin(new URL(`${callback}?code=code&state=${url.searchParams.get('state')}`));
}

test('PKCE login binds a cryptographic challenge and the registered callback', async () => {
  const s = setup();
  const url = new URL(await s.auth.beginLogin());
  assert.equal(url.origin, 'https://accounts.spotify.com');
  assert.equal(url.searchParams.get('redirect_uri'), callback);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.match(url.searchParams.get('code_challenge')!, /^[\w-]{43}$/);
  assert.ok(url.searchParams.get('state')!.length >= 32);
});

test('missing, mismatched, and expired OAuth state never exchange a code', async () => {
  for (const mode of ['missing', 'wrong', 'expired']) {
    const s = setup();
    const url = new URL(await s.auth.beginLogin());
    if (mode === 'expired') s.setTime(1600001);
    const state = mode === 'missing' ? '' : `&state=${mode === 'wrong' ? 'wrong' : url.searchParams.get('state')}`;
    await assert.rejects(s.auth.completeLogin(new URL(`${callback}?code=x${state}`)));
    assert.equal(s.calls.length, 0);
    assert.equal(s.auth.hasSession(), false);
  }
});

test('an OAuth callback cannot be consumed twice', async () => {
  const s = setup();
  const url = new URL(await s.auth.beginLogin());
  const input = new URL(`${callback}?code=x&state=${url.searchParams.get('state')}`);
  await s.auth.completeLogin(input);
  await assert.rejects(s.auth.completeLogin(input));
  assert.equal(s.calls.length, 1);
});

test('refresh is shared and preserves an omitted replacement refresh token', async () => {
  const s = setup(); await login(s); s.setTime(4600000);
  s.reply(async () => Response.json({ access_token: 'new-access', expires_in: 3600 }));
  assert.deepEqual(await Promise.all([s.auth.getAccessToken(), s.auth.getAccessToken()]), ['new-access', 'new-access']);
  assert.equal(s.calls.length, 2);
  s.setTime(8200000); await s.auth.getAccessToken();
  assert.equal(new URLSearchParams(s.calls[2].init?.body as string).get('refresh_token'), 'refresh');
});

test('disconnect aborts refresh and prevents a late response from restoring tokens', async () => {
  const s = setup(); await login(s); s.setTime(4600000);
  let resolve!: (r: Response) => void;
  s.reply(() => new Promise(r => { resolve = r; }));
  const pending = s.auth.getAccessToken();
  s.auth.disconnect(); resolve(Response.json(token));
  await assert.rejects(pending);
  assert.equal(s.auth.hasSession(), false);
  assert.equal(s.calls[1].init?.signal?.aborted, true);
});

test('transient refresh failures retain credentials but invalid_grant clears them', async () => {
  const s = setup(); await login(s); s.setTime(4600000);
  s.reply(async () => { throw new TypeError('offline'); });
  await assert.rejects(s.auth.getAccessToken()); assert.equal(s.auth.hasSession(), true);
  s.reply(async () => Response.json({ error: 'invalid_grant' }, { status: 400 }));
  await assert.rejects(s.auth.getAccessToken()); assert.equal(s.auth.hasSession(), false);
});

test('API retries a 401 once and does not retry a second rejection', async () => {
  const s = setup(); await login(s);
  let count = 0;
  const api = createApi(s.auth, async () => { count++; return new Response(null, { status: 401 }); });
  await assert.rejects(api.request('/me/playlists'), { kind: 'auth' });
  assert.equal(count, 2);
  assert.equal(s.calls.length, 2);
});

test('API rate limit suppresses subsequent calls until Retry-After expires', async () => {
  const s = setup(); await login(s); let now = 0, count = 0;
  const api = createApi(s.auth, async () => { count++; return new Response(null, { status: 429, headers: { 'Retry-After': '5' } }); }, () => now);
  await assert.rejects(api.request('/me/playlists'), { kind: 'rate-limit' });
  await assert.rejects(api.request('/me/playlists'), { kind: 'rate-limit' });
  assert.equal(count, 1); now = 5001;
  await assert.rejects(api.request('/me/playlists')); assert.equal(count, 2);
});

test('API rejects foreign pagination URLs before sending credentials', async () => {
  const s = setup(); await login(s); let count = 0;
  const api = createApi(s.auth, async () => { count++; return Response.json({}); });
  await assert.rejects(api.request('https://attacker.invalid/v1/me/playlists'));
  assert.equal(count, 0);
});

test('ambiguous playback failure sends only one mutation', async () => {
  const s = setup(); await login(s); let count = 0;
  const api = createApi(s.auth, async () => { count++; throw new TypeError('connection reset'); });
  await assert.rejects(api.request('/me/player/play', { method: 'PUT', body: '{}' }), { kind: 'network' });
  assert.equal(count, 1);
});
