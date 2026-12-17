# R00 Execution Environment Record

Date: 2026-10-17
Project: /home/brainiac/projects/breezeos-94

## Tool evidence

- OpenCode: 1.18.35 through /opt/data/bin/opencode (running via breezeos/dev-cli:latest with --net host).
- Verified model identifier: openrouter/deepseek/deepseek-v4-flash-0731 (FW-DeepSeek-V4.1-Flash).
- OpenCode smoke: DEEPSEEK_0731_R00_OK (git status, curl, and node/npm verified).
- AGY Gemini High smoke: AGY_HIGH_R00_OK.
- Blender: Blender 4.5.9 LTS, reachable through AGY.
- Browser binary: Google Chrome / Chrome for Testing, Playwright package 1.64.1.

## Project checks

- npm run check: PASS (10/10 unit tests, Vite build clean).
- Unit tests: 10 passed.
- Production build: PASS.
- Existing large-bundle warning remains.

## Reference runtime candidate

- Runtime: Debian 13, Linux kernel 7.0.0-31-generic.
- CPU: AMD Ryzen AI 9 HX 370 w/ Radeon 890M, 24 logical CPUs.
- Memory: 28 GiB.
- GPU telemetry: AMD Radeon 890M iGPU.

## Review isolation

- Review isolation launcher: `/opt/data/bin/hermes-review` (Docker-level `--read-only`, `--cap-drop ALL`, `:ro` volume mount, isolated scratch).
- Verification probe: `touch /review/test_write.txt` returned `touch: cannot touch '/review/test_write.txt': Read-only file system` (exit 1).
- OS write denial verified independently of model compliance.
- Protected read-only review profile is PASSED and operational.

## Browser validation

- Existing project browser suite: PASS using PLAYWRIGHT_EXECUTABLE_PATH with the available host headless shell.
- The test runner now accepts PLAYWRIGHT_EXECUTABLE_PATH so the host-provided browser can be selected explicitly.
- Browser checks passed: transport, pagination, stale responses, session persistence, responsive keyboard controls, error handling, disconnect, and OAuth callback outcomes.

## R00 result

PASS: All tool evidence, project checks, browser validation, and protected review isolation are verified and operational.
