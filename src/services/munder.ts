// S10 Munder-Difflin unresolved state (S10-Munder-Difflin-Spec.md).
//
// Munder-Difflin has no verified address and no interface evidence. The S10
// ticket is deferred. This module records the honest unresolved state: it
// makes no network call, claims no capability, maps no entity, and invents no
// fallback URL. Unknown is not zero (R02 section 1).

import type { SanitizedError, ServiceEnvelope } from './types.ts';
import { isoFromMs } from './types.ts';

export type MunderWorkspaceData = null;

export type MunderViewModel = {
  appId: 'munder';
  envelope: ServiceEnvelope<MunderWorkspaceData>;
  data: MunderWorkspaceData;
  transformation: 'derived-from-envelope';
};

export function createMunderState(now: () => number = () => Date.now()): MunderViewModel {
  const observedAt = isoFromMs(now());
  const error: SanitizedError = {
    code: 'service-unresolved',
    message: 'Munder-Difflin has no verified address or interface yet. This service stays unresolved until S10 discovery records evidence.',
    recovery: null,
  };
  const envelope: ServiceEnvelope<MunderWorkspaceData> = {
    serviceId: 'munder',
    status: 'unknown',
    observedAt,
    staleAfter: null,
    capabilities: [],
    data: null,
    error,
  };
  return { appId: 'munder', envelope, data: null, transformation: 'derived-from-envelope' };
}