# S01 / S02 Lane Progress

Date: 2026-10-17
Owner: OpenCode / DeepSeek

## Current status

Planned. Endpoint reachability verified. All API capabilities BLOCKED. Specifications written. No code implemented.

## Evidence log

Method: host-network shell. Status codes and headers only. No personal data read. No credentials available.

### Beszel

| Probe | Result |
| --- | --- |
| DNS | 10.10.10.1 |
| GET / | 200, text/html, via: 1.1 Caddy |
| GET /api/ | 200, text/html, SPA shell |
| GET /api/v0/hosts | 200, text/html, SPA shell, 1234 bytes |
| GET /healthz | 200, text/html, SPA shell |
| GET /robots.txt | 200, text/html, SPA shell |
| Shell identity | Title "Beszel", asset /assets/index-BsQi9iKY.js |

Finding: the public origin serves the Beszel web shell only. The token-authenticated API is not routed at this hostname.

### Compass

| Probe | Result |
| --- | --- |
| DNS | 10.10.10.1 (also 10.16.74.228, 192.168.1.63) |
| GET / | 200, text/html, cache-control private, max-age=30, via: 1.1 Caddy |
| GET /api/ | 404, text/plain |
| GET /healthz | 404, text/plain |
| GET /robots.txt | 404, text/plain |
| GET /openapi.json | 404, text/plain |
| GET /swagger.json | 404, text/plain |
| Shell identity | htmx + iconify + app.js from /static |

Finding: Compass serves a server-rendered htmx application. No public API route exists at common discovery paths.

## Verified versus blocked

| Item | Verdict |
| --- | --- |
| Beszel root reachability | Verified |
| Beszel telemetry API | Blocked |
| Compass root reachability | Verified |
| Compass registry API | Blocked |

## Lint

- STE structural lint passes with zero hard violations.
- Synonym rotation is disabled for domain terms and API identifiers.
  This matches the established project precedent.

## Next actions

1. Review R02. Do not code until it passes.
2. Run the S01 ticket when an authenticated read-only session exists.
3. Run the S02 ticket when an authenticated read-only session exists.
