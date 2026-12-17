# S01 / S02 Lane Plan

Date: 2026-10-17
Owner: OpenCode / DeepSeek
Contract: Contract-Specification.md (R02), section 17 and section 18 of BreezeOS-94-Master-Plan.md.

## Objective

Give Beszel and Compass an evidence-first adapter path. The lane resolves only what the public endpoint observations support. It leaves every unverified capability BLOCKED.

## Prerequisites

- R02 contract accepted. It is a draft and is pending the AGY read-only review. Do not start adapter code until R02 passes its review.
- Service-Inventory.md (R01) accepted for host-network reachability. It is accepted.

## Steps

1. Record endpoint evidence. This lane recorded it. See Progress.md.
2. Define target capabilities and the verification procedure. This lane defines them. See S01-Beszel.md and S02-Compass.md.
3. Block every capability that lacks verified evidence. This lane blocked them.
4. Specify the honest fixture fallback and the native-launch fallback. This lane specified them.
5. Execute each S-ticket in order. Each ticket runs the section 17 sequence.

## S01 sequence

1. OpenCode: resolve the Beszel API route. The route must return real data before any capability is claimed.
2. OpenCode: build the read-only adapter with the envelope contract.
3. AGY: build the instruments and charts from the adapter view model.
4. OpenCode: connect the adapter to the registry.
5. AGY: run read-only acceptance with a fresh session.
6. OpenCode: move the Beszel registry entry from fixture to verified.

Gate: the adapter returns verified data within freshness. Values and timestamps match Beszel. Stale and offline states work.

## S02 sequence

1. OpenCode: discover the Compass API through an authenticated session.
2. OpenCode: build the read-only adapter with the envelope contract.
3. AGY: build the rolodex and service directory from the adapter view model.
4. OpenCode: connect the adapter to the registry.
5. AGY: run read-only acceptance with a fresh session.
6. OpenCode: move the Compass registry entry from fixture to verified.

Gate: discovery preserves curated entries. Mappings and deduplication behave.

## Definition of done for the lane

- The two specifications are written and linted.
- Every unsupported claim is marked BLOCKED.
- No application source changed.
- No credentials or personal data entered the lane.
