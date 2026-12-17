# S01 / S02 Lane Decisions

Date: 2026-10-17
Owner: OpenCode / DeepSeek

| ID | Decision | Alternative | Rationale |
| --- | --- | --- | --- |
| L1 | Treat Beszel as read-only-summary until a verified adapter exists. | Claim live telemetry from the 200 root response. | A 200 HTML shell is not telemetry data. R02 forbids unverified claims. |
| L2 | Mark the Beszel API BLOCKED. | Assume the token API works at this origin. | /api/v0/hosts returns the SPA shell, not an API response. No token is available to this lane. |
| L3 | Mark the Compass API BLOCKED. | Assume a registry API exists. | No public API route exists at common discovery paths. No authenticated session is available. |
| L4 | Keep both registry entries as fixtures with honest-state. | Remove the entries or mark them live. | R02 says an application with no verified capability must not claim readiness. A labeled fixture keeps the launch path honest. |
| L5 | Provide native-launch fallback for both services. | Offer no fallback. | The native URL is verified reachable and remains the reliable path. R02 rule 5 in section 2 requires it. |
| L6 | Store no credentials in this lane. | Read .env files or tokens. | The task forbids reading secrets. R02 rule 8 keeps credentials out of frontend code and planning records. |
| L7 | Write the lane as planning records only. | Modify application source. | The task restricts work to service-specs/s01-s02. Runtime code must not read planning records. |

## Open questions

1. Does the Beszel API listen on a separate port that the Caddy origin does not proxy? A controller probe of the server-local port list can answer this without credentials.
2. Does Compass expose an API behind its login? Only an authenticated, read-only session can answer this.
