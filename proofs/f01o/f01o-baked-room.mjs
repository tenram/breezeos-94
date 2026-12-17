// F01O-B3 — baked-room integration proof: the real baked atlas is wired onto a
// REAL browser room surface through the verified loader path.
//
// Boots the actual app on a real vite dev server, then asserts:
//   R1  The registered back-wall surface reports `real` with the real
//       atlas_walls.png locator through the room debug channel.
//   R2  The registered floor surface reports `real` with atlas_floor.png.
//   R3  The LIVE scene mesh 'room-back-wall' uses an unlit baked material
//       (MeshBasicMaterial, toneMapped false) whose map is the real
//       atlas_walls.png texture — a real observation, not a claim.
//   R4  The CRT lit-live slot (crt-focus-render) still reports real (the
//       baked-room layer does not replace the CRT slot).
//   R5  Zero page errors while the baked surfaces load.
//
// Honesty: 'real' here always means a real served file was confirmed and a
// real texture applied; the UV-fidelity limit (atlas maps through the
// surface's own TEXCOORD_0, not a Blender lightmap reprojection) is recorded
// in the loop report, never claimed here.
//
// Run (from the project root):
//   node proofs/f01o/f01o-baked-room.mjs
// Exit 0 = GREEN. Exit 1 = RED.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';

const ARTIFACTS = 'proofs/f01o/artifacts';
const EVIDENCE_FILE = join(ARTIFACTS, 'baked-room-observed.json');
const results = [];
const record = (id, name, passed, measured) => results.push({ id, name, passed, measured });

function startVite() {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(
      process.execPath,
      ['node_modules/vite/bin/vite.js', '--port', '5233', '--host', '127.0.0.1'],
      { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] }
    );
    let out = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('vite did not start in time'));
    }, 60000);
    child.stdout.on('data', (d) => {
      out += d.toString();
      // Vite prints the Local URL with the actual port (it auto-increments
      // from 5233 if that port is taken; parse whatever it chose).
      const m = out.match(/Local:\s+(http:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolvePromise({ url: m[1], close: () => child.kill('SIGTERM') });
      }
    });
    child.stderr.on('data', (d) => {
      out += d.toString();
      const m = out.match(/Local:\s+(http:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolvePromise({ url: m[1], close: () => child.kill('SIGTERM') });
      }
    });
    child.on('exit', () => {});
  });
}

async function waitForSlot(page, slotId, timeout = 30000) {
  await page.waitForFunction(
    (id) => window.__BREEZOS_ASSET_STATUS__?.[id]?.state === 'real',
    slotId,
    { timeout }
  );
}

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

    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.scene), null, { timeout: 30000 });

    // CRT lit-live slot must stay real (untouched lane).
    await waitForSlot(page, 'crt-focus-render');
    const crt = await page.evaluate(() => window.__BREEZOS_ASSET_STATUS__['crt-focus-render']);
    record('R4', 'CRT lit-live slot stays real (not replaced by the baked-room layer)', crt.state === 'real' && crt.locator === 'render_crt_focus.png', `locator=${crt.locator}`);

    // Registered baked-room surfaces flip to real with the real atlas locators.
    await waitForSlot(page, 'room-back-wall');
    await waitForSlot(page, 'room-floor');
    const wall = await page.evaluate(() => window.__BREEZOS_ASSET_STATUS__['room-back-wall']);
    const floor = await page.evaluate(() => window.__BREEZOS_ASSET_STATUS__['room-floor']);
    record('R1', 'back-wall surface reports real with atlas_walls.png', wall.state === 'real' && wall.locator === 'atlas_walls.png', `locator=${wall.locator}`);
    record('R2', 'floor surface reports real with atlas_floor.png', floor.state === 'real' && floor.locator === 'atlas_floor.png', `locator=${floor.locator}`);

    // Live-scene observation: the wall mesh actually carries the unlit baked
    // material with the real atlas texture.
    const observed = await page.evaluate(() => {
      const scene = window.__THREE_DEBUG?.scene;
      const mesh = scene?.getObjectByName?.('room-back-wall');
      const mat = mesh?.material;
      const src = mat?.map?.image?.src ?? '';
      return {
        found: Boolean(mesh),
        isMeshBasicMaterial: Boolean(mat?.isMeshBasicMaterial),
        toneMapped: mat?.toneMapped ?? null,
        mapSrc: src,
      };
    });
    const r3 =
      observed.found &&
      observed.isMeshBasicMaterial &&
      observed.toneMapped === false &&
      observed.mapSrc.includes('atlas_walls.png');
    record('R3', 'live wall mesh uses unlit baked material with the real atlas_walls.png texture', Boolean(r3), `basic=${observed.isMeshBasicMaterial} toneMapped=${observed.toneMapped} src=${observed.mapSrc}`);

    const r5 = pageErrors.length === 0;
    record('R5', 'zero page errors while baked surfaces load', r5, pageErrors.join('; ') || 'none');

    const evidence = {
      status: results.every((r) => r.passed) ? 'PASS' : 'FAIL',
      observedAt: new Date().toISOString(),
      origin,
      checks: results.map((r) => ({ id: r.id, name: r.name, passed: r.passed, measured: r.measured })),
      bakedRoomSurfaces: {
        'room-back-wall': wall,
        'room-floor': floor,
      },
      liveSceneObservation: observed,
      uvFidelityNote: 'atlas maps through the surface TEXCOORD_0 UV attribute; not a Blender lightmap pixel reprojection; no glTF/UV fabrication; artisticApproval: false',
    };
    mkdirSync(ARTIFACTS, { recursive: true });
    writeFileSync(EVIDENCE_FILE, JSON.stringify(evidence, null, 2));

    console.log('F01O-B3 baked-room integration proof');
    console.log(`App origin: ${origin}`);
    console.log('');
    for (const r of results) {
      console.log(`  ${r.passed ? 'PASS' : 'FAIL'}  ${r.id}  ${r.name}`);
      console.log(`        measured: ${r.measured}`);
    }
    console.log('');
    if (results.every((r) => r.passed)) {
      console.log(`GREEN: the real baked atlases are wired onto real browser room surfaces through the verified loader path. Evidence: ${EVIDENCE_FILE}`);
      process.exit(0);
    }
    console.log(`RED: ${results.filter((r) => !r.passed).length} baked-room check(s) failed.`);
    process.exit(1);
  } catch (e) {
    console.error('RED: baked-room proof error —', e.message);
    process.exit(1);
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
  }
})();
