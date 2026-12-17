// Visual-reset slice — ImportedRoom browser smoke proof.
//
// Boots the ACTUAL app on a real vite dev server, then proves, in the real
// browser:
//   S1  The GLB request for /assets/blender/out/breezeos94_phase1.glb
//       answers HTTP 200 (observed on the network, not assumed).
//   S2  The loader verdict flips to { state:'ready', url, meshCount:242 } on
//       the published debug handle (window.__BREEZOS_IMPORTED_ROOM__).
//   S3  The imported scene is actually MOUNTED: the live THREE scene contains
//       an object named 'imported-room' whose traversal carries the real GLB
//       meshes (Floor_Hardwood, Desk_Top, CRT_Case_Main).
//   S4  Zero page errors while the GLB loads and mounts.
//
// Honesty: 'ready' here always means a real served file answered 200 AND a
// real scene object is present in the live render tree — observed, not
// claimed.
//
// Run (from the project root):
//   node proofs/visual-reset/imported-room-prove.mjs
// Exit 0 = GREEN. Exit 1 = RED.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const ARTIFACTS = join(here, 'artifacts');
const EVIDENCE_FILE = join(ARTIFACTS, 'imported-room-observed.json');
const GLB_PATH = '/assets/blender/out/breezeos94_phase1.glb';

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
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('vite did not start in time'));
    }, 60000);
    child.stdout.on('data', (d) => {
      out += d.toString();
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

function countMeshes(scene) {
  let n = 0;
  scene.traverse((o) => {
    if (o.isMesh) n += 1;
  });
  return n;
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

    // S1: capture the real GLB network response status.
    let glbStatus = null;
    let glbResourceType = null;
    page.on('response', (res) => {
      if (res.url().endsWith(GLB_PATH)) {
        glbStatus = res.status();
        glbResourceType = res.request().resourceType();
      }
    });

    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.scene), null, { timeout: 30000 });

    // S2: loader verdict flips to ready with 242 meshes.
    await page.waitForFunction(
      () => window.__BREEZOS_IMPORTED_ROOM__?.state === 'ready',
      null,
      { timeout: 30000 }
    );
    const verdict = await page.evaluate(() => window.__BREEZOS_IMPORTED_ROOM__);
    record('S2', 'loader verdict is ready with the real GLB URL and 242 meshes', verdict?.state === 'ready' && verdict.meshCount === 242 && verdict.url.endsWith('breezeos94_phase1.glb'), `state=${verdict?.state} meshCount=${verdict?.meshCount} url=${verdict?.url}`);

    // S1: the GLB network request answered 200.
    record('S1', `GLB request ${GLB_PATH} answers HTTP 200`, glbStatus === 200, `status=${glbStatus} type=${glbResourceType}`);

    // S3: the imported scene is mounted in the live render tree.
    const observed = await page.evaluate(() => {
      const scene = window.__THREE_DEBUG?.scene;
      const root = scene?.getObjectByName?.('imported-room');
      const names = new Set();
      let meshCount = 0;
      root?.traverse?.((o) => {
        names.add(o.name);
        if (o.isMesh) meshCount += 1;
      });
      return {
        rootFound: Boolean(root),
        meshCount,
        hasFloor: names.has('Floor_Hardwood'),
        hasDesk: names.has('Desk_Top'),
        hasCrt: names.has('CRT_Case_Main'),
        presentNames: [...names].filter((n) =>
          ['Backdrop_OceanSky', 'Floor_Hardwood', 'Desk_Top', 'CRT_Case_Main', 'ANCHOR_ROOM', 'ANCHOR_CRT_MONITOR'].includes(n)
        ),
      };
    });
    const s3 = observed.rootFound && observed.meshCount === 242 && observed.hasFloor && observed.hasDesk && observed.hasCrt;
    record('S3', 'imported scene is mounted in the live scene (242 meshes, floor/desk/CRT present)', s3, `rootFound=${observed.rootFound} meshCount=${observed.meshCount} present=${observed.presentNames.join(',')}`);

    // S4: zero page errors.
    const s4 = pageErrors.length === 0;
    record('S4', 'zero page errors while the GLB loads and mounts', s4, pageErrors.join('; ') || 'none');

    const evidence = {
      status: results.every((r) => r.passed) ? 'PASS' : 'FAIL',
      observedAt: new Date().toISOString(),
      origin,
      glbPath: GLB_PATH,
      checks: results.map((r) => ({ id: r.id, name: r.name, passed: r.passed, measured: r.measured })),
      loaderVerdict: verdict,
      liveSceneObservation: observed,
      pageErrors,
      honestyNote: "'ready' means the served GLB answered 200 and the real scene object is present in the live render tree; artisticApproval: false",
    };
    mkdirSync(ARTIFACTS, { recursive: true });
    writeFileSync(EVIDENCE_FILE, JSON.stringify(evidence, null, 2));

    console.log('ImportedRoom browser smoke (visual-reset slice)');
    console.log(`App origin: ${origin}`);
    console.log('');
    for (const r of results) {
      console.log(`  ${r.passed ? 'PASS' : 'FAIL'}  ${r.id}  ${r.name}`);
      console.log(`        measured: ${r.measured}`);
    }
    console.log('');
    if (results.every((r) => r.passed)) {
      console.log(`GREEN: the real GLB answers 200 and its scene is mounted as the primary room layer. Evidence: ${EVIDENCE_FILE}`);
      process.exit(0);
    }
    console.log(`RED: ${results.filter((r) => !r.passed).length} imported-room check(s) failed.`);
    process.exit(1);
  } catch (e) {
    console.error('RED: imported-room proof error —', e.message);
    process.exit(1);
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
  }
})();