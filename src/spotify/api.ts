import { SpotifyError } from './auth.ts';
import type { SpotifyAuth } from './auth.ts';

export function createApi(auth: SpotifyAuth, fetcher: typeof fetch = fetch, now = Date.now) {
  let retryAt = 0;
  return {
    async request<T>(path: string, init: RequestInit = {}): Promise<T> {
      const url = new URL(path.startsWith('/') ? `/v1${path}` : path, 'https://api.spotify.com');
      if (url.origin !== 'https://api.spotify.com' || !url.pathname.startsWith('/v1/') || url.username || url.password) {
        throw new SpotifyError('api', 'Rejected an invalid Spotify API address.');
      }
      const version = auth.generation;
      const signal = init.signal ? AbortSignal.any([init.signal, auth.signal]) : auth.signal;
      for (let attempt = 0; attempt < 2; attempt++) {
        if (now() < retryAt) throw new SpotifyError('rate-limit', 'Spotify request limit reached. Retry after the cooldown.', retryAt);
        const token = await auth.getAccessToken(attempt === 1);
        if (signal.aborted || version !== auth.generation) throw new DOMException('Session ended', 'AbortError');
        let response;
        try {
          const headers = new Headers(init.headers);
          headers.set('Authorization', `Bearer ${token}`);
          if (init.body) headers.set('Content-Type', 'application/json');
          response = await fetcher(url.toString(), { ...init, headers, signal, redirect: 'error' });
        } catch {
          if (signal.aborted) throw new DOMException('Request cancelled', 'AbortError');
          throw new SpotifyError('network', 'Could not reach Spotify. Retry the action after checking your connection.');
        }
        if (signal.aborted || version !== auth.generation) throw new DOMException('Session ended', 'AbortError');
        if (response.status === 401 && attempt === 0) continue;
        if (response.status === 401) { auth.disconnect(); throw new SpotifyError('auth', 'Spotify rejected this session. Reconnect your account.'); }
        if (response.status === 403) throw new SpotifyError('forbidden', 'Spotify denied access. Check the app allowlist and playlist ownership or collaboration.');
        if (response.status === 429) {
          const header = response.headers.get('Retry-After');
          const seconds = Number(header);
          retryAt = Number.isFinite(seconds) && seconds > 0 ? now() + seconds * 1000 : Math.max(now() + 1000, Date.parse(header || '') || now() + 30000);
          throw new SpotifyError('rate-limit', 'Spotify request limit reached. Retry after the cooldown.', retryAt);
        }
        if (!response.ok) throw new SpotifyError('api', response.status === 404 ? 'Spotify device is unavailable. Enable playback again.' : 'Spotify could not complete this action. Retry when ready.');
        if (response.status === 204) return undefined as T;
        const data = await response.json();
        if (signal.aborted || version !== auth.generation) throw new DOMException('Session ended', 'AbortError');
        return data as T;
      }
      throw new SpotifyError('auth', 'Reconnect Spotify.');
    },
  };
}
