// Visual-reset slice — CRT/desktop UX proof (real browser, real app).
//
// Boots the ACTUAL app on a real vite dev server and proves, on the live
// product surface at 1440x900:
//   U1  The imported GLB room is still primary when the loader is ready.
//   U2  The room badge carries the coherent one-step ENTER DESKTOP subtitle
//       (no "Simulated Fixture Printer Feed", no floppy-boot wording).
//   U3  ENTER DESKTOP opens the desktop; the window chrome is readable
//       (WindowFrame titlebar + menu strip present when a window opens).
//   U4  3D ROOM returns to the room (clear RETURN TO ROOM action).
//   U5  Fallback preserved: with the GLB aborted, the procedural CRT focus
//       surface appears with a boot message, exactly one ENTER DESKTOP and
//       one RETURN TO ROOM action, no launcher picker, no debug console spam.
//   U6  Zero page errors across the whole run.
// Plus fresh 1440x900 screenshots (room, desktop, CRT focus) with pixel
// statistics recorded in the evidence JSON.
//
// Run (from the project root):
//   node proofs/visual-reset/ux-proof.mjs
// Exit 0 = GREEN. Exit 1 = RED.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const ARTIFACTS = join(here, 'artifacts');
const GLB_PATH = '/assets/blender/out/breezeos94_phase1.glb';

const results = [];
const record = (id, name, passed, measured) => results.push({ id, name, passed, measured });

function startVite() {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(
      process.execPath,
      ['node_modules/vite/bin/vite.js', '--port', '5244', '--host', '127.0.0.1'],
      { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] }
    );
    let out = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('vite did not start in time'));
    }, 60000);
    const onData = (d) => {
      out += d.toString();
      const m = out.match(/Local:\s+(http:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolvePromise({ url: m[1], close: () => child.kill('SIGTERM') });
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
  });
}

// Analyze a screenshot PNG buffer in a real browser canvas: distinct 5-bit
// color buckets + mean RGB over every 4th pixel. The same measurement used by
// the imported-room slice (7,527 unique colors for the GLB room render).
async function analyzePng(browser, pngBuffer) {
  const page = await browser.newPage();
  await page.setContent('<canvas id="c"></canvas>');
  const b64 = pngBuffer.toString('base64');
  const stats = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const canvas = document.getElementById('c');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height).data;
    const distinct = new Set();
    let sum = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      distinct.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));
      sum += r + g + b;
      n += 3;
    }
    return { width: img.width, height: img.height, distinctBuckets: distinct.size, meanRgb: Math.round(sum / n) };
  }, b64);
  await page.close();
  return stats;
}

// Project the live CRT_Planar_Surface center (fallback: the nominal procedural
// CRT screen point) onto the viewport with the live camera matrices, then
// click that exact pixel. Resolving the plane from the scene keeps the click
// correct under any overview framing (the camera changed to the GLB
// CAM_OVERVIEW view).
const clickCrt = (page) => page.evaluate(() => {
  const c = window.__THREE_DEBUG.camera;
  const scene = window.__THREE_DEBUG.scene;
  c.updateMatrixWorld(true);
  // World point: the live CRT_Planar_Surface center (any room layer), with the
  // nominal procedural CRT screen point as the pre-registration fallback.
  const plane = scene.getObjectByName('CRT_Planar_Surface');
  let vx = -0.04, vy = 1.0, vz = -0.62;
  if (plane) {
    plane.updateWorldMatrix(true, false);
    const m = plane.matrixWorld.elements;
    vx = m[12]; vy = m[13]; vz = m[14];
  }
  const e = c.matrixWorldInverse.elements;
  const view = [e[0]*vx+e[4]*vy+e[8]*vz+e[12], e[1]*vx+e[5]*vy+e[9]*vz+e[13], e[2]*vx+e[6]*vy+e[10]*vz+e[14], e[3]*vx+e[7]*vy+e[11]*vz+e[15]];
  const p = c.projectionMatrix.elements;
  const clip = [p[0]*view[0]+p[4]*view[1]+p[8]*view[2]+p[12], p[1]*view[0]+p[5]*view[1]+p[9]*view[2]+p[13], p[2]*view[0]+p[6]*view[1]+p[10]*view[2]+p[14], p[3]*view[0]+p[7]*view[1]+p[11]*view[2]+p[15]];
  return {
    x: Math.max(4, Math.min(window.innerWidth - 4, (clip[0] / clip[3] * 0.5 + 0.5) * window.innerWidth)),
    y: Math.max(4, Math.min(window.innerHeight - 4, (1 - (clip[1] / clip[3] * 0.5 + 0.5)) * window.innerHeight)),
  };
});

