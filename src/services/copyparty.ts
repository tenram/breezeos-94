// S03 Copyparty read-only adapter (S03-Copyparty-Spec.md). Accepts the envelope
// contract from Contract-Specification.md section 5 and the R02 view-model shape.
//
// Verified facts (R01, 2026-10-17): the HTTPS endpoint returns HTTP 401 with
// WWW-Authenticate: Basic realm="restricted"; DNS resolves to 10.10.10.1.
// No listing, pagination, unicode, download, or permission capability is
// verified. This adapter maps a listing only when a probe records one, and it
// never claims a capability: every envelope carries an empty capabilities list.
//
// The exact upstream request mapping is evidence-required (spec section 6 rule 6).
// LISTING_PATH is the projected browse target, not a verified capability. The
// page window and opaque cursor are adapter-local presentation details; the
// "paginate large folders" capability stays unresolved until a recorded probe.

import { fetchJson, recordRequest } from './http.ts';
import { guardLatest } from './latest.ts';
import type { AuthState, ProbeMeta, RequestProbe, SanitizedError, ServiceEnvelope, ServiceStatus } from './types.ts';
import { isoFromMs } from './types.ts';

export type CopypartyEntryKind = 'file' | 'folder';

export type CopypartyEntry = {
  name: string;              // decoded from the server listing
  kind: CopypartyEntryKind;
  size: number | null;       // bytes; null when the server reports none
  modifiedAt: string | null; // ISO 8601 UTC when reported
  url: string | null;        // verified HTTPS link to the item
};

export type CopypartyFolderPage = {
  entries: CopypartyEntry[];
  next: string | null;       // opaque cursor; null means the last page
};

export type CopypartyViewModel = {
  appId: 'copyparty';
  envelope: ServiceEnvelope<CopypartyFolderPage>;
  data: CopypartyFolderPage | null;
  transformation: 'derived-from-envelope';
};

export type CopypartyAdapterEnv = {
  baseUrl: string;
  token?: string;
  fetch: typeof fetch;
  now?: () => number;
  freshnessMs?: number;
  pageSize?: number;
};

export type CopypartyResult = { model: CopypartyViewModel; probe: ProbeMeta };

const DEFAULT_FRESHNESS_MS = 60_000;   // spec section 7 rule 2
const DEFAULT_PAGE_SIZE = 500;
const LISTING_PATH = '/?ls';
const REPLACEMENT = '\uFFFD';          // marks bytes lost during decode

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

function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) return Number(v);
  return null;
}

function iso(v: unknown): string | null {
  if (typeof v !== 'string' || v.trim() === '') return null;
  const t = new Date(v);
  return Number.isNaN(t.getTime()) ? null : t.toISOString();
}

function toEntry(raw: unknown): CopypartyEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const name = typeof r.name === 'string' && r.name ? r.name : (typeof r.href === 'string' ? r.href.replace(/\/$/, '') : '');
  if (!name) return null;
  const type = String(r.type ?? r.kind ?? '').toLowerCase();
  const isDir = type === 'folder' || type === 'dir' || r.is_dir === true || r.isdir === true || (typeof r.href === 'string' && r.href.endsWith('/'));
  const url = pickUrl(r.url ?? r.href);
  const mtime = typeof r.ts === 'number' ? new Date(r.ts * 1000).toISOString() : (r.modified ?? r.modified_at ?? r.mtime);
  return {
    name,
    kind: isDir ? 'folder' : 'file',
    size: num(r.sz ?? r.size),
    modifiedAt: iso(mtime),
    url,
  };
}

function listOf(json: unknown): unknown[] | null {
  if (Array.isArray(json)) return json;
  if (json && typeof json === 'object') {
    const obj = json as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items;
    if (Array.isArray(obj.entries)) return obj.entries;
    if (Array.isArray(obj.dirs) || Array.isArray(obj.files)) {
      const dirs = Array.isArray(obj.dirs) ? obj.dirs : [];
      const files = Array.isArray(obj.files) ? obj.files : [];
      return [...dirs, ...files];
    }
  }
  return null;
}

