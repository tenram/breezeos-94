// A05 camera-flight browser smoke test. Verify the CRT-focus handoff now
// physically moves the camera: click the CRT -> camera flies to the named
// focus pose, the flat-HTML overlay appears, Enter commits, and ESC while
// focused returns the camera to the overview pose.
const { chromium } = require('playwright');
const { expect } = require('playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const target = process.env.TARGET_URL || 'http://127.0.0.1:5173';
const tol = (a, b, eps) => Math.abs(a - b) <= eps;

(async () => {
  const browser = await chromium.launch({ headless: !process.env.DISPLAY, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined });
  fs.mkdirSync('test-results', { recursive: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', e => pageErrors.push(e.message));

    await context.addInitScript(() => {
      sessionStorage.setItem('breezeos.spotify.session', JSON.stringify({ accessToken: 'test', refreshToken: 'test', expiresAt: Date.now() + 3600000 }));
      window.Spotify = { Player: class { listeners = {}; addListener() { return true; } removeListener() {} disconnect() {} async connect() { return true; } async activateElement() {} async getCurrentState() { return { paused: true, position: 0, duration: 1, track_window: {} }; } async getVolume() { return 0.5; } emit() {} } };
    });

    await page.goto(target, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.camera), null, { timeout: 15000 });

    const camAt = () => page.evaluate(() => { const c = window.__THREE_DEBUG.camera; return { x: c.position.x, y: c.position.y, z: c.position.z, fov: c.fov }; });
    const overlayCount = () => page.locator('.crt-focus-overlay').count();

    // Project the CRT screen center (world ≈ (-0.04, 1.0, -0.62)) onto the
    // viewport using the live camera matrices, then click that exact pixel.
    const clickCrt = async () => {
      const point = await page.evaluate(() => {
        const c = window.__THREE_DEBUG.camera;
        c.updateMatrixWorld(true);
        const e = c.matrixWorldInverse.elements;
        const v = [-0.04, 1.0, -0.62, 1];
        const view = [e[0]*v[0]+e[4]*v[1]+e[8]*v[2]+e[12], e[1]*v[0]+e[5]*v[1]+e[9]*v[2]+e[13], e[2]*v[0]+e[6]*v[1]+e[10]*v[2]+e[14], e[3]*v[0]+e[7]*v[1]+e[11]*v[2]+e[15]];
        const p = c.projectionMatrix.elements;
        const clip = [p[0]*view[0]+p[4]*view[1]+p[8]*view[2]+p[12], p[1]*view[0]+p[5]*view[1]+p[9]*view[2]+p[13], p[2]*view[0]+p[6]*view[1]+p[10]*view[2]+p[14], p[3]*view[0]+p[7]*view[1]+p[11]*view[2]+p[15]];
        return { x: Math.max(4, Math.min(window.innerWidth - 4, (clip[0]/clip[3]*0.5+0.5)*window.innerWidth)), y: Math.max(4, Math.min(window.innerHeight - 4, (1-(clip[1]/clip[3]*0.5+0.5))*window.innerHeight)) };
      });
      await page.mouse.click(point.x, point.y);
      return point;
    };

    const initial = await camAt();
    assert.ok(tol(initial.x, 0.25, 0.05) && tol(initial.y, 1.16, 0.05) && tol(initial.z, 0.75, 0.05), `overview start: ${JSON.stringify(initial)}`);

    await clickCrt();
    // Headless software rendering throttles requestAnimationFrame to ~2fps, so
    // sampling mid-flight frames is unreliable. The flight itself is proven by
    // the focus-pose end-state below plus the overlay appearing (flight mode —
    // a direct desktop cut would show no overlay).
    await page.waitForTimeout(1400);
    await page.screenshot({ path: 'test-results/camera-en-route.png' });

    // Flight completes: the camera-registered planar surface appears at the
    // focus pose (eye on the CRT plane normal).
    await page.waitForTimeout(1200);
    assert.equal(await page.locator('.crt-focus-overlay').count(), 1, 'registered surface must appear after the flight');
    const focused = await camAt();
    assert.ok(tol(focused.x, 0.085, 0.08) && tol(focused.y, 1.0, 0.08) && tol(focused.z, -0.118, 0.08), `focused pose: ${JSON.stringify(focused)}`);
    assert.ok(focused.fov < 40, `narrowed fov while focused: ${focused.fov}`);

    // The surface is the registered 4:3 frame (1024x768 logical viewport),
    // never a full-viewport overlay substitute (the plane must stay intact).
    const surface = await page.evaluate(() => {
      const ov = document.querySelector('.crt-focus-overlay').getBoundingClientRect();
      const screen = document.querySelector('.crt-focus-screen').getBoundingClientRect();
      return {
        overlay: { x: Math.round(ov.x), y: Math.round(ov.y), w: Math.round(ov.width), h: Math.round(ov.height) },
        screen: { x: Math.round(screen.x), y: Math.round(screen.y), w: Math.round(screen.width), h: Math.round(screen.height) },
        viewportW: window.innerWidth,
        viewportH: window.innerHeight,
      };
    });
    const fullViewport = surface.overlay.w >= surface.viewportW * 0.98 && surface.overlay.h >= surface.viewportH * 0.98;
    assert.equal(fullViewport, false, `surface must not be full-viewport: ${JSON.stringify(surface.overlay)}`);
    assert.ok(surface.screen.w === 1024 && surface.screen.h === 768, `logical viewport frame: ${JSON.stringify(surface.screen)}`);

    // The focused CRT is an authentic boot/desktop handoff, not a launcher.
    // The original boot message is preserved, there is no five-button app
    // picker and no type-to-boot prompt, and the surface offers exactly one
    // ENTER DESKTOP action plus RETURN TO ROOM.
    const bootline = await page.locator('.crt-focus-bootline').textContent();
    assert.match(bootline, /BREEZEOS DESKTOP/, `boot message preserved: ${bootline}`);
    assert.equal(await page.locator('.crt-focus-overlay .crt-focus-target').count(), 0, 'no five-button app picker');
    assert.equal(await page.locator('.crt-focus-prompt').count(), 0, 'no type-to-boot prompt');
    assert.equal(await page.locator('.crt-focus-overlay').getByRole('button', { name: /ENTER DESKTOP/ }).count(), 1, 'one clear ENTER DESKTOP action');
    assert.equal(await page.locator('.crt-focus-overlay').getByRole('button', { name: /RETURN TO ROOM/ }).count(), 1, 'RETURN TO ROOM action');
    await page.screenshot({ path: 'test-results/camera-focused.png' });

    // Enter commits the handoff to the desktop. There is no typed target: the
    // already-selected hotspot app (or the generic desktop entry) is the commit
    // target, so Enter boots exactly what the hotspot selected.
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: /3D ROOM/ })).toBeVisible();
    await page.getByRole('button', { name: /3D ROOM/ }).click();
    await page.waitForTimeout(300);

    // ESC while focused closes the surface AND the camera returns to overview.
    await clickCrt();
    await page.waitForTimeout(1200);
    assert.equal(await page.locator('.crt-focus-overlay').count(), 1);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1200);
    assert.equal(await page.locator('.crt-focus-overlay').count(), 0);
    const back = await camAt();
    assert.ok(tol(back.x, 0.25, 0.05) && tol(back.y, 1.16, 0.05) && tol(back.z, 0.75, 0.05), `returned pose: ${JSON.stringify(back)}`);
    await page.screenshot({ path: 'test-results/camera-returned.png' });

    // Enter still commits with no prompt present (no type-to-boot surface).
    await clickCrt();
    await page.waitForTimeout(1200);
    assert.equal(await page.locator('.crt-focus-overlay').count(), 1);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: /3D ROOM/ })).toBeVisible();
    assert.deepEqual(pageErrors, []);

    console.log('PASS: camera flight to the registered CRT planar surface, authentic boot handoff (boot message preserved, no launcher, Enter/Escape).');
    await context.close();
  } finally {
    await browser.close();
  }
})();