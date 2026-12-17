// Shared read-only JSON probe. GET only: no adapter call ever issues a
// mutation. Records status, content type, and response shape separately from
// authorization state. A caller-supplied token is attached as a Bearer header
// but is never persisted, logged, or included in the probe record.

import type { RequestProbe } from './types.ts';

export type JsonProbe = {
  ok: boolean;
  status: number | null;
  contentType: string | null;
  shape: string;
  json: unknown;
};

export type FetchResult = { kind: 'response'; probe: JsonProbe } | { kind: 'offline' };

const TIMEOUT_MS = 8_000;

export async function fetchJson(fetcher: typeof fetch, url: string, token: string | undefined): Promise<FetchResult> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (token) {
    if (token.startsWith('Basic ')) {
      headers.authorization = token;
    } else if (token.startsWith('Bearer ')) {
      headers.authorization = token;
      headers['x-api-key'] = token.slice('Bearer '.length);
    } else {
      headers.authorization = `Bearer ${token}`;
      headers['x-api-key'] = token;
    }
  }
  try {
    const res = await fetcher(url, { method: 'GET', headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const contentType = res.headers.get('content-type') ?? null;
    let text: string;
    try {
      text = await res.text();
    } catch {
      return { kind: 'offline' };
    }
    const trimmed = text.trim();
    let shape: JsonProbe['shape'];
    let parsed: unknown = null;
    if (contentType?.includes('text/html')) {
      shape = 'html';
    } else if (contentType?.includes('json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
      shape = 'json';
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        shape = 'unexpected';
      }
    } else if (trimmed === '') {
      shape = 'empty';
    } else {
      shape = 'text';
    }
    return { kind: 'response', probe: { ok: res.ok, status: res.status, contentType, shape, json: parsed } };
  } catch {
    // Network-level failure or CORS rejection: the request never produced a response.
    return { kind: 'offline' };
  }
}

export function recordRequest(path: string, result: FetchResult, shape?: string): RequestProbe {
  if (result.kind === 'offline') return { path, method: 'GET', status: null, contentType: null, shape: 'offline' };
  return { path, method: 'GET', status: result.probe.status, contentType: result.probe.contentType, shape: shape ?? result.probe.shape };
}

export function classifyServicesPath(probe: JsonProbe): string {
  if (probe.shape === 'json') {
    const json = probe.json as Record<string, unknown> | null;
    if (json && typeof json === 'object' && Array.isArray(json.services)) {
      return json.services.length === 0 ? 'json-services-empty' : 'json-services';
    }
  }
  return probe.shape;
}