function hasInvalidUtf8(entries: CopypartyEntry[]): boolean {
  return entries.some((e) => e.name.includes(REPLACEMENT));
}

export function createCopypartyAdapter(env: CopypartyAdapterEnv): { probe: (cursor?: string | null) => Promise<CopypartyResult | null> } {
  const fetcher = env.fetch;
  const baseUrl = env.baseUrl.replace(/\/+$/, '');
  const now = env.now ?? (() => Date.now());
  const freshnessMs = env.freshnessMs ?? DEFAULT_FRESHNESS_MS;
  const pageSize = env.pageSize ?? DEFAULT_PAGE_SIZE;
  const token = env.token;
  const auth: AuthState = token ? 'caller-supplied' : 'anonymous';
  const run = guardLatest();

  const probe = (cursor?: string | null): Promise<CopypartyResult | null> => run(async (): Promise<CopypartyResult> => {
    const observedAtMs = now();
    const observedAt = isoFromMs(observedAtMs);
    const result = await fetchJson(fetcher, baseUrl + LISTING_PATH, token);
    const requests: RequestProbe[] = [
      recordRequest(LISTING_PATH, result, result.kind === 'response' ? (listOf(result.probe.json) ? 'json-listing' : result.probe.shape) : undefined),
    ];

    const make = (status: ServiceStatus, error: SanitizedError | null, data: CopypartyFolderPage | null, staleAfter: string | null): CopypartyResult => {
      const envelope: ServiceEnvelope<CopypartyFolderPage> = {
        serviceId: 'copyparty',
        status,
        observedAt,
        staleAfter,
        capabilities: [],
        data,
        error,
      };
      const model: CopypartyViewModel = { appId: 'copyparty', envelope, data, transformation: 'derived-from-envelope' };
      return { model, probe: { auth, requests } };
    };

    if (result.kind === 'offline') {
      return make('offline', {
        code: 'network-unreachable',
        message: 'Copyparty did not respond from this browser. The service may be offline or the browser may block the request.',
        recovery: 'retry',
      }, null, null);
    }
    if (result.probe.status === 401) {
      return make('unauthorized', {
        code: 'unauthorized',
        message: 'Copyparty rejected this read. Sign in at the native address to continue.',
        recovery: 'native-login',
      }, null, null);
    }
    if (result.probe.status !== 200 || result.probe.shape === 'unexpected') {
      return make('error', {
        code: 'browse-check-failed',
        message: 'Copyparty answered the browse check with an unexpected result.',
        recovery: 'retry',
      }, null, null);
    }
    if (result.probe.shape === 'html') {
      return make('unsupported', {
        code: 'not-an-api',
        message: 'This Copyparty address serves the web shell, not the read API, from this browser context.',
        recovery: 'native-fallback',
      }, null, null);
    }
    if (result.probe.shape !== 'json' || result.probe.json === null || typeof result.probe.json !== 'object') {
      return make('error', {
        code: 'invalid-response',
        message: 'Copyparty returned a payload the read adapter could not parse.',
        recovery: 'retry',
      }, null, null);
    }
    const raw = listOf(result.probe.json);
    if (raw === null) {
      return make('error', {
        code: 'schema-mismatch',
        message: 'Copyparty did not return a folder listing in the expected shape.',
        recovery: 'retry',
      }, null, null);
    }
    const all = raw.map(toEntry).filter((e): e is CopypartyEntry => e !== null);
    if (hasInvalidUtf8(all)) {
      return make('error', {
        code: 'invalid-utf8',
        message: 'Copyparty returned a file name the adapter could not decode as UTF-8. No name is guessed.',
        recovery: 'retry',
      }, null, null);
    }

    const parsedCursor = cursor == null ? 0 : Number.parseInt(cursor, 10);
    const start = Number.isFinite(parsedCursor) && parsedCursor > 0 ? Math.min(parsedCursor, all.length) : 0;
    const page = all.slice(start, start + pageSize);
    const next = start + pageSize < all.length ? String(start + pageSize) : null;
    const data: CopypartyFolderPage = { entries: page, next };
    return make('ready', null, data, isoFromMs(observedAtMs + freshnessMs));
  });

  return { probe };
}