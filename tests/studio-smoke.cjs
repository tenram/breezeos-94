// Studio honesty smoke (D14, S08, S09).
//
// Opens the Studio window from the desktop and asserts the honest Multica and
// n8n panels render while no fabricated stem mixer controls or metrics appear.
// The Multica upstream is mocked to a web shell so the embedded MulticaView
// resolves to its honest 'unsupported' state with a native-fallback action.
// No live data is claimed and no external Multica request leaves the browser.
//
// Run: TARGET_URL=http://127.0.0.1:5173 node tests/studio-smoke.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const target = process.env.TARGET_URL || 'http://127.0.0.1:5173';

(async () => {
  const browser = await chromium.launch({
    headless: !process.env.DISPLAY,
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
  });
  fs.mkdirSync('test-results', { recursive: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    // Deterministic Multica probe: a web-shell HTML response maps to the
    // honest unsupported state with a native-fallback recovery.
    await page.route('https://multica.tenagarcia.es/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><title>Multica</title><p>Multica web shell</p>',
      }));

    await page.goto(target);
    await page.getByRole('button', { name: 'ENTER DESKTOP' }).click();

    // Open the Studio window through the Start menu (the studio desktop icon
    // sits below the fold on the default viewport).
    await page.getByRole('button', { name: /BreezeOS/ }).click();
    await page.getByRole('button', { name: /The Studio: n8n Producer & Multica Musicians/ }).click();

    const studio = page.locator('[data-app-id="studio"]');
    await studio.waitFor({ state: 'visible' });

    // Embedded MulticaView probe resolves to the honest unsupported panel
    // with a native-fallback action.
    await studio.getByText('NOT SUPPORTED', { exact: false }).waitFor({ state: 'visible' });
    await studio.getByRole('link', { name: /Open native page/ }).waitFor({ state: 'visible' });

    // Honest n8n facts render.
    const text = await studio.innerText();
    assert.ok(text.includes('Health endpoint: verified'), 'n8n health fact missing');
    assert.ok(text.includes('Workflow list API: unresolved'), 'n8n unresolved list API missing');
    assert.ok(text.includes('No workflow name or run metric is listed'), 'n8n honesty note missing');

    // No fabricated stem mixer controls or metrics.
    assert.equal(await studio.locator('input[type="range"]').count(), 0, 'stem sliders must not render');
    for (const forbidden of ['BPM', 'MULTICA STEMS MIXER', 'ENGAGE STUDIO MIX', 'STUDIO MONITOR ACTIVE', 'dubdelay', 'marimba', 'seabreeze', 'C MAJ9']) {
      assert.equal(text.includes(forbidden), false, `found fabricated "${forbidden}"`);
    }

    // Multica stays a fixture: no verified registry capability, and the
    // exclusion is stated on screen.
    assert.ok(text.includes('registry entry excluded until S09 acceptance'), 'Multica registry exclusion not stated');

    assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join('; ')}`);
    console.log('OK studio-smoke: honest Multica + n8n panels render, no fabricated mixer/metrics');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});