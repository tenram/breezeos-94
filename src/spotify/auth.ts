export type TokenSession = { accessToken: string; refreshToken: string; expiresAt: number };
export class SpotifyError extends Error {
  kind: 'auth' | 'forbidden' | 'rate-limit' | 'network' | 'api';
  retryAt?: number;
  constructor(kind: SpotifyError['kind'], message: string, retryAt?: number) {
    super(message); this.kind = kind; this.retryAt = retryAt;
  }
}
type Environment = {
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  origin: string; fetch: typeof fetch; now: () => number; crypto: Crypto;
};
const sessionKey = 'breezeos.spotify.session';
const pendingKey = 'breezeos.spotify.pending';
const scopes = 'streaming user-read-private user-read-email user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative';
export const allowedOrigins = ['https://breezy.tenagarcia.es', 'http://127.0.0.1:5173'];

export function createAuth(clientId: string, env: Environment) {
  const fetcher = env.fetch;
  let generation = 0;
  let controller = new AbortController();
  let refreshing: Promise<string> | null = null;
  let retryAt = 0;
  const read = (): TokenSession | null => {
    try {
      const s = JSON.parse(env.storage.getItem(sessionKey) || 'null');
      return s && typeof s.accessToken === 'string' && typeof s.refreshToken === 'string' && Number.isFinite(s.expiresAt) ? s : null;
    } catch { return null; }
  };
  function disconnect() {
    generation++; controller.abort(); controller = new AbortController(); refreshing = null;
    env.storage.removeItem(sessionKey); env.storage.removeItem(pendingKey);
  }
  async function exchange(body: URLSearchParams, previousRefresh?: string) {
    const version = generation;
    if (env.now() < retryAt) throw new SpotifyError('rate-limit', 'Spotify is busy. Try again shortly.', retryAt);
    let response: Response;
    try {
      response = await fetcher('https://accounts.spotify.com/api/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(), signal: controller.signal,
      });
    } catch { throw new SpotifyError('network', 'Could not reach Spotify. Check your connection and retry.'); }
    if (version !== generation) throw new SpotifyError('auth', 'Spotify session ended.');
    if (response.status === 429) {
      retryAt = env.now() + Math.max(1, Number(response.headers.get('Retry-After')) || 30) * 1000;
      throw new SpotifyError('rate-limit', 'Spotify is busy. Try again shortly.', retryAt);
    }
    const data = await response.json().catch(() => ({}));
    if (version !== generation) throw new SpotifyError('auth', 'Spotify session ended.');
    if (!response.ok) {
      if (data.error === 'invalid_grant' || data.error === 'invalid_client') {
        disconnect(); throw new SpotifyError('auth', 'Spotify authorization expired. Reconnect your account.');
      }
      throw new SpotifyError('network', 'Spotify could not complete authorization. Retry shortly.');
    }
    const refreshToken = data.refresh_token || previousRefresh;
    if (typeof data.access_token !== 'string' || typeof refreshToken !== 'string' || !(data.expires_in > 0)) {
      throw new SpotifyError('auth', 'Spotify returned an incomplete authorization response. Reconnect.');
    }
    env.storage.setItem(sessionKey, JSON.stringify({ accessToken: data.access_token, refreshToken, expiresAt: env.now() + data.expires_in * 1000 }));
    return data.access_token as string;
  }
  return {
    hasSession: () => Boolean(read()),
    get signal() { return controller.signal; },
    get generation() { return generation; },
    disconnect,
    async beginLogin() {
      if (!clientId) throw new SpotifyError('auth', 'Spotify Client ID is missing. Configure VITE_SPOTIFY_CLIENT_ID.');
      if (!allowedOrigins.includes(env.origin)) throw new SpotifyError('auth', 'Open BreezeOS at https://breezy.tenagarcia.es to connect Spotify.');
      const version = generation;
      const random = () => Array.from(env.crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
      const state = random(), verifier = random();
      const digest = await env.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
      if (version !== generation) throw new SpotifyError('auth', 'Spotify session ended.');
      const challenge = btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const redirectUri = `${env.origin}/auth/spotify/callback`;
      env.storage.setItem(pendingKey, JSON.stringify({ state, verifier, redirectUri, createdAt: env.now() }));
      return `https://accounts.spotify.com/authorize?${new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: redirectUri, scope: scopes, state, code_challenge_method: 'S256', code_challenge: challenge })}`;
    },
    async completeLogin(url: URL) {
      let pending;
      try { pending = JSON.parse(env.storage.getItem(pendingKey) || 'null'); } catch { /* rejected below */ }
      env.storage.removeItem(pendingKey);
      if (!allowedOrigins.includes(url.origin) || url.origin !== env.origin || url.pathname !== '/auth/spotify/callback' || !pending ||
          !url.searchParams.get('state') || url.searchParams.get('state') !== pending.state ||
          pending.redirectUri !== `${url.origin}${url.pathname}` || typeof pending.verifier !== 'string' ||
          !Number.isFinite(pending.createdAt) || env.now() - pending.createdAt > 600000 || env.now() < pending.createdAt) {
        throw new SpotifyError('auth', 'Spotify login could not be verified. Start a new connection.');
      }
      if (url.searchParams.has('error')) throw new SpotifyError('auth', 'Spotify login was declined. You can reconnect when ready.');
      const code = url.searchParams.get('code');
      if (!code) throw new SpotifyError('auth', 'Spotify did not return an authorization code. Reconnect.');
      await exchange(new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: pending.redirectUri, client_id: clientId, code_verifier: pending.verifier }));
      return true;
    },
    async getAccessToken(force = false): Promise<string> {
      const s = read();
      if (!s) throw new SpotifyError('auth', 'Connect your Spotify account to continue.');
      if (!force && s.expiresAt > env.now() + 60000) return s.accessToken;
      if (!refreshing) {
        const promise = exchange(new URLSearchParams({ grant_type: 'refresh_token', refresh_token: s.refreshToken, client_id: clientId }), s.refreshToken);
        refreshing = promise;
        void promise.finally(() => { if (refreshing === promise) refreshing = null; }).catch(() => {});
      }
      return refreshing;
    },
  };
}
export type SpotifyAuth = ReturnType<typeof createAuth>;
