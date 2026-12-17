// Studio honesty checks (D14, S08, S09).
//
// The studio is a labeled fixture. n8n workflow execution has no verified
// capability (only /healthz is recorded, S08), and Multica has no runtime
// registry entry until S09 acceptance passes. The studio content model below
// is the only content source the view renders: two unresolved read-only
// lanes and no invented stem, music, or token metric. A fabricated mixer or
// a promoted registry entry fails these checks.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { studioPanels } from '../src/services/studio.ts';
import { appById } from '../src/runtime/registry.ts';

test('studio: the panel set is exactly the honest Multica and n8n lanes', () => {
  assert.deepEqual(studioPanels().map((p) => p.key), ['multica', 'n8n']);
});

test('studio: no panel claims a verified capability or live data', () => {
  const panels = studioPanels();
  assert.ok(panels.length >= 1);
  for (const panel of panels) {
    assert.equal(panel.capabilityVerified, false, `${panel.key} must not claim a verified capability`);
  }
});

test('studio: content serializes without fabricated stems, keys, or metrics', () => {
  const serialized = JSON.stringify(studioPanels()).toLowerCase();
  for (const forbidden of ['stem', 'bpm', 'mixer', 'dubdelay', 'marimba', 'seabreeze', 'drums', 'bass', 'c maj9']) {
    assert.equal(serialized.includes(forbidden), false, `found fabricated "${forbidden}"`);
  }
});

test('studio: Multica stays excluded from the runtime registry until S09 acceptance', () => {
  assert.equal(appById('multica'), undefined);
  const studio = appById('studio');
  assert.ok(studio, 'studio registry entry missing');
  assert.deepEqual(studio.capabilities, []);
  assert.equal(studio.integrationSource, 'fixture');
});