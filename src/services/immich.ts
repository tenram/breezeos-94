// S04 Immich read-only adapter (S04-Immich-Spec.md). Accepts the envelope
// contract from Contract-Specification.md section 5 and the R02 view-model shape.
//
// Verified facts (R01, 2026-10-17): the HTTPS root returns HTTP 200. Whether that
// 200 is a public view or a login page is unresolved. No album, thumbnail,
// pagination, or visibility capability is verified. This adapter maps an album
// list only when a probe records one, and it never claims a capability: every
// envelope carries an empty capabilities list.
//
// The exact upstream request mapping is evidence-required (spec section 6 rule 5).
// ALBUMS_PATH is the projected album target, not a verified capability. A cover
// thumbnail URL is kept only when a bounded fetch verifies it (spec section 6
// rule 4); otherwise it is null and the presentation shows an unavailable state.
// photoCount is number | null: the adapter reports the server count when present
// and never estimates one (spec section 11 rule 4).

import { fetchJson, recordRequest } from './http.ts';
import { guardLatest } from './latest.ts';
import type { AuthState, ProbeMeta, RequestProbe, SanitizedError, ServiceEnvelope, ServiceStatus } from './types.ts';
import { isoFromMs } from './types.ts';

export type ImmichAlbum = {
  id: string;
  name: string;
  photoCount: number | null; // server-reported count; null when not reported. Never estimated.
  coverThumbnailUrl: string | null; // verified when a bounded fetch succeeds
};

export type ImmichAlbumPage = {
  albums: ImmichAlbum[];
  next: string | null;       // opaque cursor; null means the last page
};

export type ImmichViewModel = {
  appId: 'immich';
  envelope: ServiceEnvelope<ImmichAlbumPage>;
  data: ImmichAlbumPage | null;
  transformation: 'derived-from-envelope';
};

export type ImmichAdapterEnv = {
  baseUrl: string;
  token?: string;
  fetch: typeof fetch;
  now?: () => number;
  freshnessMs?: number;
  pageSize?: number;
};

export type ImmichResult = { model: ImmichViewModel; probe: ProbeMeta };

const DEFAULT_FRESHNESS_MS = 60_000;   // spec section 7 rule 2
const DEFAULT_PAGE_SIZE = 500;
const ALBUMS_PATH = '/api/albums';

function pickUrl(v: unknown, baseUrl: string): string | null {
  if (typeof v !== 'string' || v.trim() === '') return null;
  if (v.startsWith('/')) return pickUrl(baseUrl + v, baseUrl);
  let parsed: URL;
  try {
    parsed = new URL(v);
  } catch {
    return null;
  }
  return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? v : null;
}

function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) return Number(v);
  return null;
}

function toAlbum(raw: unknown): ImmichAlbum | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && r.id ? r.id : '';
  const name = typeof r.albumName === 'string' && r.albumName ? r.albumName : (typeof r.name === 'string' ? r.name : '');
  if (!id && !name) return null;
  return {
    id,
    name,
    photoCount: num(r.assetCount ?? r.photoCount),
    coverThumbnailUrl: null, // set only after verification below
  };
}

function albumsOf(json: unknown): unknown[] | null {
  if (Array.isArray(json)) return json;
  if (json && typeof json === 'object') {
    const obj = json as Record<string, unknown>;
    if (Array.isArray(obj.albums)) return obj.albums;
  }
  return null;
}

export function createImmichAdapter(env: ImmichAdapterEnv): { probe: (cursor?: string | null) => Promise<ImmichResult | null> } {
  const fetcher = env.fetch;
  const baseUrl = env.baseUrl.replace(/\/+$/, '');
  const now = env.now ?? (() => Date.now());
  const freshnessMs = env.freshnessMs ?? DEFAULT_FRESHNESS_MS;
  const pageSize = env.pageSize ?? DEFAULT_PAGE_SIZE;
  const token = env.token;
  const auth: AuthState = token ? 'caller-supplied' : 'anonymous';
  const run = guardLatest();

  const probe = (cursor?: string | null): Promise<ImmichResult | null> => run(async (): Promise<ImmichResult> => {
    const observedAtMs = now();
    const observedAt = isoFromMs(observedAtMs);
    const result = await fetchJson(fetcher, baseUrl + ALBUMS_PATH, token);
    const requests: RequestProbe[] = [
      recordRequest(ALBUMS_PATH, result, result.kind === 'response' ? (albumsOf(result.probe.json) ? 'json-albums' : result.probe.shape) : undefined),
    ];

    const make = (status: ServiceStatus, error: SanitizedError | null, data: ImmichAlbumPage | null, staleAfter: string | null): ImmichResult => {
      const envelope: ServiceEnvelope<ImmichAlbumPage> = {
        serviceId: 'immich',
        status,
        observedAt,
        staleAfter,
        capabilities: [],
        data,
        error,
      };
      const model: ImmichViewModel = { appId: 'immich', envelope, data, transformation: 'derived-from-envelope' };
      return { model, probe: { auth, requests } };
    };

    if (result.kind === 'offline') {
      return make('offline', {
        code: 'network-unreachable',
        message: 'Immich did not respond from this browser. The service may be offline or the browser may block the request.',
        recovery: 'retry',
      }, null, null);
    }
    if (result.probe.status === 401) {
      return make('unauthorized', {
        code: 'unauthorized',
        message: 'Immich rejected this read. Sign in at the native address to continue.',
        recovery: 'native-login',
      }, null, null);
    }
    if (result.probe.status !== 200 || result.probe.shape === 'unexpected') {
      return make('error', {
        code: 'albums-check-failed',
        message: 'Immich answered the albums check with an unexpected result.',
        recovery: 'retry',
      }, null, null);
    }
    if (result.probe.shape === 'html') {
      return make('unsupported', {
        code: 'not-an-api',
        message: 'This Immich address serves the login page or web shell, not the read API, from this browser context.',
        recovery: 'native-fallback',
      }, null, null);
    }
    if (result.probe.shape !== 'json' || result.probe.json === null || typeof result.probe.json !== 'object') {
      return make('error', {
        code: 'invalid-response',
        message: 'Immich returned a payload the read adapter could not parse.',
        recovery: 'retry',
      }, null, null);
    }
    const raw = albumsOf(result.probe.json);
    if (raw === null) {
      return make('error', {
        code: 'schema-mismatch',
        message: 'Immich did not return an album list in the expected shape.',
        recovery: 'retry',
      }, null, null);
    }
    const albums: ImmichAlbum[] = [];
    for (const item of raw) {
      const a = toAlbum(item);
      if (!a) continue;
      const candidate = pickUrl((item as Record<string, unknown>).coverThumbnailUrl, baseUrl);
      if (candidate) {
        const thumb = await fetchJson(fetcher, candidate, token);
        requests.push(recordRequest(candidate, thumb, thumb.kind === 'response' ? thumb.probe.shape : undefined));
        if (thumb.kind === 'response' && thumb.probe.ok) a.coverThumbnailUrl = candidate;
      }
      albums.push(a);
    }

    const parsedCursor = cursor == null ? 0 : Number.parseInt(cursor, 10);
    const start = Number.isFinite(parsedCursor) && parsedCursor > 0 ? Math.min(parsedCursor, albums.length) : 0;
    const page = albums.slice(start, start + pageSize);
    const next = start + pageSize < albums.length ? String(start + pageSize) : null;
    const data: ImmichAlbumPage = { albums: page, next };
    return make('ready', null, data, isoFromMs(observedAtMs + freshnessMs));
  });

  return { probe };
}