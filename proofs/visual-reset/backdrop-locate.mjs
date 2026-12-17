// Locate the exact screen region of the imported backdrop mesh by temporarily
// painting it a unique magenta in the live scene, screenshotting, and matching
// the painted pixels. Also verify how many backdrop pixels are visible.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const ARTIFACTS = join(here, 'artifacts');
const TARGET = [255, 0, 255]; // magenta

function startVite() {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', '5247', '--host', '127.0.0.1'], { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('vite did not start')); }, 60000);
    const onData = (d) => {
      out += d.toString();
      const m = out.match(/Local:\s+(http:\/\/[^\s]+)/);
      if (m) { clearTimeout(timer); resolvePromise({ url: m[1], close: () => child.kill('SIGTERM') }); }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
  });
}

(async () => {
  let server = null, browser = null;
  try {
    server = await startVite();
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(server.url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.scene), null, { timeout: 30000 });
    await page.waitForFunction(() => window.__BREEZOS_IMPORTED_ROOM__?.state === 'ready', null, { timeout: 30000 });
    await page.waitForTimeout(500);

    // Screenshot A: normal.
    const shotA = await page.screenshot({ path: join(ARTIFACTS, 'backdrop-locate-normal.png') });

    // Screenshot B: backdrop painted magenta + hidden walls removed to see the
    // full extent of what the backdrop covers through the window.
    await page.evaluate(() => {
      const scene = window.__THREE_DEBUG.scene;
      const mesh = scene.getObjectByName('Backdrop_OceanSky');
      if (!mesh) return;
      mesh.material = new (Object.getPrototypeOf(mesh.material).constructor)({ color: 0xff00ff });
      // Hide the wall meshes so we see the backdrop extent through the aperture.
      for (const n of ['Wall_Left_Lower','Wall_Left_Upper','Wall_Left_NorthPillar','Wall_Left_SouthPillar']) {
        const o = scene.getObjectByName(n); if (o) o.visible = false;
      }
    });
    await page.waitForTimeout(300);
    const shotB = await page.screenshot({ path: join(ARTIFACTS, 'backdrop-locate-painted.png') });

    // Screenshot C: backdrop magenta, walls intact (the real visible aperture).
    await page.evaluate(() => {
      const scene = window.__THREE_DEBUG.scene;
      for (const n of ['Wall_Left_Lower','Wall_Left_Upper','Wall_Left_NorthPillar','Wall_Left_SouthPillar']) {
        const o = scene.getObjectByName(n); if (o) o.visible = true;
      }
    });
    await page.waitForTimeout(300);
    const shotC = await page.screenshot({ path: join(ARTIFACTS, 'backdrop-locate-aperture.png') });

    // Analyze: match magenta pixels in B and C.
    const analyze = async (buf) => {
      const b64 = buf.toString('base64');
      return page.evaluate(async ({ b64, T }) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b64;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.width; canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, img.width, img.height).data;
        let n=0, minX=1e9, minY=1e9, maxX=-1, maxY=-1;
        const buckets = new Set();
        for (let y=0; y<img.height; y+=2) for (let x=0; x<img.width; x+=2) {
          const i=(y*img.width+x)*4;
          if (data[i] > 200 && data[i+1] < 60 && data[i+2] > 200) {
            n++; minX=Math.min(minX,x); minY=Math.min(minY,y); maxX=Math.max(maxX,x); maxY=Math.max(maxY,y);
            buckets.add(((data[i]>>3)<<10)|((data[i+1]>>3)<<5)|(data[i+2]>>3));
          }
        }
        return { n, box: n ? [minX,minY,maxX,maxY] : null, buckets: buckets.size };
      }, { b64, T: TARGET });
    };

    const resB = await analyze(shotB);
    const resC = await analyze(shotC);

    mkdirSync(ARTIFACTS, { recursive: true });
    const out = { normal: (await analyze(shotA)), wallsHidden: resB, apertureVisible: resC };
    writeFileSync(join(ARTIFACTS, 'backdrop-locate.json'), JSON.stringify(out, null, 2));
    console.log(JSON.stringify(out, null, 2));
  } catch (e) {
    console.error('backdrop-locate error:', e.message);
    process.exit(1);
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
  }
})();
