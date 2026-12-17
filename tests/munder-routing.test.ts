// Regression: app id 'munder' must route to the honest unresolved view. The
// desktop previously imported the fabricated MunderDifflinView, which invented
// agents, statuses, tasks, token rates, and online counts. The route decision
// is pure data (no React, no JSX, see registry.ts O01) so it runs under
// node --test. The honest state (S10) carries no fabricated surface.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appViewRoute } from '../src/runtime/appViews.ts';
import { createMunderState } from '../src/services/munder.ts';

test('munder routes to the honest view and no app id routes to an invented one', () => {
  assert.equal(appViewRoute('munder'), 'honest');
  for (const id of ['beszel', 'compass', 'copyparty', 'immich', 'studio', 'terminal', 'winamp', 'room']) {
    assert.equal(appViewRoute(id), null, `app id "${id}" must not route to an invented view`);
  }
});

test('the routed munder app renders the honest unresolved envelope with no fabricated agent, status, task, or metric', () => {
  assert.equal(appViewRoute('munder'), 'honest');
  const model = createMunderState();
  assert.equal(model.envelope.status, 'unknown');
  const serialized = JSON.stringify(model).toLowerCase();
  for (const forbidden of [
    'michael', 'dwight', 'jim', 'pam', 'antigravity', 'avatar',
    'coding', 'reviewing', 'monitoring', 'tokens', 'agents online', 'token/min',
  ]) {
    assert.equal(serialized.includes(forbidden), false, `found fabricated "${forbidden}"`);
  }
});