(async () => {
  let server = null;
  let browser = null;
  try {
    server = await startVite();
    const origin = server.url;
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    const session = JSON.stringify({ accessToken: 'test', refreshToken: 'test', expiresAt: Date.now() + 3600000 });
    await context.addInitScript((s) => {
      sessionStorage.setItem('breezeos.spotify.session', s);
    }, session);

    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.scene), null, { timeout: 30000 });
    await page.waitForFunction(() => window.__BREEZOS_IMPORTED_ROOM__?.state === 'ready', null, { timeout: 30000 });

    // U1: imported GLB room is still the primary layer.
    const primary = await page.evaluate(() => {
      const scene = window.__THREE_DEBUG.scene;
      const root = scene.getObjectByName('imported-room');
      let meshCount = 0;
      const names = new Set();
      root?.traverse?.((o) => { names.add(o.name); if (o.isMesh) meshCount += 1; });
      return { rootFound: Boolean(root), meshCount, hasCrt: names.has('CRT_Case_Main') };
    });
    record('U1', 'imported GLB room is primary when the loader is ready', primary.rootFound && primary.meshCount === 242 && primary.hasCrt, `root=${primary.rootFound} meshCount=${primary.meshCount} CRT_Case_Main=${primary.hasCrt}`);

    // U2: coherent badge subtitle + one-step ENTER DESKTOP action.
    const badge = await page.evaluate(() => {
      const root = document.querySelector('.absolute.top-4.left-4');
      const text = root ? (root.textContent || '') : '';
      return {
        subtitle: text.replace(/\s+/g, ' ').trim().slice(0, 160),
        hasEnterDesktop: text.includes('ENTER DESKTOP to start BreezeOS'),
        has3dRoom: text.includes('3D ROOM'),
        noFixtureFeed: !text.includes('Simulated Fixture') && !text.includes('Printer Feed') && !text.includes('Floppy to Insert'),
      };
    });
    record('U2', 'room badge carries coherent one-step ENTER DESKTOP subtitle, no fixture feed', badge.hasEnterDesktop && badge.has3dRoom && badge.noFixtureFeed, `subtitle="${badge.subtitle}"`);

    const roomShot = await page.screenshot({ path: join(ARTIFACTS, 'ux-room-imported.png') });
    const roomStats = await analyzePng(browser, roomShot);

    // U3: ENTER DESKTOP opens the desktop; open a window and read the chrome.
    await page.getByRole('button', { name: /ENTER DESKTOP/ }).click();
    await page.waitForSelector('.breeze-taskbar');
    await page.waitForSelector('.breeze-taskbar button:has-text("BreezeOS")');
    // Open a window through the start menu to read the window chrome.
    await page.getByRole('button', { name: /BreezeOS '94/ }).click();
    await page.getByRole('button', { name: /Beszel/ }).first().click();
    await page.waitForSelector('.breeze-window[data-app-id="beszel"]');
    const chrome = await page.evaluate(() => {
      const win = document.querySelector('.breeze-window[data-app-id="beszel"]');
      const titlebar = win?.querySelector('.breeze-titlebar');
      const menu = win?.querySelector('.breeze-menustrip');
      const well = win?.querySelector('.breeze-well');
      return {
        window: Boolean(win),
        titlebarText: titlebar ? (titlebar.textContent || '').trim() : '',
        menuText: menu ? (menu.textContent || '').trim() : '',
        readable: Boolean(well && well.clientHeight > 60),
      };
    });
    record('U3', 'desktop opens and the window chrome is readable (titlebar + menu strip)', chrome.window && chrome.readable && chrome.titlebarText.length > 0 && chrome.menuText.length > 0, `titlebar="${chrome.titlebarText}" menu="${chrome.menuText}"`);

    const desktopShot = await page.screenshot({ path: join(ARTIFACTS, 'ux-desktop.png') });
    const desktopStats = await analyzePng(browser, desktopShot);

    // U4: 3D ROOM returns to the room (clear RETURN TO ROOM action).
    await page.getByRole('button', { name: /3D ROOM/ }).click();
    await page.waitForSelector('.absolute.top-4.left-4');
    const backInRoom = await page.evaluate(() => Boolean(document.querySelector('.absolute.top-4.left-4 h1')));
    record('U4', '3D ROOM tray button returns to the room', backInRoom, 'room badge visible again');

    // U5: fallback preserved — abort the GLB, reload: procedural room mounts,
    // the CRT focus surface works with a boot message + one ENTER DESKTOP +
    // one RETURN TO ROOM, no launcher picker.
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    // Playwright converts a bare string route into a glob that does NOT match
    // the absolute request URL (leading slash), so the GLB kept loading and
    // the fallback CRT focus surface was never exercised. Use a `**` prefix so
    // the abort actually intercepts /assets/blender/out/breezeos94_phase1.glb.
    await page.route(`**${GLB_PATH}`, (route) => route.abort());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.scene), null, { timeout: 30000 });
    await page.waitForFunction(() => window.__BREEZOS_IMPORTED_ROOM__?.state === 'error' || window.__BREEZOS_IMPORTED_ROOM__?.state === 'loading', null, { timeout: 30000 });
    await page.waitForTimeout(600); // let the procedural fallback present

    const point = await clickCrt(page);
    console.log('     clickCrt', JSON.stringify(point));
    const pre = await page.evaluate(() => {
      const scene = window.__THREE_DEBUG.scene;
      const cam = window.__THREE_DEBUG.camera;
      return {
        importedRoot: Boolean(scene.getObjectByName('imported-room')),
        hasPlane: Boolean(scene.getObjectByName('CRT_Planar_Surface')),
        camPos: cam ? cam.position.toArray() : null,
        status: window.__BREEZOS_IMPORTED_ROOM__?.state,
      };
    });
    console.log('     fallback scene', JSON.stringify(pre));
    await page.mouse.click(point.x, point.y);
    await page.waitForSelector('.crt-focus-overlay', { timeout: 20000 });
    await page.waitForTimeout(800); // let the power-on animation settle

    const focus = await page.evaluate(() => {
      const overlay = document.querySelector('.crt-focus-overlay');
      const buttons = overlay ? [...overlay.querySelectorAll('button')] : [];
      const bootline = document.querySelector('.crt-focus-bootline');
      const text = overlay ? (overlay.textContent || '').toUpperCase() : '';
      const FORBIDDEN = ['SPOTIFY', 'WINAMP', 'VISUALIZER', 'LAUNCHER', 'TELEMETRY', 'SIMULATED', 'FIXTURE', 'DEMO PREVIEW'];
      return {
        bootline: bootline ? (bootline.textContent || '').trim() : '',
        enterDesktop: buttons.filter((b) => /ENTER DESKTOP/.test(b.textContent || '')).length,
        returnToRoom: buttons.filter((b) => /RETURN TO ROOM/.test(b.textContent || '')).length,
        pickerTargets: overlay ? overlay.querySelectorAll('.crt-focus-target').length : -1,
        forbidden: FORBIDDEN.filter((w) => text.includes(w)),
      };
    });
    const focusedShot = await page.screenshot({ path: join(ARTIFACTS, 'ux-crt-focus-fallback.png') });
    const focusStats = await analyzePng(browser, focusedShot);
    const fallbackOk = focus.bootline.includes('BREEZEOS') && focus.enterDesktop === 1 && focus.returnToRoom === 1 && focus.pickerTargets === 0 && focus.forbidden.length === 0;
    record('U5', 'CRT focus surface (fallback) is a boot screen with one ENTER DESKTOP + one RETURN TO ROOM, no picker', fallbackOk, `bootline="${focus.bootline}" enter=${focus.enterDesktop} return=${focus.returnToRoom} picker=${focus.pickerTargets} forbidden=[${focus.forbidden.join(',')}]`);

    // Escape still returns to the room (pointer/keyboard ownership preserved).
    await page.keyboard.press('Escape');
    await page.waitForSelector('.crt-focus-overlay', { state: 'detached', timeout: 15000 });
    record('U5b', 'Escape returns from the CRT surface to the room', true, 'overlay detached');

    // U6: zero page errors.
    record('U6', 'zero page errors across the whole run', pageErrors.length === 0, pageErrors.join('; ') || 'none');

    const evidence = {
      status: results.every((r) => r.passed) ? 'PASS' : 'FAIL',
      observedAt: new Date().toISOString(),
      origin,
      checks: results.map((r) => ({ id: r.id, name: r.name, passed: r.passed, measured: r.measured })),
      screenshots: {
        'ux-room-imported.png': roomStats,
        'ux-desktop.png': desktopStats,
        'ux-crt-focus-fallback.png': focusStats,
      },
      pageErrors,
    };
    mkdirSync(ARTIFACTS, { recursive: true });
    writeFileSync(join(ARTIFACTS, 'ux-observed.json'), JSON.stringify(evidence, null, 2));

    console.log('BreezeOS-94 CRT/desktop UX proof (visual-reset slice)');
    console.log(`App origin: ${origin}`);
    console.log('');
    for (const r of results) {
      console.log(`  ${r.passed ? 'PASS' : 'FAIL'}  ${r.id}  ${r.name}`);
      console.log(`        measured: ${r.measured}`);
    }
    console.log('');
    if (results.every((r) => r.passed)) {
      console.log('GREEN: coherent one-step ENTER DESKTOP / RETURN TO ROOM with the imported room primary; fallback CRT focus preserved; no launcher or synthetic telemetry surface.');
      process.exit(0);
    }
    console.log(`RED: ${results.filter((r) => !r.passed).length} UX check(s) failed.`);
    process.exit(1);
  } catch (e) {
    console.error('RED: UX proof error —', e.message);
    process.exit(1);
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
  }
})();