// Desktop UX slice — draggable icon + Start-menu label browser smoke proof.
//
// Boots the ACTUAL app on a real vite dev server, then proves in the real
// browser at 1440x900:
//   S1  Every desktop icon is fully inside the usable viewport (above the
//       taskbar: x>=0, y>=0, right<=1440, bottom<=864).
//   S2  Single click selects (selected outline) without opening; double-click
//       still opens the app window.
//   S3  Dragging moves an icon (pointer capture), and a drag toward the
//       bottom/right clamps it so the whole icon stays above the taskbar.
//   S4  Dragged icon position persists across a reload (localStorage), so a
//       drag survives the session.
//   S5  The vertical "BREEZE '94" Start-menu label fits fully inside its 32px
//       rail (label bounds ⊆ rail bounds) and is readable.
//   S6  Zero page errors.
//
// Run (from the project root):
//   node proofs/desktop-ux/icon-drag-prove.mjs
// Exit 0 = GREEN. Exit 1 = RED.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const ARTIFACTS = join(here, 'artifacts');
const EVIDENCE_FILE = join(ARTIFACTS, 'icon-drag-observed.json');
const SCREENSHOT = join(ARTIFACTS, 'icon-drag-1440x900.png');

const results = [];
const record = (id, name, passed, measured) => results.push({ id, name, passed, measured });

function startVite() {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(
      process.execPath,
      ['node_modules/vite/bin/vite.js', '--port', '5241', '--host', '127.0.0.1'],
      { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] }
    );
    let out = '';
    const timer = setTimeout(() => reject(new Error('vite start timeout')), 30000);
    child.stdout.on('data', (d) => {
      out += d.toString();
      if (out.includes('ready in')) {
        clearTimeout(timer);
        resolvePromise({ child, url: 'http://127.0.0.1:5241' });
      }
    });
    child.stderr.on('data', (d) => { out += d.toString(); });
    child.on('exit', (code) => reject(new Error(`vite exited early code=${code}\n${out}`)));
  });
}

function iconBox(page, appId) {
  return page.locator(`[data-app-id="${appId}"][role="button"]`).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
  });
}

(async () => {
  mkdirSync(ARTIFACTS, { recursive: true });
  const { child, url } = await startVite();
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(m.text()); });

    await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'ENTER DESKTOP' }).click();
    await page.waitForSelector('.breeze-desktop [data-app-id][role="button"]', { state: 'visible' });
    await page.waitForTimeout(400);

    // S1: all icons fully inside the usable viewport (above the taskbar).
    const ids = ['beszel', 'compass', 'copyparty', 'immich', 'munder', 'studio', 'terminal', 'winamp'];
    const boxes = {};
    let s1ok = true;
    for (const id of ids) {
      boxes[id] = await iconBox(page, id);
      if (boxes[id].x < 0 || boxes[id].y < 0 || boxes[id].right > 1440 || boxes[id].bottom > 864) s1ok = false;
    }
    record('S1', 'all icons fully inside usable viewport (bottom<=864)', s1ok, boxes);

    // S2a: single click selects without opening a window.
    const winCountBefore = await page.locator('.breeze-desktop .breeze-window').count();
    await page.locator('[data-app-id="munder"][role="button"]').click();
    await page.waitForTimeout(150);
    const selected = await page.locator('[data-app-id="munder"][role="button"]').evaluate((el) => el.className.includes('outline-dashed'));
    const winCountAfterClick = await page.locator('.breeze-desktop .breeze-window').count();
    const noOpenOnClick = winCountAfterClick === winCountBefore;

    // S2b: double-click still opens the app.
    await page.locator('[data-app-id="munder"][role="button"]').dblclick();
    await page.waitForTimeout(400);
    const winCountAfterDbl = await page.locator('.breeze-desktop .breeze-window').count();
    const openedByDbl = winCountAfterDbl === winCountAfterClick + 1;
    record('S2', 'single-click selects; double-click opens', selected && noOpenOnClick && openedByDbl, { selected, winCountBefore, winCountAfterClick, winCountAfterDbl });

    // S3: drag toward bottom-right clamps; a modest drag moves exactly.
    await page.locator('[data-app-id="studio"][role="button"]').hover();
    const st0 = boxes.studio;
    await page.mouse.move(st0.x + 40, st0.y + 20);
    await page.mouse.down();
    await page.mouse.move(st0.x + 40 + 5000, st0.y + 20 + 5000, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    const stClamped = await iconBox(page, 'studio');
    const clampedOK = stClamped.x + stClamped.w <= 1440 && stClamped.bottom <= 864 && stClamped.y <= 864 - stClamped.h;

    await page.locator('[data-app-id="immich"][role="button"]').hover();
    const im0 = boxes.immich;
    await page.mouse.move(im0.x + 40, im0.y + 20);
    await page.mouse.down();
    await page.mouse.move(im0.x + 40 + 80, im0.y + 20 + 60, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    const imMoved = await iconBox(page, 'immich');
    const movedOK = Math.abs(imMoved.x - (im0.x + 80)) <= 2 && Math.abs(imMoved.y - (im0.y + 60)) <= 2;
    record('S3', 'drag moves icon and clamps into viewport', clampedOK && movedOK, { stClamped, imMoved });

    // S4: persistence across reload.
    await page.waitForTimeout(600); // debounce
    const immichPosBefore = { x: imMoved.x, y: imMoved.y };
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'ENTER DESKTOP' }).click();
    await page.waitForSelector('.breeze-desktop [data-app-id][role="button"]', { state: 'visible' });
    await page.waitForTimeout(400);
    const immichPosAfter = await iconBox(page, 'immich');
    const persistedOK = Math.abs(immichPosAfter.x - immichPosBefore.x) <= 1 && Math.abs(immichPosAfter.y - immichPosBefore.y) <= 1;
    record('S4', 'dragged icon position persists across reload', persistedOK, { immichPosBefore, immichPosAfter });

    // S5: Start-menu label fully inside its 32px rail.
    await page.getByRole('button', { name: /BreezeOS/ }).click();
    await page.waitForTimeout(300);
    const rail = await page.locator('.breeze-popout > div.w-8').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
    });
    const label = await page.locator('.breeze-popout [data-start-label="true"]').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, w: r.width, h: r.height, text: el.textContent };
    });
    const labelInside = label.x >= rail.x - 0.5 && label.right <= rail.right + 0.5 && label.y >= rail.y - 0.5 && label.bottom <= rail.bottom + 0.5;
    record('S5', 'BREEZE 94 label fully inside 32px rail', labelInside && Math.abs(rail.w - 32) <= 0.5, { rail, label });

    // S6: no page errors.
    record('S6', 'zero page errors', pageErrors.length === 0, { pageErrors });

    await page.screenshot({ path: SCREENSHOT });

    const allPass = results.every((r) => r.passed);
    writeFileSync(EVIDENCE_FILE, JSON.stringify({ viewport: '1440x900', results, screenshot: SCREENSHOT }, null, 2));
    for (const r of results) console.log(`${r.passed ? 'PASS' : 'FAIL'} ${r.id} ${r.name}\n  ${JSON.stringify(r.measured)}`);
    console.log(allPass ? 'GREEN icon-drag-prove' : 'RED icon-drag-prove');
    process.exitCode = allPass ? 0 : 1;
  } finally {
    if (browser) await browser.close();
    child.kill();
  }
})().catch((e) => { console.error(e); process.exit(1); });
