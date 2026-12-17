// Run with the Playwright skill executor, or NODE_PATH pointing to an installed playwright package.
const { chromium } = require('playwright');
const { expect } = require('playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const target = process.env.TARGET_URL || 'http://127.0.0.1:5173';
const track = (id, name) => ({ id, uri: `spotify:track:${id}`, type: 'track', name, is_playable: true, artists: [{ name: 'Test Artist' }], album: { images: [{ url: 'https://i.scdn.co/image/test' }] }, external_urls: { spotify: `https://open.spotify.com/track/${id}` } });
const playlist = id => ({ id, uri: `spotify:playlist:${id}`, name: `Playlist ${id}`, external_urls: { spotify: `https://open.spotify.com/playlist/${id}` } });

(async () => {
  const browser = await chromium.launch({ headless: !process.env.DISPLAY, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined });
  fs.mkdirSync('test-results', { recursive: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(({ track }) => {
      sessionStorage.setItem('breezeos.spotify.session', JSON.stringify({ accessToken: 'test-access', refreshToken: 'test-refresh', expiresAt: Date.now() + 3600000 }));
      window.sdkCalls = []; window.sdkInstances = 0; window.sdkDisconnects = 0;
      window.Spotify = { Player: class {
        listeners = {}; state = { paused: true, position: 12000, duration: 180000, shuffle: false, repeat_mode: 0, disallows: {}, track_window: { current_track: track } };
        constructor(options) { window.sdkInstances++; this.options = options; window.testPlayer = this; }
        addListener(name, fn) { this.listeners[name] = fn; return true; }
        removeListener(name) { delete this.listeners[name]; return true; }
        async connect() { window.sdkCalls.push(['connect']); if (window.sdkConnectFail) return false; this.listeners.ready?.({ device_id: 'test-device' }); return true; }
        disconnect() { window.sdkDisconnects++; }
        async activateElement() { window.sdkCalls.push(['activate']); if (window.delayActivation) await new Promise(resolve => { window.releaseActivation = resolve; }); }
        async getCurrentState() { if (window.delayState) await new Promise(resolve => { window.releaseState = resolve; }); return this.state; }
        async getVolume() { return .75; }
        async togglePlay() { window.sdkCalls.push(['togglePlay']); this.state.paused = !this.state.paused; this.emit(); }
        async previousTrack() { window.sdkCalls.push(['previousTrack']); }
        async nextTrack() { window.sdkCalls.push(['nextTrack']); this.state.track_window.current_track = { ...track, name: 'Next song' }; this.emit(); }
        async seek(ms) { window.sdkCalls.push(['seek', ms]); this.state.position = ms; this.emit(); }
        async setVolume(v) { window.sdkCalls.push(['volume', v]); }
        emit() { this.listeners.player_state_changed?.(this.state); }
      } };
    }, { track: track('one', 'First song') });
    const page = await context.newPage();
    const pageErrors = []; page.on('pageerror', e => pageErrors.push(e.message));
    async function checkKeyboardControls(width) {
      const controls = page.locator('.wa-workspace :is(button,input,a,summary):visible');
      for (let i = 0; i < await controls.count(); i++) {
        const control = controls.nth(i);
        if (!await control.isEnabled()) continue;
        await control.scrollIntoViewIfNeeded(); await control.focus(); await expect(control).toBeFocused();
        const box = await control.boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= width, `Control clipped: ${await control.getAttribute('aria-label') || await control.innerText()}`);
      }
    }
    const mutations = [];
    await page.route('https://i.scdn.co/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#527869"/></svg>' }));
    let delayedA, releaseA;
    let playlistError = false;
    await page.route('https://api.spotify.com/**', async route => {
      const r = route.request(), url = new URL(r.url());
      assert.equal(r.headers().authorization, 'Bearer test-access');
      if (r.method() !== 'GET') { mutations.push({ path: url.pathname, query: url.search, body: r.postDataJSON() }); return route.fulfill({ status: 204 }); }
      if (url.pathname === '/v1/me/playlists') {
        if (playlistError) return route.fulfill({ status: 403 });
        return route.fulfill({ json: { items: url.searchParams.has('offset') ? [playlist('C')] : [playlist('A'), playlist('B')], next: url.searchParams.has('offset') ? null : 'https://api.spotify.com/v1/me/playlists?offset=2', offset: 0 } });
      }
      if (url.pathname === '/v1/playlists/A/items') {
        delayedA = true;
        await new Promise(resolve => { releaseA = resolve; });
        return route.fulfill({ json: { items: [{ item: track('a', 'Stale A song') }], offset: 0, next: null } }).catch(() => {});
      }
      if (url.searchParams.has('offset')) return route.fulfill({ json: { items: [{ item: track('more', 'More B song') }], offset: 3, next: null } });
      return route.fulfill({ json: { items: [{ item: track('b', 'B song') }, { item: null }, { item: { ...track('local', 'Local recording'), is_local: true }, is_local: true }], offset: 0, next: 'https://api.spotify.com/v1/playlists/B/items?offset=3' } });
    });
    await page.goto(target);
    await page.getByRole('button', { name: 'ENTER DESKTOP' }).click();
    await page.getByRole('button', { name: 'Enable playback', exact: true }).click();
    await expect(page.getByText('First song', { exact: false }).first()).toBeVisible();
    await expect.poll(() => mutations.length).toBe(1);
    assert.deepEqual(mutations[0].body, { device_ids: ['test-device'], play: false });
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Previous track', exact: true }).click();
    await page.getByRole('button', { name: 'Next track', exact: true }).click();
    await expect(page.getByText('Next song', { exact: false }).first()).toBeVisible();
    await page.getByRole('slider', { name: 'Seek' }).fill('60000');
    await page.getByRole('slider', { name: 'Seek' }).dispatchEvent('change');
    await page.getByRole('slider', { name: 'Spotify volume' }).fill('40');
    await page.getByRole('button', { name: 'Shuffle', exact: true }).click();
    await page.getByRole('button', { name: 'Repeat', exact: true }).click();
    await page.getByRole('button', { name: 'Load playlists', exact: true }).click();
    await page.getByRole('button', { name: 'Load more playlists' }).click();
    await expect(page.getByRole('button', { name: 'Playlist C', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Playlist A', exact: true }).click();
    await expect.poll(() => delayedA).toBe(true);
    await page.getByRole('button', { name: 'Playlist B', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Play B song' })).toBeVisible();
    releaseA();
    await expect(page.getByText('Stale A song')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Local recording/ })).toBeDisabled();
    await page.getByRole('button', { name: 'Load more tracks', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Play More B song', exact: true })).toBeVisible();
    await page.evaluate(() => { window.testPlayer.state.disallows.interrupting_playback = true; window.testPlayer.emit(); });
    await expect(page.getByRole('button', { name: 'Play B song', exact: true })).toBeDisabled();
    await page.evaluate(() => { window.testPlayer.state.disallows.interrupting_playback = false; window.testPlayer.emit(); });
    await page.getByRole('button', { name: 'Play B song' }).click();
    await expect.poll(() => mutations.some(m => m.path === '/v1/me/player/play')).toBe(true);
    assert.deepEqual(mutations.find(m => m.path === '/v1/me/player/play').body, { context_uri: 'spotify:playlist:B', offset: { position: 0 } });
    await page.screenshot({ path: 'test-results/spotify-connected.png' });
    const calls = await page.evaluate(() => window.sdkCalls);
    assert.ok(calls.some(c => c[0] === 'nextTrack'));
    assert.ok(calls.some(c => c[0] === 'previousTrack'));
    assert.ok(calls.some(c => c[0] === 'seek' && c[1] === 60000));
    assert.ok(calls.some(c => c[0] === 'volume' && c[1] === .4));
    await checkKeyboardControls(1440);
    await page.getByRole('button', { name: 'Close player', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Background Spotify playback' })).toContainText('Next song');
    await page.getByRole('button', { name: /BreezeOS '94/ }).click();
    await page.getByRole('button', { name: 'Spotify', exact: true }).click();
    await page.getByRole('button', { name: /3D ROOM/ }).click();
    await expect(page.getByRole('region', { name: 'Background Spotify playback' })).toContainText('Next song');
    await page.getByRole('button', { name: 'ENTER DESKTOP' }).click();
    assert.equal(await page.evaluate(() => window.sdkInstances), 1);
    assert.equal(await page.evaluate(() => window.sdkDisconnects), 0);
    await expect(page.getByText('Next song', { exact: false }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Play B song' })).toBeVisible();
    await page.setViewportSize({ width: 375, height: 812 });
    await checkKeyboardControls(375);
    for (const name of ['Close player', 'Enlarge player', 'Undock playlist', 'Next track']) {
      const button = page.getByRole('button', { name, exact: true });
      await button.scrollIntoViewIfNeeded(); await button.focus(); await expect(button).toBeFocused();
      const box = await button.boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= 375);
    }
    await page.getByRole('button', { name: 'Enlarge player', exact: true }).press('Enter');
    await page.getByRole('button', { name: 'Undock playlist', exact: true }).press('Enter');
    await page.screenshot({ path: 'test-results/spotify-mobile.png' });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await page.locator('.wa-ticker span').evaluate(el => getComputedStyle(el).animationName), 'none');
    await page.screenshot({ path: 'test-results/spotify-reduced-motion.png' });
    playlistError = true;
    await page.getByRole('button', { name: 'Load playlists', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('denied access');
    await page.screenshot({ path: 'test-results/spotify-error.png' });
    await page.getByText('Spotify connection', { exact: true }).click();
    await page.getByRole('button', { name: 'Disconnect Spotify', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Connect Spotify', exact: true })).toBeVisible();
    assert.equal(await page.evaluate(() => sessionStorage.getItem('breezeos.spotify.session')), null);
    await page.screenshot({ path: 'test-results/spotify-signed-out.png' });
    await page.reload();
    await page.getByRole('button', { name: 'ENTER DESKTOP' }).click();
    await page.evaluate(() => { window.sdkConnectFail = true; });
    await page.getByRole('button', { name: 'Enable playback', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('did not connect');
    await expect(page.getByRole('button', { name: 'Enable playback', exact: true })).toBeEnabled();
    await page.evaluate(() => { window.sdkConnectFail = false; });
    await page.getByRole('button', { name: 'Enable playback', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeEnabled();
    await page.evaluate(() => { window.delayState = true; });
    await page.getByRole('button', { name: 'Repeat', exact: true }).click();
    await expect.poll(() => page.evaluate(() => Boolean(window.releaseState))).toBe(true);
    await page.getByText('Spotify connection', { exact: true }).click();
    await page.getByRole('button', { name: 'Disconnect Spotify', exact: true }).click();
    await page.evaluate(() => window.releaseState());
    await expect(page.getByText('First song', { exact: false })).toHaveCount(0);
    await page.reload();
    await page.getByRole('button', { name: 'ENTER DESKTOP' }).click();
    await page.evaluate(() => { window.delayActivation = true; });
    await page.getByRole('button', { name: 'Enable playback', exact: true }).click();
    await expect.poll(() => page.evaluate(() => Boolean(window.releaseActivation))).toBe(true);
    await page.getByText('Spotify connection', { exact: true }).click();
    await page.getByRole('button', { name: 'Disconnect Spotify', exact: true }).click();
    await page.evaluate(async () => { window.releaseActivation(); await new Promise(requestAnimationFrame); });
    assert.equal(await page.evaluate(() => window.sdkCalls.filter(c => c[0] === 'connect').length), 0);

    playlistError = false;
    await page.reload();
    await page.getByRole('button', { name: 'ENTER DESKTOP' }).click();
    await page.getByRole('button', { name: 'Load playlists', exact: true }).click();
    await page.getByRole('button', { name: 'Playlist A', exact: true }).click();
    await page.getByText('Spotify connection', { exact: true }).click();
    await page.getByRole('button', { name: 'Disconnect Spotify', exact: true }).click();
    releaseA();
    await expect(page.getByRole('button', { name: 'Connect Spotify', exact: true })).toBeVisible();
    await expect(page.getByText('Stale A song')).toHaveCount(0);

    const loadingContext = await browser.newContext();
    await loadingContext.addInitScript(() => { sessionStorage.setItem('breezeos.spotify.session', JSON.stringify({ accessToken: 'test', refreshToken: 'test', expiresAt: Date.now() + 3600000 })); window.loadingInstances = 0; });
    const loadingPage = await loadingContext.newPage();
    let releaseSdk;
    await loadingPage.route('https://sdk.scdn.co/spotify-player.js', async route => {
      await new Promise(resolve => { releaseSdk = resolve; });
      await route.fulfill({ contentType: 'text/javascript', body: 'window.Spotify={Player:class{constructor(){window.loadingInstances++}}};window.onSpotifyWebPlaybackSDKReady();' });
    });
    await loadingPage.goto(target, { waitUntil: 'domcontentloaded' });
    await loadingPage.getByRole('button', { name: 'ENTER DESKTOP' }).click();
    await loadingPage.getByRole('button', { name: 'Enable playback', exact: true }).click();
    await loadingPage.getByText('Spotify connection', { exact: true }).click();
    await loadingPage.getByRole('button', { name: 'Disconnect Spotify', exact: true }).click();
    releaseSdk();
    await loadingPage.waitForFunction(() => Boolean(window.Spotify));
    assert.equal(await loadingPage.evaluate(() => window.loadingInstances), 0);
    await loadingContext.close();
    assert.deepEqual(pageErrors, []);
    console.log('PASS: real UI transport, pagination, stale responses, session persistence, responsive keyboard controls, error handling, disconnect.');
    await context.close();
  } finally { await browser.close(); }
})();
