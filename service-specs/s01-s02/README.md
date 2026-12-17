# S01 and S02 Phase 2 Service Specifications

Status: DRAFT, evidence-first.
Date: 2026-10-17.
Project: /home/brainiac/projects/breezeos-94.

These documents define the acceptance contracts for the next two service tickets.

| Document | Service | Native URL | Capability status |
| --- | --- | --- | --- |
| [S01-Beszel.md](S01-Beszel.md) | Beszel | https://beszel.tenagarcia.es | Adapter implemented; authorization and non-empty telemetry remain unverified |
| [S02-Compass.md](S02-Compass.md) | Compass | https://compass.tenagarcia.es/ | Read-only catalog adapter implemented; live browser access remains subject to auth/CORS |

Both documents follow the same evidence-first structure.
Neither document authorizes service requests, credential access, or application source changes.
Both keep Beszel and Compass excluded from the runtime registry until their own acceptance gates pass.

## Lane planning records

| File | Purpose |
| --- | --- |
| Plan.md | Execution plan for the lane. |
| Progress.md | Evidence log and current status. |
| Decisions.md | Decision log for the lane. |

These records are planning documents. Runtime code must not read planning records.

## Evidence method

The lane used the host-network shell context. It read status codes and response headers only. It read no page body except the public application shell, which contains no personal data. It read no credentials, tokens, cookies, or environment files. Both services run behind Caddy.

## Cross-cutting verdicts

| Item | Result |
| --- | --- |
| Beszel root | Verified. 200. |
| Beszel health | Verified. 200 application/json `{message,code,data}`. |
| Beszel PocketBase collections | Verified route/envelope. 200 application/json; current `items` arrays are empty and do not establish absent telemetry. |
| Beszel authorization | Unverified by default; a 200 response alone is not authorization. |
| Compass root | Verified. 200. |
| Compass catalog | Verified. 200 application/json; `services` array contains 20 entries. |
| Compass authorization | Unverified by default; browser access remains subject to auth/CORS. |

## Security note

No credentials are available to this lane. A capability stays BLOCKED until an authenticated, read-only ticket verifies it. Never put a service token in frontend code or in this directory.
