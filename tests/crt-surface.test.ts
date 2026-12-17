// Visual-reset slice — coherent late-1990s computer surface copy.
//
// Focused tests for the changed product-surface behavior only:
//   1. The CRT screen reads as a STABLE boot screen — never a fake desktop
//      preview (no SPOTIFY/WINAMP facade, no visualizer bars, no launcher
//      menu, no synthetic telemetry text).
//   2. The room badge subtitle carries the one-step ENTER DESKTOP action and
//      the return path, with no fixture/printer-feed wording.
//   3. The DeskJet paper reads as a coherent printer-ready sheet, not a
//      "SIMULATED FIXTURE TELEMETRY" dispatch feed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  crtScreenText,
  CRT_SCREEN_HINT,
  CRT_SCREEN_TITLE,
  DESKJET_PAPER_HEADER,
  DESKJET_PAPER_SUBHEADER,
  ROOM_BADGE_SUBTITLE,
} from '../src/runtime/crtSurface.ts';

test('idle CRT screen is a stable boot screen, not a fake desktop preview', () => {
  const s = crtScreenText(null, {});
  assert.equal(s.title, CRT_SCREEN_TITLE);
  assert.equal(s.status, 'SYSTEM READY');
  assert.ok(s.hint.includes('ENTER'), 'one-step enter hint on the idle screen');
  const joined = `${s.title} ${s.status} ${s.hint}`;
  const forbidden = ['SPOTIFY', 'WINAMP', 'DEMO PREVIEW', 'VISUALIZER', 'FIXTURE', 'SIMULATED'];
  for (const needle of forbidden) {
    assert.ok(!joined.includes(needle), `idle CRT screen must not contain '${needle}'`);
  }
});

test('floppy boot turns the screen into a stable boot line naming the disk', () => {
  const s = crtScreenText('beszel', { beszel: 'BESZEL' });
  assert.equal(s.title, CRT_SCREEN_TITLE);
  assert.equal(s.status, 'BOOTING BESZEL');
  const joined = `${s.title} ${s.status} ${s.hint}`;
  for (const needle of ['SPOTIFY', 'WINAMP', 'DEMO', 'FIXTURE']) {
    assert.ok(!joined.includes(needle), `boot screen must not contain '${needle}'`);
  }
});

test('CRT screen copy is deterministic (no Math.random surface)', () => {
  const a = crtScreenText(null, {});
  const b = crtScreenText(null, {});
  assert.deepEqual(a, b);
  assert.deepEqual(crtScreenText('terminal', {}), crtScreenText('terminal', {}));
});

test('room badge subtitle carries one-step enter + return with no fixture/telemetry wording', () => {
  assert.ok(ROOM_BADGE_SUBTITLE.includes('ENTER DESKTOP'));
  assert.ok(ROOM_BADGE_SUBTITLE.includes('3D ROOM'));
  for (const needle of ['FIXTURE', 'SIMULATED', 'Printer Feed', 'Floppy']) {
    assert.ok(!ROOM_BADGE_SUBTITLE.includes(needle), `badge must not advertise '${needle}'`);
  }
});

test('DeskJet paper reads as a coherent printer-ready sheet, not a fixture telemetry feed', () => {
  assert.equal(DESKJET_PAPER_HEADER, 'BREEZEOS-94 · DESKJET 500');
  assert.equal(DESKJET_PAPER_SUBHEADER, 'PRINTER READY · TRACTOR FEED');
  const joined = `${DESKJET_PAPER_HEADER} ${DESKJET_PAPER_SUBHEADER}`;
  for (const needle of ['SIMULATED FIXTURE TELEMETRY', 'FIXTURE DISPATCH', 'FIXTURE']) {
    assert.ok(!joined.includes(needle), `paper must not claim '${needle}'`);
  }
});