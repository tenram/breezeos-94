// Precise: paint backdrop bright green, diff painted vs unpainted screenshots
// pixel-by-pixel, report the changed-region bounding box and shape.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const ARTIFACTS = join(here, 'artifacts');

function startVite() {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', '5250', '--host', '127.0.0.1'], { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });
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

    const shot0 = await page.screenshot({ path: join(ARTIFACTS, 'diff-base.png') });
    await page.evaluate(() => {
      const mesh = window.__THREE_DEBUG.scene.getObjectByName('Backdrop_OceanSky');
      mesh.material = new mesh.material.constructor({ color: 0x00ff00 });
      mesh.material.needsUpdate = true;
    });
    await page.waitForTimeout(300);
    const shot1 = await page.screenshot({ path: join(ARTIFACTS, 'diff-green.png') });

    const analyze = async (a, b) => {
      const b64a = a.toString('base64'), b64b = b.toString('base64');
      return page.evaluate(async ({ b64a, b64b }) => {
        const load = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = src; });
        const ia = await load('data:image/png;base64,' + b64a);
        const ib = await load('data:image/png;base64,' + b64b);
        const canvas = document.createElement('canvas'); canvas.width = ia.width; canvas.height = ia.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(ia, 0, 0); const da = ctx.getImageData(0, 0, ia.width, ia.height).data;
        ctx.drawImage(ib, 0, 0); const db = ctx.getImageData(0, 0, ib.width, ib.height).data;
        let n=0, minX=1e9, minY=1e9, maxX=-1, maxY=-1;
        const rows = {};
        for (let y=0; y<ib.height; y++) for (let x=0; x<ib.width; x++) {
          const i=(y*ib.width+x)*4;
          const d = Math.abs(da[i]-db[i]) + Math.abs(da[i+1]-db[i+1]) + Math.abs(da[i+2]-db[i+2]);
          if (d > 60) { n++; minX=Math.min(minX,x); minY=Math.min(minY,y); maxX=Math.max(maxX,x); maxY=Math.max(maxY,y); rows[y]=(rows[y]||0)+1; }
        }
        // sample colors inside the region from image b
        const colors = {};
        if (n) for (let y=minY; y<=maxY; y+=2) for (let x=minX; x<=maxX; x+=2) {
          const i=(y*ib.width+x)*4; colors[`${(db[i]>>4).toString(16)}${(db[i+1]>>4).toString(16)}${(db[i+2]>>4).toString(16)}`]=(colors[`${(db[i]>>4).toString(16)}${(db[i+1]>>4).toString(16)}${(db[i+2]>>4).toString(16)}`]||0)+1;
        }
        return { n, box: n?[minX,minY,maxX,maxY]:null, rows: n?Object.keys(rows).length:0, topColors: n?Object.entries(colors).sort((a,b)=>b[1]-a[1]).slice(0,5):[] };
      }, { b64a, b64b });
    };

    const res = await analyze(shot0, shot1);
    mkdirSync(ARTIFACTS, { recursive: true });
    writeFileSync(join(ARTIFACTS, 'backdrop-locate4.json'), JSON.stringify(res, null, 2));
    console.log(JSON.stringify(res, null, 2));
  } catch (e) {
    console.error('error:', e.message);
    process.exit(1);
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
  }
})();
