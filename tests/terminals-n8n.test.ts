// S06/S07 (terminals) and S08 (n8n) honest-state checks.
//
// Verified evidence (R01, Service-Inventory.md):
//   - OpenCode CLI shim 1.18.35 and AGY CLI shim 1.4.0 exist.
//   - No browser-facing URL is verified for either terminal.
//   - No maintained authenticated terminal bridge is verified.
//   - n8n /healthz returns 200 with {"status":"ok"}.
//   - n8n workflow list/execution APIs, authentication, and state
//     transitions are unresolved.
//
// Contracts guarded here: no unauthenticated shell may exist, no workflow
// mutation API may issue a run without a verified authenticated interface,
// and unknown must never render as healthy. Nothing below issues a mutation.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TERMINAL_RECORD,
  reduceTerminalSession,
  terminalCommandReport,
  terminalSummary,
  type SessionContext,
  type SessionState,
} from '../src/services/terminals.ts';
import {
  initialWorkflowRun,
  n8nSummary,
  probeN8nHealth,
  reduceWorkflowRun,
  workflowActionAvailable,
  type WorkflowRunState,
} from '../src/services/n8n.ts';
import { isoFromMs } from '../src/services/types.ts';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}
function html(body = '<!doctype html><title>shell</title>', status = 200): Response {
  return new Response(body, { status, headers: { 'content-type': 'text/html' } });
}
function route(fetchImpl: (u: URL) => Response | Promise<Response>) {
  return async (_url: string | URL | Request) => fetchImpl(new URL(String(_url)));
}

function getCalls(impl: (u: URL) => Response | Promise<Response>) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const wrapped = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return impl(new URL(String(url)));
  };
  return { calls, wrapped };
}

// --- S06/S07 terminals ------------------------------------------------------

test('terminals: no verified record claims a URL or a bridge', () => {
  for (const agent of ['opencode', 'agy'] as const) {
    const evidence = TERMINAL_RECORD[agent];
    assert.equal(evidence.nativeUrl, null);
    assert.equal(evidence.bridgeVerified, false);
  }
});

test('terminals: the summary is unknown with no capabilities, never healthy', () => {
  const summary = terminalSummary();
  assert.equal(summary.appId, 'terminal');
  assert.equal(summary.envelope.serviceId, 'terminal');
  assert.equal(summary.envelope.status, 'unknown');
  assert.deepEqual(summary.envelope.capabilities, []);
  assert.equal(summary.envelope.data, null);
  assert.equal(summary.data.agents.opencode.nativeUrl, null);
  assert.equal(summary.data.agents.opencode.attach, 'unresolved');
  assert.equal(summary.data.agents.agy.attach, 'unresolved');
});

test('terminals: the summary serializes without credentials or host paths', () => {
  const serialized = JSON.stringify(terminalSummary());
  assert.equal(serialized.includes('/opt/data/bin'), false);
  assert.equal(serialized.includes('Bearer'), false);
});

test('terminals: killmonger and beszel reports are honest, unresolved, and never fabricate telemetry', () => {
  for (const id of ['killmonger', 'beszel'] as const) {
    const report = terminalCommandReport(id);
    const lower = report.toLowerCase();
    assert.ok(lower.includes('unresolved'), `${id} must report unresolved state`);
    assert.ok(lower.includes('unknown'), `${id} must carry the summary status`);
    assert.ok(lower.includes('native'), `${id} must state the native launch state`);
    assert.equal(report.includes('100%'), false, `${id} must not claim a health score`);
    assert.equal(/active/i.test(lower), false, `${id} must not claim an active status`);
    assert.equal(/recent actions/i.test(lower), false, `${id} must not fabricate recent actions`);
    assert.equal(/\b\d+(\.\d+)?\s*(%|gb|tb|mb\/s)\b/i.test(lower), false, `${id} must not report live metric values`);
  }
});

const verifiedCtx: SessionContext = { bridgeVerified: true, authenticated: true };
const unauthCtx: SessionContext = { bridgeVerified: true, authenticated: false };
const noBridgeCtx: SessionContext = { bridgeVerified: false, authenticated: true };

