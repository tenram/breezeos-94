# Spotify companion progress

## Current phase

Implementation and automated validation. Real-account validation remains pending.

## Completed

- The user approved the Spotify-first milestone.
- Source inspection confirmed that room navigation unmounts the desktop player.
- Source inspection confirmed that current controls do not operate Spotify playback.
- The existing HTTPS BreezeOS origin responded successfully with valid TLS.
- The external Spotify section contains Client ID and Client Secret fields.
- Credential values remain excluded from these documents.
- The design and implementation plan are written.
- Independent planning review returned GREEN after one revision.
- Document lint found zero hard violations with synonym rotation disabled for domain terms and API identifiers.
- The user approved the written plan with “go”.
- PKCE login, refresh handling, callback cleanup, and authenticated API requests are implemented.
- The persistent SDK session and classic player interface are implemented.
- Browser checks cover transport, playlist pagination, restrictions, disconnect races, and navigation persistence.
- Callback browser checks cover success, denial, missing state, and token-exchange failure.
- Ten authentication and API unit checks pass.
- Builds pass with an empty Client ID and with the configured public Client ID.
- The parent repository's make check passed, but its stack detection does not cover this untracked project.
- Final npm run check and both browser-check scripts passed.
- Independent implementation re-review returned GREEN.
- A clean browser verified the configured player at https://breezy.tenagarcia.es.
- The Client Secret exclusion check passed for source, tests, and build artifacts.

## Validation baseline

The existing npm run build passed during assessment.
Vite reported an oversized JavaScript chunk.
The implementation retains this pre-existing warning.

## Pending

- Real Spotify Premium account validation.

## Review and rework

Initial implementation review found callback focus, activation invalidation, restriction handling, and regression-check gaps.
The implementation now guards activation and pending state operations after disconnect.
Only successful authorization selects the player as the initial application.
Playlist controls honor Spotify's interruption restriction.
Additional browser checks cover the reported lifecycle and accessibility cases.
Independent re-review returned GREEN.
Implementation remains in the existing project directory without commits or infrastructure changes.

## Service backlog

| Service | Recorded address or status |
| --- | --- |
| Immich | https://immich.tenagarcia.es |
| Copyparty | https://maletin.tenagarcia.es. Authentication required. |
| Beszel | https://beszel.tenagarcia.es |
| Vaultwarden | https://fyeo.tenagarcia.es |
| Compass | https://compass.tenagarcia.es/. User reports availability. This host's DNS check failed. |
| n8n | Server-local port 5678. Health check passed. |
| agy | CLI running. Configured HTTPS proxy returned 502. |
| OpenCode | Terminal running per user. Browser endpoint unverified. |
| Multica | Installation in progress per user |
| Munder-Difflin | Installation in progress per user |

Service integration follows the Spotify milestone.


## Prototype phase authorized

- The user approved deferring R03 performance acceptance and protected-review isolation until production integration.
- The immediate objective is a working simulated Caribbean home-office prototype.
- V01 room composition, V03 desktop visual language, and runtime materialization are authorized.
- Service panels remain labeled fixtures unless separately verified; Spotify remains the real integration.
- Enterprise-grade release gates are deferred, not deleted.

## CRT focus surface revised to an authentic boot handoff

Product feedback rejected the focused CRT surface as a launcher (five-button app picker + type-to-boot prompt over the boot message). Revised under strict RED-GREEN-REFACTOR:

- The focused CRT preserves the boot message for the already-selected hotspot app (the pending commit target) or the plain desktop entry (`crtBootMessage` in `src/runtime/crtFocus.ts`).
- No five-button app picker, no type-to-boot prompt: exactly one ENTER DESKTOP action plus RETURN TO ROOM.
- Enter commits the pending hotspot app; Escape returns to the room. The camera-registered plane, F02O responsive/fallback behavior, and no-warp rendering rule are unchanged.
- Verified: 153 unit checks + build, `tests/camera-browser.cjs`, F02O planar-proof GREEN (C1–C10), F02O harness all viewports/categories PASS.
