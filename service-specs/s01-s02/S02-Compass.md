# S02 Compass Phase 2 Service Specification

Status: DRAFT, evidence-first. This document authorizes no runtime registry entry.
Revision: 1.
Date: 2026-10-17.
Project: /home/brainiac/projects/breezeos-94.
Owner: OpenCode / DeepSeek.
Authority: BreezeOS-94-Master-Plan.md section 18 (S02). Contract-Specification.md sections 2, 3, 5, 7, 8, 14.
Service facts: Service-Inventory.md (R01), record S02.

This document defines the S02 acceptance contract.
It does not authorize service requests, credential access, or application source changes.
This document records no live Compass directory data.

## 1. Terms

Define each term once. Use the same term everywhere in this document.

| Term | Meaning |
| --- | --- |
| Adapter | The OpenCode-owned connector that talks to Compass. |
| Capability | A verified read-only operation that an application may expose. |
| Credential | A username, password, token, or cookie. |
| Directory | The curated list of services and documents that Compass manages. |
| Envelope | The normalized service response that wraps domain data. |
| Fixture | Labeled demo data for development or testing. |
| Gateway | The server-side component that holds secrets and restricts upstream targets. |
| Native URL | The Compass address that the browser opens directly. |
| Read-only | An operation that observes data and changes nothing. |
| Stale | Data older than its declared freshness limit. |
| Verified | Backed by a recorded read-only probe. |

The word "must" marks a binding rule.
The word "should" marks a strong recommendation.

## 2. Verified and unresolved facts

### 2.1 Verified by R01 and the lane probe

- The HTTPS endpoint `https://compass.tenagarcia.es/` is reachable.
- The root path returns HTTP 200 with `text/html`.
- The host identifies as Caddy.
- DNS resolves the hostname to `10.10.10.1`.
- The root response carries `cache-control: private, max-age=30`.
- The ordinary agents-hermes bridge cannot reach the host-routed services.
  The adapter must run under a host-network context.

### 2.2 Verified by the lane probe on 2026-10-17

- The root page is a server-rendered htmx application.
  It loads htmx, iconify, and app.js from `/static`.
- `GET /api/` returns 404 with `text/plain`.
- `GET /healthz` returns 404 with `text/plain`.
- `GET /robots.txt` returns 404 with `text/plain`.
- `GET /openapi.json` returns 404 with `text/plain`.
- `GET /swagger.json` returns 404 with `text/plain`.
- No public API route exists at common discovery paths.
- The root page is private and short-lived.

### 2.3 Unresolved until adapter evidence

None of these have a verified check. Claim none of them as a capability.

- The real API and its authentication.
- Directory entry content and field shape.
- Service status values and their timestamps.
- Mappings and deduplication behavior.
- The freshness envelope of the directory.
- Permissions and per-account visibility.
- Embedding restrictions.
- Whether the service API is usable from the browser or only server-side.

## 3. Classification

R02 section 14 sets these values. This document does not change them.

| Item | Value |
| --- | --- |
| Projected integration class | read-only-summary |
| IntegrationClass now | not assigned |
| IntegrationSource now | unresolved |
| Runtime registry entry | Excluded until S02 acceptance passes |

A projected class is a target, not a verified claim.
It grants no capability.
The runtime registry currently has no compass entry. The S02 ticket adds one only after acceptance.

## 4. Capability matrix

| Capability | Verified now | Evidence required | Status |
| --- | --- | --- | --- |
| List the curated directory | No | Recorded read-only probe of a real API route | unresolved |
| Read status for one service | No | Recorded read-only status response | unresolved |
| Preserve curated entries | No | Recorded import and comparison probe | unresolved |

Rule: a capability becomes verified only after its evidence row passes acceptance.
Until then the presentation uses the fixture label and the native fallback.

## 5. Auth and permission boundaries

### 5.1 Authentication

- Compass has no public API at common discovery paths.
  The API requires an authenticated session.
- The browser must never receive a Compass credential.
- If the integration needs a credential, the gateway holds it server-side.
  This matches R02 AuthRequirement kind 'gateway-credential'.
- BreezeOS stores no Compass credential in code, storage, or reports.
- Native login happens at the native URL in a new browser context.

### 5.2 Permission boundary

- Phase 2 covers read-only behavior only.
- Import, update, and delete are out of scope.
  They require separate bounded action tickets per the Master Plan.
- Per-account visibility remains unresolved until the S02 evidence records it.

Rule: no read-only probe may issue a mutation command.
The acceptance tests assert this.

## 6. Data contract

Projected contract. The exact upstream mapping is evidence-required.
It is not a verified capability until the probe records it.