test('terminals: without a verified bridge, attach refuses and a session never appears', () => {
  const state = reduceTerminalSession({ phase: 'none', agent: 'opencode' }, { type: 'attach' }, noBridgeCtx);
  assert.equal(state.phase, 'unavailable');
  assert.equal(state.error.code, 'no-verified-bridge');
  assert.equal(JSON.stringify(state).includes('opencode'), false);
  const serialized = JSON.stringify(state);
  assert.equal(serialized.includes('/opt/data/bin'), false);
});

test('terminals: attach requires an authenticated user', () => {
  const state = reduceTerminalSession({ phase: 'none', agent: 'agy' }, { type: 'attach' }, unauthCtx);
  assert.equal(state.phase, 'unauthorized');
});

test('terminals: the session lifecycle contract holds', () => {
  let s = reduceTerminalSession({ phase: 'none', agent: 'opencode' }, { type: 'attach' }, verifiedCtx);
  assert.equal(s.phase, 'active');
  if (s.phase !== 'active') throw new Error('unreachable');
  assert.equal(s.viewAttached, true);
  assert.equal(s.jobAlive, true);

  s = reduceTerminalSession(s, { type: 'disconnect' }, verifiedCtx);
  assert.equal(s.phase, 'active');
  if (s.phase !== 'active') throw new Error('unreachable');
  assert.equal(s.viewAttached, false);
  assert.equal(s.jobAlive, true);

  s = reduceTerminalSession(s, { type: 'reconnect' }, verifiedCtx);
  assert.equal(s.phase, 'active');
  if (s.phase !== 'active') throw new Error('unreachable');
  assert.equal(s.viewAttached, true);
  assert.equal(s.jobAlive, true);

  s = reduceTerminalSession(s, { type: 'interrupt' }, verifiedCtx);
  assert.equal(s.phase, 'active');
  if (s.phase !== 'active') throw new Error('unreachable');
  assert.equal(s.jobAlive, true);

  s = reduceTerminalSession(s, { type: 'terminate', explicit: true }, verifiedCtx);
  assert.equal(s.phase, 'ended');
});

test('terminals: closing a view never terminates the job, and terminate needs an explicit action', () => {
  let s = reduceTerminalSession({ phase: 'none', agent: 'agy' }, { type: 'attach' }, verifiedCtx);
  assert.equal(s.phase, 'active');

  const nonExplicit = reduceTerminalSession(s, { type: 'terminate', explicit: false }, verifiedCtx);
  assert.equal(nonExplicit.phase, 'active');

  s = reduceTerminalSession(s, { type: 'terminate', explicit: true }, verifiedCtx);
  assert.equal(s.phase, 'ended');
});

test('terminals: reconnect and interrupt outside an active session do not fabricate one', () => {
  let s: SessionState = { phase: 'none', agent: 'opencode' };
  s = reduceTerminalSession(s, { type: 'interrupt' }, verifiedCtx);
  assert.equal(s.phase, 'none');
  s = reduceTerminalSession(s, { type: 'reconnect' }, verifiedCtx);
  assert.equal(s.phase, 'none');
});

// --- S08 n8n -----------------------------------------------------------------

test('n8n: the summary is unknown with no capabilities and unresolved APIs, never healthy', () => {
  const summary = n8nSummary();
  assert.equal(summary.appId, 'n8n');
  assert.equal(summary.envelope.serviceId, 'n8n');
  assert.equal(summary.envelope.status, 'unknown');
  assert.deepEqual(summary.envelope.capabilities, []);
  assert.equal(summary.data.workflow.listApi, 'unresolved');
  assert.equal(summary.data.workflow.executionApi, 'unresolved');
  assert.equal(summary.data.workflow.auth, 'unresolved');
  assert.equal(summary.data.healthz.recorded, true);
});

test('n8n: a 200 healthz ok maps to a ready envelope with no capability and no mutation', async () => {
  const { calls, wrapped } = getCalls(() => json({ status: 'ok' }));
  const result = await probeN8nHealth({
    baseUrl: 'http://gateway.invalid',
    fetch: wrapped,
    now: () => 3_000_000,
  });
  assert.equal(result.requests.length, 1);
  assert.deepEqual(result.requests[0], {
    path: '/healthz',
    method: 'GET',
    status: 200,
    contentType: 'application/json',
    shape: 'json',
  });
  assert.equal(calls[0].init?.method ?? 'GET', 'GET');
  assert.equal(result.envelope.status, 'ready');
  assert.deepEqual(result.envelope.data, { status: 'ok' });
  assert.deepEqual(result.envelope.capabilities, []);
  assert.equal(result.envelope.observedAt, isoFromMs(3_000_000));
  assert.equal(result.envelope.staleAfter, isoFromMs(3_000_000 + 60_000));
});

