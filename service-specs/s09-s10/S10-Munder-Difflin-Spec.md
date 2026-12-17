# S10 Munder-Difflin Phase 2 Service Specification

Status: UNRESOLVED, deferred. No runtime registry entry is authorized.
Revision: 1.
Date: 2026-10-17.
Project: /home/brainiac/projects/breezeos-94.
Owner: OpenCode / DeepSeek.
Authority: BreezeOS-94-Master-Plan.md section 18 (S10), Contract-Specification.md sections 2, 3, 5, 6, 7, 8, 14.
Service facts: Service-Inventory.md (R01), record S10.

This document keeps Munder-Difflin unresolved.
It records what the future S10 ticket must discover.
It does not authorize service requests, credential access, or application source changes.
This document records no live Munder-Difflin data.

## 1. Status

Munder-Difflin is UNRESOLVED. No address is recorded (Service-Inventory S10).
The Master Plan records that its integration interfaces remain unverified.
R02 section 14 lists Munder-Difflin as Excluded with no projected class.

Unknown is not zero (R02 section 1).
Do not advance the S10 ticket until an address and interface evidence exist.

## 2. Discovery requirements

The future S10 ticket starts only when these items exist:

1. A verified address for the service.
2. A verified HTTP or API interface.
3. Product API capabilities.
4. An authentication model.
5. A freshness envelope.
6. Embedding restrictions.

The ticket records evidence for each item.
No item may be invented.

## 3. Entity mapping requirements

The office-floor presentation maps agents and work to verified entities.
Master-Plan S10 acceptance: every avatar and status maps to a verified entity.

| Entity | Requirement | Status |
| --- | --- | --- |
| Agent | Maps to a verified entity | no evidence |
| Station or desk | Maps to a verified entity | no evidence |
| Status | Maps to a verified entity | no evidence |
| Task or run | Maps to a verified entity | no evidence |

Rules:

1. Every avatar or status maps to a verified entity (R02 section 14).
2. Generated metrics and invented agent identities never enter production.
3. No entity appears in the registry until its S-ticket verifies it.

## 4. Read-only boundary

The office-floor presentation is read-only.
It shows verified agents, statuses, and work.
It does not dispatch agents, run tasks, or mutate service data.

Mutations require a separate bounded action ticket.

## 5. Auth, freshness, and error states

The future S10 ticket applies R02 sections 5, 6, and 7 without modification.
The adapter records the real response and maps it to one status.
Credentials stay server-side. Error messages stay sanitized.
The UI marks data stale at staleAfter. Unknown is not zero.

## 6. Native fallback

Once an address resolves, the native URL becomes the fallback.
Until then, no fallback URL exists. Do not invent one.

## 7. Fixture treatment

- The current Munder-Difflin window in the prototype is presentation only.
  It is a fixture. It does not constitute service verification.
- A fixture label is removed only for a verified capability.
- No live Munder-Difflin data enters the repository.

## 8. Acceptance tests (future)

The future S10 ticket defines its acceptance tests after discovery.
The tests use the same structure as the S09 specification section 12.
The structure covers probe evidence, unit checks, browser checks, and gates.
A test passes only with verified evidence.

## 9. Definition of done

S10 is done when discovery evidence is accepted and every acceptance gate passes.
Until done, Munder-Difflin stays excluded from the runtime registry.