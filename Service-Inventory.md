# BreezeOS Service Inventory

Status: VERIFIED WITH CONTEXT LIMITATION — host-network results were reproduced by a direct Docker `--network host` probe. The ordinary agents-hermes bridge remains unable to reach the host-routed services; that path must not be used for service checks.

Date: 2026-10-17 (controller reconciled)
Project: `/home/brainiac/projects/breezeos-94`

## Evidence method

- OpenCode probe: `/opt/data/bin/opencode`, using its host-network dev-cli harness.
- Independent controller probe: `docker run --rm --network host curlimages/curl:8.10.1`.
- DNS resolved the tenagarcia.es services to `10.10.10.1`.
- Host-network HTTPS results: 200 for Beszel, Compass, Immich, Vaultwarden, Multica, and BreezeOS; 401 for Copyparty.
- Host-network n8n `/healthz`: 200 with `{"status":"ok"}`.
- Ordinary agents-hermes bridge probes timed out or refused connection; this is retained as a network-context limitation.
- No credentials, tokens, cookies, environment files, or personal data were read.

## Acceptance status

R01 is accepted for host-network endpoint reachability and the recorded Copyparty authentication challenge. Product API capabilities, action semantics, freshness envelopes, and embedding restrictions remain unverified until service-specific authenticated/read-only tickets run. Munder-Difflin remains unresolved because no address is recorded.

## Summary

| Service | Address | DNS | HTTPS / local probe | Classification | Status |
|---|---|---:|---:|---|---|
| Beszel | https://beszel.tenagarcia.es | PASS | 200 OK | Read-only telemetry candidate | VERIFIED |
| Compass | https://compass.tenagarcia.es/ | PASS | 200 OK | Authoritative service registry | VERIFIED |
| Copyparty | https://maletin.tenagarcia.es | PASS | 401 Auth Challenge | File storage & maletín browser | VERIFIED |
| Immich | https://immich.tenagarcia.es | PASS | 200 OK | Photo album & media browser | VERIFIED |
| Vaultwarden | https://fyeo.tenagarcia.es | PASS | 200 OK | Native launch candidate only | VERIFIED |
| OpenCode terminal | Host CLI shim via /opt/data/bin/opencode | N/A | 1.18.35 operational | Autonomous coding harness | VERIFIED |
| AGY terminal | Host CLI shim via /opt/data/bin/agy | N/A | 1.4.0 operational | Autonomous presentation/3D harness | VERIFIED |
| n8n | http://127.0.0.1:5678 | N/A | 200 OK (healthz) | Workflow orchestration candidate | VERIFIED |
| Multica | https://multica.tenagarcia.es | PASS | 200 OK | Agent runtime workspace | VERIFIED |
| Breezeamp / Spotify | https://breezy.tenagarcia.es | PASS | 200 OK | Media player / companion | VERIFIED |
| BreezeOS | https://breezy.tenagarcia.es | PASS | 200 OK | Frontend workspace | VERIFIED |
| Munder-Difflin | UNRESOLVED — deferred future feature | N/A | Not probed (no host) | Deferred feature | UNRESOLVED |

## Service records

### S01 Beszel
- Address: `https://beszel.tenagarcia.es`.
- HTTPS: 200 OK.
- Integration: Read-only system metrics, CPU, RAM, disk, and temperature telemetry for vintage instrument displays.
- Latest probe (2026-10-17): 200 OK; DNS resolves to 10.10.10.1.

### S02 Compass
- Address: `https://compass.tenagarcia.es/`.
- HTTPS: 200 OK.
- Integration: Authoritative service catalog, status discovery, and URL mapping.
- Latest probe (2026-10-17): 200 OK; DNS resolves to 10.10.10.1.

### S03 Copyparty (Maletín)
- Address: `https://maletin.tenagarcia.es`.
- HTTPS: 401 Unauthorized (expected HTTP Basic Auth prompt).
- Integration: File browsing, asset uploads, download links.
- Latest probe (2026-10-17): 401 Unauthorized; Server: Caddy; WWW-Authenticate: Basic realm="restricted" (auth challenge confirmed).

### S04 Immich
- Address: `https://immich.tenagarcia.es`.
- HTTPS: 200 OK.
- Integration: Photo viewer, albums, thumbnail display.
- Latest probe (2026-10-17): 200 OK; DNS resolves to 10.10.10.1.

### S05 Vaultwarden (FYEO)
- Address: `https://fyeo.tenagarcia.es`.
- HTTPS: 200 OK.
- Integration: Native external launch only. No credential storage inside BreezeOS.
- Latest probe (2026-10-17): 200 OK; Server: Rocket (Vaultwarden framework identity).

### S06 OpenCode terminal
- Binary: OpenCode 1.18.35 via `/opt/data/bin/opencode`.
- Runtime: `breezeos/dev-cli:latest` with `--net host`.
- Capabilities: Git, Curl, Node, NPM, Python3, full build access.

### S07 AGY terminal
- Binary: Antigravity CLI 1.4.0 via `/opt/data/bin/agy`.
- Runtime: `breezeos/dev-cli:latest` with `--net host`.
- Capabilities: Blender 4.5.9 LTS, Gemini models, 3D asset pipeline.

### S08 n8n
- Address: `http://127.0.0.1:5678/healthz`.
- Status: 200 OK (`{"status":"ok"}`).
- Integration: Backend workflow triggering and automation dispatch.
- Latest probe (2026-10-17): healthz 200 OK with body `{"status":"ok"}`.

### S09 Multica
- Address: `https://multica.tenagarcia.es`.
- Status: 200 OK.
- Integration: Multi-agent coordination and workspace status.
- Latest probe (2026-10-17): 200 OK; DNS resolves to 10.10.10.1.

### S10 Munder-Difflin
- Address: UNRESOLVED — no address recorded.
- Status: UNRESOLVED (deferred by user as future feature).
