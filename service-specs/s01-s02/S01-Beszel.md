# S01 Beszel Phase 2 Service Specification

Status: DRAFT, evidence-first. This document authorizes no runtime registry entry.
Revision: 1.
Date: 2026-10-17.
Project: /home/brainiac/projects/breezeos-94.
Owner: OpenCode / DeepSeek.
Authority: BreezeOS-94-Master-Plan.md section 18 (S01). Contract-Specification.md sections 2, 3, 5, 7, 8, 14.
Service facts: Service-Inventory.md (R01), record S01.

This document defines the S01 acceptance contract.
It does not authorize service requests, credential access, or application source changes.
This document records no live Beszel telemetry.

## 1. Terms

Define each term once. Use the same term everywhere in this document.

| Term | Meaning |
| --- | --- |
| Adapter | The OpenCode-owned connector that talks to Beszel. |
| Capability | A verified read-only operation that an application may expose. |
| Credential | A username, password, token, or cookie. |
| Envelope | The normalized service response that wraps domain data. |
| Fixture | Labeled demo data for development or testing. |
| Gateway | The server-side component that holds secrets and restricts upstream targets. |
| Native URL | The Beszel address that the browser opens directly. |
| Read-only | An operation that observes data and changes nothing. |
| Stale | Data older than its declared freshness limit. |
| Verified | Backed by a recorded read-only probe. |

The word "must" marks a binding rule.
The word "should" marks a strong recommendation.

## 2. Verified and unresolved facts

### 2.1 Verified by R01 and the lane probe

- The HTTPS endpoint `https://beszel.tenagarcia.es` is reachable.
- The root path returns HTTP 200 with `text/html`.
- The host identifies as Caddy.
- DNS resolves the hostname to `10.10.10.1`.
- The web shell title is "Beszel". It loads a hashed Vite asset.
- The ordinary agents-hermes bridge cannot reach the host-routed services.
  The adapter must run under a host-network context.

### 2.2 Verified by the lane probe on 2026-10-17

- `GET /api/v0/hosts` returns the web shell, not an API response.
  The response is HTTP 200 with `text/html` and 1234 bytes.
- `GET /healthz` returns the web shell.
- `GET /robots.txt` returns the web shell. No robots file exists.
- The token-authenticated API is not routed at this hostname.

### 2.3 Unresolved until adapter evidence

None of these have a verified check. Claim none of them as a capability.

- The real API origin and its token scheme.
- Host list content and field shape.
- Live metric values and their timestamps.
- History series and their time windows.
- The freshness envelope of metrics.
- Permissions and per-token visibility.
- Embedding restrictions.
- Whether the service API is usable from the browser or only server-side.

## 3. Classification

R02 section 14 sets these values. This document does not change them.

| Item | Value |
| --- | --- |
| Projected integration class | read-only-summary |
| IntegrationClass now | not assigned |
| IntegrationSource now | unresolved |
| Runtime registry entry | Excluded until S01 acceptance passes |

A projected class is a target, not a verified claim.
It grants no capability.

## 4. Capability matrix

| Capability | Verified now | Evidence required | Status |
| --- | --- | --- | --- |
| List hosts with live metrics | No | Recorded read-only probe of a real API route | unresolved |
| Read history for one host | No | Recorded read-only probe of the history route | unresolved |
| Report system health | No | Recorded read-only health response | unresolved |

Rule: a capability becomes verified only after its evidence row passes acceptance.
Until then the presentation uses the fixture label and the native fallback.

## 5. Auth and permission boundaries

### 5.1 Authentication

- Beszel uses a token in its API. The token scheme is not verified at this hostname.
- The browser must never receive a Beszel token.
- If the integration needs a token, the gateway holds it server-side.
  This matches R02 AuthRequirement kind 'gateway-credential'.
- BreezeOS stores no Beszel token in code, storage, or reports.
- Native login happens at the native URL in a new browser context.

### 5.2 Permission boundary

- Phase 2 covers read-only behavior only.
- No read-only probe may issue a mutation command.
  The acceptance tests assert this.
- Per-token visibility remains unresolved until the S01 evidence records it.

## 6. Data contract

Projected contract. The exact upstream mapping is evidence-required.
It is not a verified capability until the probe records it.

```ts
type BeszelHost = {
  hostId: string;                 // stable server identifier
  name: string;                   // display name from the source
  status: 'up' | 'down' | 'unknown';
  metrics: {
    cpuPct: number | null;        // percent
    memPct: number | null;        // percent
    diskPct: number | null;       // percent
    tempC: number | null;         // Celsius
    observedAt: string;           // ISO 8601 UTC
  };
};

type BeszelHistoryPoint = {
  at: string;                     // ISO 8601 UTC
  value: number;
};
```

Rules:

1. The adapter returns one host list per request.
2. A null metric renders as unknown, never as zero.
3. The adapter discards a response that arrives after a newer request.
4. The adapter derives all values from the verified source only.
5. The exact field names and routes are evidence-required.
   The ticket records them before the adapter claims them.

## 7. Freshness

1. The envelope carries `observedAt` and `staleAfter` per R02 section 5.
2. Initial policy: live metrics are stale 60 seconds after observation.
3. The S01 ticket records measured change latency.
   It may tighten the limit to match the measured value.
4. The limit never loosens below a recorded measured value without evidence.
5. A stale marker is separate from the status value.
6. Offline with cached values still shows offline and stale.

## 8. Error and expired-session states

Map upstream outcomes to R02 ServiceStatus.

| Upstream outcome | Status | Recovery |
| --- | --- | --- |
| Metrics returned within freshness | ready | none |
| Mid-session HTTP 401 | unauthorized | native login at the native URL |
| Host unreachable | offline | retry later |
| Operation not supported | unsupported | explanation |
| Sanitized failure | error | retry or native fallback |
| No observation yet | unknown | explicit checking state |

Rules:

1. An expired session transitions to `unauthorized`.
   It never shows cached metrics as current.
2. No automatic retry after an ambiguous network result.
   The user decides between re-check and retry.
3. An error message must not leak credentials, tokens, host paths, or personal data.
4. A stable machine-readable code identifies each failure.

## 9. Native-launch fallback

| Item | Value |
| --- | --- |
| nativeUrl | `https://beszel.tenagarcia.es` |
| onFailure | honest-state |

Rules:

1. The native URL stays the supported path until a capability becomes verified.
2. A fallback control opens the native URL in a new browser context.
3. The browser handles its own login at the native URL.
4. The registry keeps the integration excluded until S01 acceptance passes.
5. While the entry is a fixture, the view shows the fixture label with honest-state.

## 10. Fixture treatment

- The current simulated Beszel view is a fixture.
  It carries the permanent `[FIXTURE / DEMO]` label per V03.
- A fixture label stays until the matching capability becomes verified.
- Any capability still unresolved keeps its label or stays hidden.
- Fixture data stays out of production claims.
- Acceptance evidence uses labeled fixture data only.
  It never copies live Beszel data into the repository.

## 11. Adapter and view model contract

The presentation consumes only this view model interface.
The adapter embeds the R02 ServiceEnvelope in the view model.

```ts
type BeszelViewModel = {
  appId: 'beszel';
  envelope: ServiceEnvelope<BeszelHost[]>;
  data: BeszelHost[] | null;
  transformation: 'derived-from-envelope';
};
```

Rules:

1. The adapter derives view data from the envelope data only.
2. The presentation renders status honestly from the envelope.
3. A null metric renders as unknown, never as a fake zero.
4. The adapter invents no metric, host, or timestamp.

## 12. Acceptance tests

### 12.1 Evidence requirements

- The S01 ticket runs under a host-network context.
- The ticket records every probe command and its result.
- The evidence record lives in `proofs/s01/`.
- The record shows timestamps, status codes, and error bodies.
- The record contains no credential value.
- The record contains no personal data.

### 12.2 Unit checks

Planned file: `tests/beszel-adapter.test.ts`.
The tests mock the upstream. All data carries a fixture label.

1. A host list request returns hosts within freshness.
2. A null metric maps to unknown, never to zero.
3. The adapter discards a late response after a newer request.
4. A mid-session HTTP 401 transitions the status to `unauthorized`.
5. An unreachable host transitions the status to `offline`.
6. No mutation command appears in any adapter call.
7. No error message contains a credential or a host path.

### 12.3 Browser checks

Planned file: `tests/beszel-browser.cjs`.
The tests mock the upstream endpoints.

1. A host list renders hosts and metrics with honest status.
2. A null metric renders as unknown, not as zero.
3. An unauthorized state shows the native-login recovery action.
4. An offline state shows the offline marker and stale data if cache exists.
5. The native-fallback control opens the native URL.
6. Fixture entries keep the `[FIXTURE / DEMO]` label.
7. Keyboard focus and reduced-motion work on every control.

### 12.4 Acceptance gates

| Gate | Pass condition |
| --- | --- |
| Unit checks | All planned checks pass |
| Browser checks | All planned checks pass |
| Build | `npm run build` passes |
| Evidence record | Probe transcript accepted in `proofs/s01/` |
| Registry | Entry added only with class read-only-summary, source verified |
| Fixture label | Cleared only for verified capabilities |

## 13. Definition of done

S01 completes when every acceptance gate passes and reviewers accept the evidence record.
A gate that fails is a bug or a backlog item, not a partial pass.
Until done, Beszel stays excluded from the runtime registry.
The capability matrix stays unresolved because the API route is unverified and no token is available to this lane.
