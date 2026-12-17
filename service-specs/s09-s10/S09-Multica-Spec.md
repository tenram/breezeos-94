# S09 Multica Phase 2 Service Specification

Status: DRAFT, evidence-first. No runtime registry entry is authorized.
Revision: 1.
Date: 2026-10-17.
Project: /home/brainiac/projects/breezeos-94.
Owner: OpenCode / DeepSeek.
Authority: BreezeOS-94-Master-Plan.md section 18 (S09), Contract-Specification.md sections 2, 3, 5, 6, 7, 8, 14.
Service facts: Service-Inventory.md (R01), record S09.

This document defines the S09 acceptance contract.
It does not authorize service requests, credential access, or application source changes.
This document records no live Multica data.

## 1. Terms

Define each term once. Use the same term everywhere in this document.

| Term | Meaning |
| --- | --- |
| Adapter | The OpenCode-owned connector that talks to Multica. |
| Capability | A verified read-only operation that an application may expose. |
| Credential | A username, password, token, or cookie. |
| Envelope | The normalized service response that wraps domain data. |
| Fixture | Labeled demo data for development or testing. |
| Gateway | The server-side component that holds secrets and restricts upstream targets. |
| Native URL | The Multica address that the browser opens directly. |
| Read-only | An operation that observes data and changes nothing. |
| Stale | Data older than its declared freshness limit. |
| Verified | Backed by a recorded read-only probe. |

The word "must" marks a binding rule.
The word "should" marks a strong recommendation.

## 2. Verified and unresolved facts

### 2.1 Verified by R01

- The HTTPS endpoint `https://multica.tenagarcia.es` is reachable.
- DNS resolves the hostname to `10.10.10.1`.
- The host returns HTTP 200 for the front page.
- Multica is an agent workspace and governance platform, not a music-stem service.
  This fact comes from Master-Plan section 3.
- The ordinary agents-hermes bridge cannot reach the host-routed services.
  The adapter must run under a host-network context.

### 2.2 Unresolved until adapter evidence

None of these have a verified check. Claim none of them as a capability.

- Product API capabilities.
- The entity schema for projects, tasks, runs, and review links.
- The authentication model.
- Per-account data visibility.
- The freshness envelope.
- Embedding restrictions.
- Whether the service API is usable from the browser or only server-side.

## 3. Classification

R02 section 14 sets these values. This document does not change them.

| Item | Value |
| --- | --- |
| Projected integration class | read-only-summary |
| IntegrationClass now | not assigned |
| IntegrationSource now | unresolved |
| Runtime registry entry | Excluded until S09 acceptance passes |

A projected class is a target, not a verified claim.
It grants no capability.

## 4. Capability matrix

| Capability | Verified now | Evidence required | Status |
| --- | --- | --- | --- |
| List projects | No | Recorded read-only listing probe | unresolved |
| List tasks | No | Recorded read-only listing probe | unresolved |
| Read a run | No | Recorded read-only run probe | unresolved |
| Read review links | No | Recorded read-only link probe | unresolved |

Rules:

1. A capability becomes verified only when its evidence row is accepted.
2. Until then the presentation uses the fixture label and the native fallback.
3. Music-stem metrics and token metrics are not capabilities.
   Multica is an agent workspace, not a music-stem service.
   R02 section 14 forbids invented music or token metrics for Multica.
4. No capability, agent identity, avatar, or status is invented.
   R02 section 14 forbids generated metrics and invented agent identities.

## 5. Auth and permission boundaries

### 5.1 Authentication

- The R01 200 OK proves only that the front page is reachable.
  It does not prove what a data request returns without a session.
- The S09 adapter records the real response for each capability.
  Then it maps the response to one status.
- If the integration needs a credential, the gateway holds it server-side.
  This matches R02 AuthRequirement kind 'gateway-credential'.
- BreezeOS stores no Multica credential in code, storage, or reports.
- Native login happens at the native URL in a new browser context.

### 5.2 Permission boundary

- Phase 2 covers read-only behavior only.
- Project creation, task assignment, run execution, and agent dispatch are out of scope.
  They require separate bounded action tickets per the Master Plan.
- Per-account visibility is unresolved until the S09 evidence records it.

Rule: no read-only probe may issue a mutation command.
The acceptance tests assert this.

## 6. Entity mapping

The S09 adapter maps Multica data to view-model entities.
Every entity below is projected. The S09 adapter verifies or corrects it.

| Entity | Proposed fields | Projected from | Status |
| --- | --- | --- | --- |
| Project | id, name | Master-Plan S09 row | projected |
| Task | id, project, title, state | Master-Plan S09 row | projected |
| Run | id, workflow, state | Master-Plan S09 row | projected |
| Review link | id, url, project | Master-Plan S09 row | projected |
| Agent | id, name, status | Not in Master-Plan S09 row | excluded |

