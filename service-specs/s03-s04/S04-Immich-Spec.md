# S04 Immich Phase 2 Service Specification

Status: DRAFT, evidence-first. This document authorizes no runtime registry entry.
Revision: 1.
Date: 2026-10-17.
Project: /home/brainiac/projects/breezeos-94.
Owner: OpenCode / DeepSeek.
Authority: BreezeOS-94-Master-Plan.md section 18 (S04). Contract-Specification.md sections 2, 3, 5, 7, 8, 14.
Service facts: Service-Inventory.md (R01), record S04.

This document defines the S04 acceptance contract.
It does not authorize service requests, credential access, or application source changes.
This document records no live Immich data.

## 1. Terms

Define each term once. Use the same term everywhere in this document.

| Term | Meaning |
| --- | --- |
| Adapter | The OpenCode-owned connector that talks to Immich. |
| Capability | A verified read-only operation that an application may expose. |
| Credential | A username, password, token, or cookie. |
| Envelope | The normalized service response that wraps domain data. |
| Fixture | Labeled demo data for development or testing. |
| Gateway | The server-side component that holds secrets and restricts upstream targets. |
| Native URL | The Immich address that the browser opens directly. |
| Read-only | An operation that observes data and changes nothing. |
| Stale | Data older than its declared freshness limit. |
| Verified | Backed by a recorded read-only probe. |

The word "must" marks a binding rule.
The word "should" marks a strong recommendation.

## 2. Verified and unresolved facts

### 2.1 Verified by R01

- The HTTPS endpoint `https://immich.tenagarcia.es` returns HTTP 200.
- DNS resolves the hostname to `10.10.10.1`.
- The ordinary agents-hermes bridge cannot reach the host-routed services.
  The adapter must run under a host-network context.

### 2.2 Unresolved until adapter evidence

None of these have a verified check. Claim none of them as a capability.

- Whether the 200 response is a public view or a login page.
- The authentication requirement and its login flow.
- Album listing behavior.
- Thumbnail generation and serving.
- Pagination behavior.
- Permissions and per-account media visibility.
- The freshness envelope of albums and thumbnails.
- Embedding restrictions.
- Whether the service API is usable from the browser or only server-side.

## 3. Classification

R02 section 14 sets these values. This document does not change them.

| Item | Value |
| --- | --- |
| Projected integration class | read-only-summary |
| IntegrationClass now | not assigned |
| IntegrationSource now | unresolved |
| Runtime registry entry | Excluded until S04 acceptance passes |

A projected class is a target, not a verified claim.
It grants no capability.

## 4. Capability matrix

| Capability | Verified now | Evidence required | Status |
| --- | --- | --- | --- |
| List albums | No | Recorded read-only listing probe | unresolved |
| Show thumbnails | No | Recorded thumbnail-fetch probe | unresolved |
| Paginate albums and media | No | Recorded multi-page probe | unresolved |
| Report per-account visibility | No | Recorded probe of two accounts or documented proof | unresolved |
| Handle unavailable media | No | Recorded probe of missing or failed media | unresolved |
| Freshness envelope | No | Recorded change-latency observation | unresolved |

Rule: a capability becomes verified only after its evidence row passes acceptance.
Until then the presentation uses the fixture label and the native fallback.

## 5. Auth and permission boundaries

### 5.1 Authentication

- R01 does not prove whether Immich requires a login.
  The 200 response may be a public view or a login page.
- The S04 ticket records the true state with a read-only probe.
- If login is required, the browser performs it at the native URL.
  This matches R02 AuthRequirement kind 'browser-login' or 'native-login'.
- BreezeOS stores no Immich credential.
- No token, cookie, or session enters code, storage, or reports.

### 5.2 Permission boundary

- Phase 2 covers read-only behavior only.
- Upload, move, delete, and edit are out of scope.
  They require separate bounded action tickets per the Master Plan.
- Per-account media visibility remains unresolved until evidence records it.
- Media that the account cannot see must never appear in a view model.

Rule: no read-only probe may issue a mutation command.
The acceptance tests assert this.

## 6. Pagination

Projected contract for albums and media:

```ts
type ImmichAlbumPage = {
  albums: ImmichAlbum[];
  next: string | null;   // opaque cursor; null means the last page
};

type ImmichAlbum = {
  id: string;
  name: string;
  photoCount: number;    // server-reported count; never estimated
  coverThumbnailUrl: string | null;  // verified when loaded
};

type ImmichPhotoPage = {
  photos: ImmichPhoto[];
  next: string | null;
};

type ImmichPhoto = {
  id: string;
  thumbnailUrl: string | null;
  originalUrl: string | null;
  capturedAt: string | null;   // ISO 8601 UTC when reported
};
```

Rules:

1. The adapter returns one page per request.
2. `next` is null on the last page. Pagination ends.
3. The adapter discards a page response that arrives after a newer request.
4. A thumbnail URL is verified when a fetch succeeds. Until then it is null.
5. The exact upstream request mapping is evidence-required.
   It is not a verified capability until the probe records it.

## 7. Freshness

1. The envelope carries `observedAt` and `staleAfter` per R02 section 5.
2. Initial policy: album and thumbnail data is stale 60 seconds after observation.
3. The S04 ticket records measured change latency.
   It may tighten the limit to match the measured value.
4. The limit never loosens below a recorded measured value without evidence.
5. A stale marker is separate from the status value.
6. Offline with cached values still shows offline and stale.

## 8. Error and unavailable-media states

Map upstream outcomes to R02 ServiceStatus.

| Upstream outcome | Status | Recovery |
| --- | --- | --- |
| Album listing returned within freshness | ready | none |
| Authentication or permission denied | unauthorized | native login at the native URL |
| Host unreachable | offline | retry later |
| Operation not supported | unsupported | explanation |
| Sanitized failure | error | retry or native fallback |
| No observation yet | unknown | explicit checking state |

Rules:

1. A failed or missing thumbnail renders an honest unavailable state.
   It never renders a broken image or an invented placeholder caption.
2. No automatic retry after an ambiguous network result.
   The user decides between re-check and retry.
3. An error message must not leak credentials, tokens, host paths, or personal data.
4. A stable machine-readable code identifies each failure.

## 9. Native-launch fallback

| Item | Value |
| --- | --- |
| nativeUrl | `https://immich.tenagarcia.es` |
| onFailure | native-fallback |

Rules:

1. The native URL stays the supported path until a capability becomes verified.
2. A fallback control opens the native URL in a new browser context.
3. The browser handles its own login at the native URL when required.
4. The registry keeps the integration excluded until S04 acceptance passes.

## 10. Fixture treatment

- The current simulated Immich view is a fixture.
  It carries the permanent `[FIXTURE / DEMO]` label per V03.
- A fixture label stays until the matching capability becomes verified.
- Any capability still unresolved keeps its label or stays hidden.
- Fixture data stays out of production claims.
- Acceptance evidence uses labeled fixture data only.
  It never copies live Immich data or media into the repository.

## 11. Adapter and view model contract

The presentation consumes only this view model interface.
The adapter embeds the R02 ServiceEnvelope in the view model.

```ts
type ImmichViewModel = {
  appId: 'immich';
  envelope: ServiceEnvelope<ImmichAlbumPage>;
  data: ImmichAlbumPage | null;
  transformation: 'derived-from-envelope';
};
```

Rules:

1. The adapter derives view data from the envelope data only.
2. The presentation renders status honestly from the envelope.
3. A null thumbnail URL renders as an unavailable state, never a broken image.
4. The adapter invents no album name, photo, count, or metric.

## 12. Acceptance tests

### 12.1 Evidence requirements

- The S04 ticket runs under a host-network context.
- The ticket records every probe command and its result.
- The evidence record lives in `proofs/s04/`.
- The record shows timestamps, status codes, and error bodies.
- The record contains no credential value.
- The record contains no personal data.
- The record states whether the 200 response was public or a login page.

### 12.2 Unit checks

Planned file: `tests/immich-adapter.test.ts`.
The tests mock the upstream. All data carries a fixture label.

1. An album listing returns within freshness.
2. Pagination terminates: the last page has `next` null.
3. The adapter discards a late page response after a newer request.
4. A failed thumbnail fetch produces a null URL and an unavailable state.
5. A mid-session HTTP 401 transitions the status to `unauthorized`.
6. An unreachable host transitions the status to `offline`.
7. No mutation command appears in any adapter call.
8. No error message contains a credential or a host path.

### 12.3 Browser checks

Planned file: `tests/immich-browser.cjs`.
The tests mock the upstream endpoints.

1. An album list renders with honest status.
2. Thumbnails load and unavailable media shows an honest state.
3. Pagination controls load the next page and end at the last page.
4. An unauthorized state shows the native-login recovery action.
5. An offline state shows the offline marker and stale data if cache exists.
6. The native-fallback control opens the native URL.
7. Fixture entries keep the `[FIXTURE / DEMO]` label.

### 12.4 Acceptance gates

| Gate | Pass condition |
| --- | --- |
| Unit checks | All planned checks pass |
| Browser checks | All planned checks pass |
| Build | `npm run build` passes |
| Evidence record | Probe transcript accepted in `proofs/s04/` |
| Registry | Entry added only with class read-only-summary, source verified |
| Fixture label | Cleared only for verified capabilities |

## 13. Definition of done

S04 completes when every acceptance gate passes and reviewers accept the evidence record.
A gate that fails is a bug or a backlog item, not a partial pass.
Until done, Immich stays excluded from the runtime registry.