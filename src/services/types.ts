// R02 Contract-Specification.md section 5: service response envelope types.
// Shared by every read-only adapter. No React, no DOM: runs under node --test.

export type ServiceStatus = 'ready' | 'unauthorized' | 'offline' | 'unsupported' | 'error' | 'unknown';

export type SanitizedError = {
  code: string;               // stable machine-readable code
  message: string;            // sanitized, user-facing explanation
  recovery: string | null;    // for example 'retry' or 'native-login'
};

export type ServiceEnvelope<T> = {
  serviceId: string;
  status: ServiceStatus;
  observedAt: string;         // ISO 8601 UTC
  staleAfter: string | null;  // ISO 8601 UTC
  capabilities: string[];     // verified operations for this response
  data: T | null;
  error: SanitizedError | null;
};

// Authorization state is recorded separately from the response status.
// A 200 never implies authorized access by itself.
export type AuthState = 'anonymous' | 'caller-supplied';

export type RequestProbe = {
  path: string;
  method: string;
  status: number | null;      // null when the request never reached the service
  contentType: string | null;
  shape: string;              // observed response shape, for example 'json-services'
};

export type ProbeMeta = {
  auth: AuthState;
  requests: RequestProbe[];
};

export function isoFromMs(ms: number): string {
  return new Date(ms).toISOString();
}