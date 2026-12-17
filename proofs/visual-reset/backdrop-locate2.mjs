import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const ARTIFACTS = join(here, 'artifacts');

function startVite() {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', '5248', '--host', '127.0.0.1'], { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('vite did not start')); }, 60000);
    const onData = (d) => { out += d.toString(); const m = out.match(/Local:\s+(http:\/\/[^\s]+)/); if (m) { clearTimeout(timer); resolvePromise({ url: m[1], close: () => child.kill('SIGTERM') }); } };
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

    const painted = await page.evaluate(() => {
      const scene = window.__THREE_DEBUG.scene;
      const mesh = scene.getObjectByName('Backdrop_OceanSky');
      if (!mesh) return { error: 'no mesh' };
      const old = mesh.material;
      const mat = new old.constructor({ color: 0xff00ff, emissive: 0x00ffff });
      mat.emissiveIntensity = 1;
      mat.color.setHex(0xff00ff);
      mesh.material = mat;
      mesh.material.needsUpdate = true;
      return { ok: true, oldType: old.constructor.name, newType: mat.constructor.name, color: mat.color.getHexString() };
    });
    console.log('painted:', JSON.stringify(painted));
    await page.waitForTimeout(400);
    const shot = await page.screenshot({ path: join(ARTIFACTS, 'backdrop-locate2.png') });

    const b64 = shot.toString('base64');
    const res = await page.evaluate(async ({ b64 }) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const canvas = document.createElement('canvas'); canvas.width = img.width; canvas.height = img.height;
      const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, img.width, img.height).data;
      // find pixels that are strongly magenta-ish (r high, g low, b high)
      const counts = {};
      let n=0, minX=1e9, minY=1e9, maxX=-1, maxY=-1;
      for (let y=0; y<img.height; y+=1) for (let x=0; x<img.width; x+=1) {
        const i=(y*img.width+x)*4, r=data[i],g=data[i+1],b=data[i+2];
        if (r>180 && g<110 && b>180) { n++; minX=Math.min(minX,x); minY=Math.min(minY,y); maxX=Math.max(maxX,x); maxY=Math.max(maxY,y); }
      }
      return { n, box: n?[minX,minY,maxX,maxY]:null };
    }, { b64 });
    console.log('magenta match:', JSON.stringify(res));
    mkdirSync(ARTIFACTS, { recursive: true });
    writeFileSync(join(ARTIFACTS, 'backdrop-locate2.json'), JSON.stringify({ painted, res }, null, 2));
  } catch (e) {
    console.error('error:', e.message);
    process.exit(1);
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
  }
})();