test('n8n: a 401 transitions to unauthorized with a recovery action', async () => {
  const result = await probeN8nHealth({
    baseUrl: 'http://gateway.invalid',
    fetch: route(() => json({ message: 'no' }, 401)),
    now: () => 4_000_000,
  });
  assert.equal(result.envelope.status, 'unauthorized');
  assert.equal(result.envelope.data, null);
  assert.ok(result.envelope.error?.recovery);
});

test('n8n: an unreachable host is offline', async () => {
  const result = await probeN8nHealth({
    baseUrl: 'http://gateway.invalid',
    fetch: async () => { throw new TypeError('fetch failed'); },
    now: () => 4_000_000,
  });
  assert.equal(result.envelope.status, 'offline');
  assert.equal(result.envelope.error?.code, 'network-unreachable');
});

test('n8n: an HTML shell is unsupported, never ready', async () => {
  const result = await probeN8nHealth({
    baseUrl: 'http://gateway.invalid',
    fetch: route(() => html()),
    now: () => 4_000_000,
  });
  assert.equal(result.envelope.status, 'unsupported');
  assert.equal(result.envelope.data, null);
});

test('n8n: a healthy-shaped but non-ok healthz body is an error, never a ready claim', async () => {
  const result = await probeN8nHealth({
    baseUrl: 'http://gateway.invalid',
    fetch: route(() => json({ status: 'degraded' })),
    now: () => 4_000_000,
  });
  assert.equal(result.envelope.status, 'error');
  const message = result.envelope.error?.message ?? '';
  assert.equal(message.includes('gateway.invalid'), false);
});

test('n8n: a workflow run does not enter running until a confirmed receipt', () => {
  let s: WorkflowRunState = initialWorkflowRun;
  assert.equal(s.phase, 'unknown');

  s = reduceWorkflowRun(s, { type: 'issue', idempotencyKey: 'k1' });
  assert.equal(s.phase, 'requested');

  s = reduceWorkflowRun(s, { type: 'result', result: { n: 1 } });
  assert.equal(s.phase, 'requested');

  s = reduceWorkflowRun(s, { type: 'receipt' });
  assert.equal(s.phase, 'running');

  s = reduceWorkflowRun(s, { type: 'result', result: { n: 1 } });
  assert.equal(s.phase, 'completed');
  if (s.phase === 'completed') assert.deepEqual(s.result, { n: 1 });
});

test('n8n: a confirmed failure surfaces a sanitized error; ambiguous never auto-retries', () => {
  let s: WorkflowRunState = reduceWorkflowRun(initialWorkflowRun, { type: 'issue', idempotencyKey: 'k2' });
  s = reduceWorkflowRun(s, { type: 'receipt' });
  assert.equal(s.phase, 'running');

  s = reduceWorkflowRun(s, { type: 'ambiguous' });
  assert.equal(s.phase, 'ambiguous');

  const afterAuto = reduceWorkflowRun(s, { type: 'receipt' });
  assert.equal(afterAuto.phase, 'ambiguous');

  const retried = reduceWorkflowRun(s, { type: 'retry', idempotencyKey: 'k2' });
  assert.equal(retried.phase, 'requested');

  let failed: WorkflowRunState = reduceWorkflowRun(initialWorkflowRun, { type: 'issue', idempotencyKey: 'k3' });
  failed = reduceWorkflowRun(failed, { type: 'receipt' });
  failed = reduceWorkflowRun(failed, { type: 'failure', error: { code: 'boom', message: 'run died', recovery: 'retry' } });
  assert.equal(failed.phase, 'failed');
  if (failed.phase === 'failed') {
    assert.equal(failed.error.message.includes('gateway'), false);
    assert.equal(failed.error.message.includes('n8n'), false);
  }
});

test('n8n: no workflow mutation API is available without a verified capability', () => {
  assert.equal(workflowActionAvailable([]), false);
  assert.equal(workflowActionAvailable(['spotify.playback']), false);
  assert.equal(workflowActionAvailable(['n8n.run-workflow']), true);
});