const { chromium } = require('playwright');
const { expect } = require('playwright/test');
const assert = require('node:assert/strict');
const target = process.env.TARGET_URL || 'http://127.0.0.1:5173';
(async () => {
  const browser = await chromium.launch({ headless: !process.env.DISPLAY });
  try {
    for (const outcome of ['success', 'denied', 'exchange-failure', 'missing-state']) {
      const context = await browser.newContext();
      await context.addInitScript(({ target }) => {
        sessionStorage.setItem('breezeos.spotify.pending', JSON.stringify({ state: 'test-state', verifier: 'test-verifier', redirectUri: `${target}/auth/spotify/callback`, createdAt: Date.now() }));
        window.Spotify = { Player: function () {} };
      }, { target });
      const page = await context.newPage();
      let exchanges = 0;
      await page.route('https://accounts.spotify.com/api/token', route => {
        exchanges++;
        const body = new URLSearchParams(route.request().postData());
        assert.equal(body.get('code_verifier'), 'test-verifier');
        assert.equal(body.get('redirect_uri'), `${target}/auth/spotify/callback`);
        return route.fulfill(outcome === 'exchange-failure' ? { status: 500, json: { error: 'server_error' } } : { json: { access_token: 'callback-access', refresh_token: 'callback-refresh', expires_in: 3600 } });
      });
      const query = outcome === 'denied' ? 'error=access_denied&state=test-state' : `code=private-code${outcome === 'missing-state' ? '' : '&state=test-state'}`;
      await page.goto(`${target}/auth/spotify/callback?${query}`);
      await expect(page.getByRole('region', { name: 'Breezeamp Spotify player' })).toBeVisible();
      assert.equal(page.url(), `${target}/`);
      assert.equal(await page.evaluate(() => sessionStorage.getItem('breezeos.spotify.pending')), null);
      if (outcome === 'success') {
        await expect(page.getByRole('button', { name: 'Enable playback', exact: true })).toBeVisible();
        assert.equal(exchanges, 1);
      } else {
        await expect(page.getByRole('alert')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Connect Spotify', exact: true })).toBeEnabled();
        assert.equal(exchanges, outcome === 'exchange-failure' ? 1 : 0);
        assert.equal(await page.evaluate(() => sessionStorage.getItem('breezeos.spotify.session')), null);
      }
      await context.close();
    }
    console.log('PASS: OAuth callback success, denial, exchange failure, and missing state; URLs scrubbed and exchange occurs once.');
  } finally { await browser.close(); }
})();
