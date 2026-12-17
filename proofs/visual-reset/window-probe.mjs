// Live probe: locate the window/backdrop region on screen, sample its pixels.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const ARTIFACTS = join(here, 'artifacts');

function startVite() {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', '5246', '--host', '127.0.0.1'], { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });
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
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.goto(server.url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.scene), null, { timeout: 30000 });
    await page.waitForFunction(() => window.__BREEZOS_IMPORTED_ROOM__?.state === 'ready', null, { timeout: 30000 });
    await page.waitForTimeout(600);

    // Grab raw matrices from the live scene (no THREE global needed in page).
    const sceneData = await page.evaluate(() => {
      const scene = window.__THREE_DEBUG.scene;
      const cam = window.__THREE_DEBUG.camera;
      scene.updateMatrixWorld(true);
      cam.updateMatrixWorld(true);
      const names = ['Backdrop_OceanSky','Window_Casing_Left','Window_Casing_Right','Window_Casing_Top','Window_Casing_Bottom','Window_Mullion_Center','Wall_Left_Lower','Wall_Left_Upper','Wall_Left_NorthPillar','Wall_Left_SouthPillar','Wall_Back_Stucco','CRT_Case_Main','Desk_Top','Floor_Hardwood'];
      const mat = {};
      for (const n of names) {
        const o = scene.getObjectByName(n);
        if (!o) { mat[n] = null; continue; }
        // compute world AABB via object's box3
        const box = new o.constructor ? null : null; // n/a
        mat[n] = { matrix: o.matrixWorld.toArray ? o.matrixWorld.toArray() : null };
      }
      // We need AABBs; compute in the page using the object's own methods via traversal.
      const aabb = {};
      for (const n of names) {
        const o = scene.getObjectByName(n);
        if (!o) { aabb[n] = null; continue; }
        const box = o.geometry ? (() => {
          const b = o.geometry.boundingBox ? o.geometry.boundingBox.clone() : null;
          return b ? { min: b.min.toArray(), max: b.max.toArray() } : null;
        })() : null;
        aabb[n] = box;
      }
      return {
        camViewProj: {
          matrixWorldInverse: cam.matrixWorldInverse.toArray(),
          projectionMatrix: cam.projectionMatrix.toArray(),
        },
        aabb,
        viewport: { w: window.innerWidth, h: window.innerHeight },
        camPos: cam.position.toArray(),
      };
    });

    // Project each mesh AABB (object-space, but geometry box -> world via object matrixWorld)
    const meshWorld = await page.evaluate(() => {
      const scene = window.__THREE_DEBUG.scene;
      scene.updateMatrixWorld(true);
      const names = ['Backdrop_OceanSky','Window_Casing_Left','Window_Casing_Right','Window_Casing_Top','Window_Casing_Bottom','Window_Mullion_Center','Wall_Left_Lower','Wall_Left_Upper','Wall_Left_NorthPillar','Wall_Left_SouthPillar','Wall_Back_Stucco','CRT_Case_Main','Desk_Top','Floor_Hardwood'];
      const out = {};
      for (const n of names) {
        const o = scene.getObjectByName(n);
        if (!o) { out[n] = null; continue; }
        out[n] = o.matrixWorld.toArray();
      }
      return out;
    });

    // Compute world AABBs in Node by transforming geometry AABB with matrixWorld.
    const geoAabb = sceneData.aabb;
    const viewProj = new THREE.Matrix4().multiplyMatrices(
      new THREE.Matrix4().fromArray(sceneData.camViewProj.projectionMatrix),
      new THREE.Matrix4().fromArray(sceneData.camViewProj.matrixWorldInverse)
    );
    const projection = {};
    for (const n of Object.keys(geoAabb)) {
      const mw = meshWorld[n];
      const g = geoAabb[n];
      if (!mw || !g) { projection[n] = null; continue; }
      const m = new THREE.Matrix4().fromArray(mw);
      const corners = [];
      for (const [dx,dy,dz] of [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]]) {
        const p = new THREE.Vector3(dx?g.min[0]:g.max[0], dy?g.min[1]:g.max[1], dz?g.min[2]:g.max[2]);
        p.applyMatrix4(m).applyMatrix4(viewProj);
        corners.push(p);
      }
      let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity, allVisible=true;
      for (const p of corners) {
        if (p.z >= 1 || p.z <= -1) { allVisible = false; }
        const sx = (p.x*0.5+0.5)*sceneData.viewport.w;
        const sy = (1-(p.y*0.5+0.5))*sceneData.viewport.h;
        minX=Math.min(minX,sx); maxX=Math.max(maxX,sx);
        minY=Math.min(minY,sy); maxY=Math.max(maxY,sy);
      }
      projection[n] = { minX:Math.round(minX), minY:Math.round(minY), maxX:Math.round(maxX), maxY:Math.round(maxY), allVisible };
    }
    console.log('camPos', sceneData.camPos);

    const shot = await page.screenshot({ path: join(ARTIFACTS, 'window-probe.png') });
    const b64 = shot.toString('base64');
    const analysis = await page.evaluate(async ({ b64, projection }) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width; canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, img.width, img.height).data;
      const sample = (x0,y0,x1,y1) => {
        x0=Math.max(0,Math.floor(x0)); y0=Math.max(0,Math.floor(y0)); x1=Math.min(img.width,Math.ceil(x1)); y1=Math.min(img.height,Math.ceil(y1));
        const distinct=new Set(); let sum=0,n=0,bluePx=0,total=0;
        for (let y=y0;y<y1;y+=2) for (let x=x0;x<x1;x+=2) {
          const i=(y*img.width+x)*4, r=data[i],g=data[i+1],b=data[i+2];
          distinct.add(((r>>3)<<10)|((g>>3)<<5)|(b>>3));
          sum+=r+g+b; n+=3; total++;
          if (b>150 && (b-r)>25) bluePx++;
        }
        return { buckets: distinct.size, meanRgb: Math.round(sum/n), blueFrac: +(bluePx/total).toFixed(3), px: total };
      };
      const out = {};
      for (const [name, r] of Object.entries(projection)) {
        if (!r) { out[name]=null; continue; }
        out[name] = sample(r.minX, r.minY, r.maxX, r.maxY);
      }
      return out;
    }, { b64, projection });

    mkdirSync(ARTIFACTS, { recursive: true });
    writeFileSync(join(ARTIFACTS, 'window-probe.json'), JSON.stringify({ projection, analysis, pageErrors }, null, 2));
    console.log(JSON.stringify({ projection, analysis, pageErrors }, null, 2));
  } catch (e) {
    console.error('window-probe error:', e.message);
    process.exit(1);
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
  }
})();