```ts
type CompassDirectoryEntry = {
  entryId: string;                // stable server identifier
  name: string;                   // display name from the source
  kind: 'service' | 'document' | 'unknown';
  url: string | null;             // verified HTTPS link when reported
  status: 'up' | 'down' | 'unknown';
  observedAt: string;             // ISO 8601 UTC
};
```

Rules:

1. The adapter returns one directory list per request.
2. A null url renders as disabled, never as a broken link.
3. Unknown status renders as unknown, never as up.
4. The adapter discards a response that arrives after a newer request.
5. The exact field names and routes are evidence-required.
   The ticket records them before the adapter claims them.

## 7. Freshness

1. The envelope carries `observedAt` and `staleAfter` per R02 section 5.
2. Initial policy: the directory is stale 120 seconds after observation.
3. The S02 ticket records measured change latency.
   It may tighten the limit to match the measured value.
4. The limit never loosens below a recorded measured value without evidence.
5. A stale marker is separate from the status value.
6. Offline with cached values still shows offline and stale.

## 8. Error and expired-session states

Map upstream outcomes to R02 ServiceStatus.

| Upstream outcome | Status | Recovery |
| --- | --- | --- |
| Directory returned within freshness | ready | none |
| Mid-session HTTP 401 | unauthorized | native login at the native URL |
| Host unreachable | offline | retry later |
| Operation not supported | unsupported | explanation |
| Sanitized failure | error | retry or native fallback |
| No observation yet | unknown | explicit checking state |

Rules:

1. An expired session transitions to `unauthorized`.
   It never shows the cached directory as current.
2. No automatic retry after an ambiguous network result.
   The user decides between re-check and retry.
3. An error message must not leak credentials, tokens, host paths, or personal data.
4. A stable machine-readable code identifies each failure.

## 9. Native-launch fallback

| Item | Value |
| --- | --- |
| nativeUrl | `https://compass.tenagarcia.es/` |
| onFailure | native-fallback |

Rules:

1. The native URL stays the supported path until a capability becomes verified.
2. A fallback control opens the native URL in a new browser context.
3. The browser handles its own login at the native URL.
4. The registry keeps the integration excluded until S02 acceptance passes.
5. Until a registry entry exists, the native-launch control is the only path.

## 10. Fixture treatment

- Any simulated Compass view is a fixture.
  It carries the permanent `[FIXTURE / DEMO]` label per V03.
- A fixture label stays until the matching capability becomes verified.
- Any capability still unresolved keeps its label or stays hidden.
- Fixture data stays out of production claims.
- Acceptance evidence uses labeled fixture data only.
  It never copies live Compass data into the repository.

## 11. Adapter and view model contract

The presentation consumes only this view model interface.
The adapter embeds the R02 ServiceEnvelope in the view model.

```ts
type CompassViewModel = {
  appId: 'compass';
  envelope: ServiceEnvelope<CompassDirectoryEntry[]>;
  data: CompassDirectoryEntry[] | null;
  transformation: 'derived-from-envelope';
};
```

Rules:

1. The adapter derives view data from the envelope data only.
2. The presentation renders status honestly from the envelope.
3. A null url renders as disabled, never as a broken link.
4. The adapter invents no entry, status, or timestamp.

## 12. Acceptance tests

### 12.1 Evidence requirements

- The S02 ticket runs under a host-network context.
- The ticket discovers the API through an authenticated, read-only session.
- The ticket records every probe command and its result.
- The evidence record lives in `proofs/s02/`.
- The record shows timestamps, status codes, and error bodies.
- The record contains no credential value.
- The record contains no personal data.

### 12.2 Unit checks

Planned file: `tests/compass-adapter.test.ts`.
The tests mock the upstream. All data carries a fixture label.

1. A directory request returns entries within freshness.
2. A null url maps to disabled, not to a broken link.
3. Unknown status maps to unknown, not to up.
4. The adapter discards a late response after a newer request.
5. A mid-session HTTP 401 transitions the status to `unauthorized`.
6. An unreachable host transitions the status to `offline`.
7. No mutation command appears in any adapter call.
8. No error message contains a credential or a host path.

### 12.3 Browser checks

Planned file: `tests/compass-browser.cjs`.
The tests mock the upstream endpoints.

1. A directory renders entries with honest status.
2. A null url entry renders disabled.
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
| Evidence record | Probe transcript accepted in `proofs/s02/` |
| Registry | Entry added only with class read-only-summary, source verified |
| Fixture label | Cleared only for verified capabilities |

## 13. Definition of done

S02 completes when every acceptance gate passes and reviewers accept the evidence record.
A gate that fails is a bug or a backlog item, not a partial pass.
Until done, Compass stays excluded from the runtime registry.
The capability matrix stays unresolved because no public API route exists and no authenticated session is available to this lane.
