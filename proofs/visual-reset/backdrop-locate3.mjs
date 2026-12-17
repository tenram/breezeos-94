import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const ARTIFACTS = join(here, 'artifacts');

function startVite() {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', '5249', '--host', '127.0.0.1'], { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });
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

    // Inspect backdrop mesh material + geometry state.
    const info = await page.evaluate(() => {
      const scene = window.__THREE_DEBUG.scene;
      const mesh = scene.getObjectByName('Backdrop_OceanSky');
      const g = mesh?.geometry;
      const uv = g?.getAttribute('uv');
      const nor = g?.getAttribute('normal');
      const m = mesh?.material;
      return {
        found: Boolean(mesh),
        matType: m?.constructor.name,
        matName: m?.name,
        color: m?.color?.getHexString(),
        map: m?.map ? `map(${m.map.image?.width}x${m.map.image?.height} src=${m.map.image?.src ?? 'canvas'})` : null,
        uv: uv ? { count: uv.count, sample: [uv.getX(0), uv.getY(0)] } : null,
        normal: nor ? nor.count : null,
        posCount: g?.getAttribute('position')?.count,
        visible: mesh?.visible,
      };
    });
    console.log('backdrop info:', JSON.stringify(info, null, 1));

    // Paint backdrop solid bright color AND hide walls, then screenshot A.
    await page.evaluate(() => {
      const scene = window.__THREE_DEBUG.scene;
      const mesh = scene.getObjectByName('Backdrop_OceanSky');
      mesh.material = new mesh.material.constructor({ color: 0x00ff00 });
      mesh.material.needsUpdate = true;
      for (const n of ['Wall_Left_Lower','Wall_Left_Upper','Wall_Left_NorthPillar','Wall_Left_SouthPillar','Window_Casing_Left','Window_Casing_Right','Window_Casing_Top','Window_Casing_Bottom','Window_Mullion_Center']) {
        const o = scene.getObjectByName(n); if (o) o.visible = false;
      }
    });
    await page.waitForTimeout(400);
    const shotA = await page.screenshot({ path: join(ARTIFACTS, 'bd-a-walls-hidden.png') });

    // Then restore walls, screenshot B (the real visible aperture).
    await page.evaluate(() => {
      const scene = window.__THREE_DEBUG.scene;
      for (const n of ['Wall_Left_Lower','Wall_Left_Upper','Wall_Left_NorthPillar','Wall_Left_SouthPillar','Window_Casing_Left','Window_Casing_Right','Window_Casing_Top','Window_Casing_Bottom','Window_Mullion_Center']) {
        const o = scene.getObjectByName(n); if (o) o.visible = true;
      }
    });
    await page.waitForTimeout(400);
    const shotB = await page.screenshot({ path: join(ARTIFACTS, 'bd-b-aperture.png') });

    const analyze = async (buf, label) => {
      const b64 = buf.toString('base64');
      return page.evaluate(async ({ b64 }) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
        const canvas = document.createElement('canvas'); canvas.width = img.width; canvas.height = img.height;
        const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, img.width, img.height).data;
        let n=0, minX=1e9, minY=1e9, maxX=-1, maxY=-1;
        for (let y=0; y<img.height; y+=1) for (let x=0; x<img.width; x+=1) {
          const i=(y*img.width+x)*4, r=data[i],g=data[i+1],b=data[i+2];
          // green-painted backdrop under ACES tone mapping -> look for g dominant over r,b by a margin
          if (g>140 && g>r+40 && g>b+30) { n++; minX=Math.min(minX,x); minY=Math.min(minY,y); maxX=Math.max(maxX,x); maxY=Math.max(maxY,y); }
        }
        return { n, box: n?[minX,minY,maxX,maxY]:null, frac: n ? +(n/(img.width*img.height)).toFixed(4) : 0 };
      }, { b64 });
    };

    const resA = await analyze(shotA, 'A');
    const resB = await analyze(shotB, 'B');
    mkdirSync(ARTIFACTS, { recursive: true });
    writeFileSync(join(ARTIFACTS, 'backdrop-locate3.json'), JSON.stringify({ info, wallsHidden: resA, aperture: resB }, null, 2));
    console.log('wallsHidden:', JSON.stringify(resA));
    console.log('aperture:', JSON.stringify(resB));
  } catch (e) {
    console.error('error:', e.message);
    process.exit(1);
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
  }
})();
