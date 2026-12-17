# S06/S07 Terminal Connection Spec (Phase 2, evidence-first)

Status: DRAFT. No verified terminal integration exists at this revision.
Date: 2026-10-17.
Project: /home/brainiac/projects/breezeos-94.
Scope: S06 OpenCode terminal, S07 AGY terminal.
Owner: OpenCode.
Authority: BreezeOS-94-Master-Plan.md section 18, Contract-Specification.md R02 section 14.

This document does not authorize application development or infrastructure changes.
Production components must not run until the tickets that define them pass their own gates.

## 0. Terms

| Term | Meaning |
| --- | --- |
| Secure attach | An authenticated session channel to a terminal CLI that the user requests. |
| Native launch | Open the CLI native URL in a new browser context. |
| Session | A running terminal process that a view can attach to and detach from. |
| Attach | Establish a view on an existing session. |
| Disconnect | Detach the view. The session keeps running. |
| Interrupt | Send an interrupt signal to the running job. The session stays alive. |
| Terminate | End the session explicitly. |
| Reconnect | Attach a view to a session after a disconnect or a reload. |
| Unauthenticated shell | A shell that accepts commands without authentication or authorization. |

## 1. Verified evidence (R01)

No new probe ran for this document. All facts below come from Service-Inventory.md.
Progress.md records the OpenCode browser endpoint as unverified.

| Fact | Source | Status |
| --- | --- | --- |
| OpenCode binary 1.18.35 at /opt/data/bin/opencode | Service-Inventory.md S06 | VERIFIED |
| OpenCode runtime: breezeos/dev-cli:latest with --net host | Service-Inventory.md S06 | VERIFIED |
| OpenCode tools: Git, Curl, Node, NPM, Python3, full build access | Service-Inventory.md S06 | VERIFIED |
| AGY binary 1.4.0 at /opt/data/bin/agy | Service-Inventory.md S07 | VERIFIED |
| AGY tools: Blender 4.5.9 LTS, Gemini models, 3D asset pipeline | Service-Inventory.md S07 | VERIFIED |
| OpenCode browser endpoint | Progress.md | UNVERIFIED |
| AGY browser endpoint | none recorded | UNRESOLVED |
| Maintained authenticated terminal bridge | none verified | UNRESOLVED |
| Session semantics (attach, interrupt, terminate) | none verified | UNRESOLVED |

## 2. Integration boundary

1. Native launch applies only when a verified browser-facing URL exists for the CLI.
2. No browser-facing URL is verified for S06 or S07. Native launch is not available.
3. Secure attach is the target integration for both terminals.
4. Secure attach requires a maintained authenticated terminal bridge. No such bridge is verified.
5. Neither integration class is assigned. R02 section 14 keeps S06 and S07 Excluded until their tickets pass.
6. A projected class grants no capability. R02 section 14 rule 12.
7. Keep the fixture terminal visible and labeled until a verified secure attach exists.

## 3. No unauthenticated shell rule

1. A real shell must never replace fake terminal responses. Master plan section 18.
2. A real shell requires authentication and authorization.
3. A shell must run with intended user permissions, not elevated gateway permissions. Master plan section 18.
4. An explicit user action must launch a shell or an agent. Master plan section 18.
5. No unauthenticated LAN shell may exist in BreezeOS.
6. Unknown must never render as healthy. R02 section 1 rule 6.

## 4. Session semantics

Master plan section 18 requires defining attach, disconnect, interrupt, and terminate separately.

| Action | Effect on session | Effect on view | Required permission |
| --- | --- | --- | --- |
| Attach | none, the session already exists | view becomes live | authenticated user |
| Disconnect | none | view closes, the session keeps running | none, it is a view action |
| Reconnect | none | view re-attaches to the running session | authenticated user |
| Interrupt | the running job receives an interrupt, the session stays alive | view shows the result | authenticated user |
| Terminate | the session ends | view closes | authenticated user, explicit action |

Rules:

1. A window never owns a session. R02 section 4 rule 1.
2. Closing a terminal disconnects the view. It must not terminate an active job. R02 section 4 rule 3.
3. Reopening the terminal reconnects to the full session state. R02 section 4 rule 4.
4. Navigation between room and desktop never resets a session. R02 section 4 rule 9.
5. Interrupt must not terminate the session by default.
6. Terminate requires an explicit user action.
7. S06 acceptance requires real interaction, resize, reconnect, and interrupt. Master plan S06 row.
8. S07 acceptance requires correct agent and session attachment. Master plan S07 row.

## 5. Resize

1. S06 acceptance includes resize. The view must report terminal size changes.
2. The bridge must apply the reported size to the session.
3. No resize behavior is verified yet.

## 6. Reconnect and reload

1. A reload must reconnect the view to the running session.
2. Session state lives above the room and desktop views. R02 section 4.
3. Reconnect must not restart the job.
4. No reconnect behavior is verified yet.

## 7. Exact blockers for verification

A blocker clears only when the listed evidence exists and is recorded.

| ID | Blocker | Evidence required to clear |
| --- | --- | --- |
| B06-1 | No verified browser-facing URL for OpenCode | A verified HTTP result for a recorded OpenCode browser endpoint |
| B07-1 | No verified browser-facing URL for AGY | A verified HTTP result for a recorded AGY browser endpoint |
| B06-2 | No maintained authenticated terminal bridge for OpenCode | A bridge with verified authentication and session attach |
| B07-2 | No maintained authenticated terminal bridge for AGY | A bridge with verified authentication and session attach |
| B06-3 | No verified session semantics | Verified attach, disconnect, interrupt, terminate, and reconnect against a real session |
| B06-4 | No verified resize behavior | A verified size change applied to a real session |
| B07-3 | No verified agent and session attachment | A verified correct agent identity for each session |
| B06-5 | No verified user-permission session | Evidence the session runs as the intended user, not elevated |
| B06-6 | Network context unverified for the bridge | The bridge runs under a network context that reaches the host-routed services |