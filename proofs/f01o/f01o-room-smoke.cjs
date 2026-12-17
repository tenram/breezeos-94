// F01O — live room smoke: the CRT slot flips to real in the running browser.
//
// Boots the app against the dev server that serves the Phase 1 Blender
// artifacts, waits for the room camera, then asserts the loaded CRT slot
// reports state 'real' through the debug channel (same convention as
// window.__THREE_DEBUG) with the real manifest locator. No floppy is booted,
// so the procedural boot overlay cannot mask the real asset.
//
// Run (from the project root):
//   PLAYWRIGHT_EXECUTABLE_PATH=<chromium> TARGET_URL=http://127.0.0.1:PORT \
//     node proofs/f01o/f01o-room-smoke.cjs
// Exit 0 = PASS. Exit 1 = FAIL.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const target = process.env.TARGET_URL || 'http://127.0.0.1:5173';

(async () => {
  const browser = await chromium.launch({
    headless: !process.env.DISPLAY,
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
  });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.goto(target, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.camera), null, { timeout: 20000 });

    // The room mounts, the manifest fetches, and the CRT slot reports real.
    await page.waitForFunction(
      () => window.__BREEZOS_ASSET_STATUS__?.['crt-focus-render']?.state === 'real',
      null,
      { timeout: 20000 }
    );
    const verdict = await page.evaluate(() => window.__BREEZOS_ASSET_STATUS__['crt-focus-render']);
    assert.equal(verdict.slotId, 'crt-focus-render');
    assert.equal(verdict.state, 'real');
    assert.equal(verdict.locator, 'render_crt_focus.png');
    assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join('; ')}`);

    console.log(`OK f01o-room-smoke: CRT slot real at ${target} (locator ${verdict.locator}); no page errors`);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});