Rules:

1. A projected entity grants no capability.
2. An agent identity, avatar, or status stays excluded until verified.
3. Metadata and history values match the selected service source (R02 section 8).
4. An entity id carries the `multica:` namespace prefix (R02 section 6).
   For example `multica:project/<id>`.

## 7. Freshness

1. The envelope carries `observedAt` and `staleAfter` per R02 section 5.
2. Initial policy: a listing is stale 60 seconds after observation.
3. The S09 ticket records measured change latency.
   It may tighten the limit to match the measured value.
4. The limit never loosens below a recorded measured value without evidence.
5. A stale marker is separate from the status value.
6. Offline with cached values still shows offline and stale.

## 8. Error and session states

Map upstream outcomes to R02 ServiceStatus.

| Upstream outcome | Status | Recovery |
| --- | --- | --- |
| Data returned within freshness | ready | none |
| Session required or denied | unauthorized | native login at the native URL |
| Host unreachable | offline | retry later |
| Operation not supported | unsupported | explanation |
| Sanitized failure | error | retry or native fallback |
| No observation yet | unknown | explicit checking state |

Rules:

1. An expired session transitions to `unauthorized`.
   It never shows cached data as current.
2. No automatic retry after an ambiguous network result.
   The user decides between re-check and retry.
3. An error message must not leak credentials, tokens, host paths, or personal data.
4. A stable machine-readable code identifies each failure.

## 9. Native-launch fallback

| Item | Value |
| --- | --- |
| nativeUrl | `https://multica.tenagarcia.es` |
| onFailure | native-fallback |

Rules:

1. The native URL is the supported path until a capability is verified.
2. A fallback control opens the native URL in a new browser context.
3. The browser handles its own login at the native URL.
4. The registry keeps the integration excluded until S09 acceptance passes.

## 10. Fixture treatment

- The current simulated Multica presentation is a fixture.
  It carries the permanent `[FIXTURE / DEMO]` label per V03.
- Music-stem and token metrics in that presentation are invented data.
  They never enter production claims. R02 section 14 forbids them.
- A fixture label is removed only for a verified capability.
- Any capability still unresolved keeps its label or stays hidden.
- Fixture data stays out of production claims.
- Acceptance evidence uses labeled fixture data only.
  It never copies live Multica data into the repository.

## 11. Adapter and view model contract

The presentation consumes only this view model interface.
The adapter embeds the R02 ServiceEnvelope in the view model.

```ts
type MulticaViewModel = {
  appId: 'multica';
  envelope: ServiceEnvelope<MulticaWorkspaceData>;
  data: MulticaWorkspaceData | null;
  transformation: 'derived-from-envelope';
};
```

The concrete field set of `MulticaWorkspaceData` is projected.
The S09 adapter records the actual field set from the verified source.

Rules:

1. The adapter derives view data from the envelope data only.
2. The presentation renders status honestly from the envelope.
3. No capability, agent identity, avatar, or metric is invented.

## 12. Acceptance tests

### 12.1 Evidence requirements

- The S09 ticket runs under a host-network context.
- The ticket records every probe command and its result.
- The evidence record lives in `proofs/s09/`.
- The record shows timestamps, status codes, and error bodies.
- The record contains no credential value.
- The record contains no personal data.

### 12.2 Unit checks

Planned file: `tests/multica-adapter.test.ts`.
The upstream is mocked. All data is labeled fixture data.

1. A read request returns data within freshness.
2. A mid-session HTTP 401 transitions the status to `unauthorized`.
3. An unreachable host transitions the status to `offline`.
4. A late response after a newer request is discarded.
5. No mutation command appears in any adapter call.
6. No error message contains a credential or a host path.
7. No music-stem or token metric appears in any adapter call.

### 12.3 Browser checks

Planned file: `tests/multica-browser.cjs`.
The upstream endpoints are mocked.

1. Projects, tasks, runs, and review links render with honest status.
2. An unauthorized state shows the native-login recovery action.
3. An offline state shows the offline marker and stale data if cache exists.
4. The native-fallback control opens the native URL.
5. Fixture entries keep the `[FIXTURE / DEMO]` label.
6. No agent identity or avatar renders without a verified entity.

### 12.4 Acceptance gates

| Gate | Pass condition |
| --- | --- |
| Unit checks | All planned checks pass |
| Browser checks | All planned checks pass |
| Build | `npm run build` passes |
| Evidence record | Probe transcript accepted in `proofs/s09/` |
| Registry | Entry added only with class read-only-summary, source verified |
| Fixture label | Removed only for verified capabilities |

## 13. Definition of done

S09 is done when every acceptance gate passes and the evidence record is accepted.
A gate that fails is a bug or a backlog item, not a partial pass.
Until done, Multica stays excluded from the runtime registry.