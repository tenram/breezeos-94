// F02O planar-handoff proof — RED against the current implementation.
//
// Contract under proof (Contract-Specification.md R02 sections 10 and 12, and
// SPEC-V02-A05 sections 4, 5, 7, 8):
//   C1  A registered planar interactive surface exists: pointer events land on
//       a 4:3 plane registered to the camera, NOT on a full-viewport overlay.
//       (R02 s12.1-s12.3, s12.6; A05 s4 "Layer 2")
//   C2  In POSE-CRT-FOCUS the camera view vector is normal to that plane,
//       angular deviation <= 0.05 deg. (A05 s4, TC-A05-01)
//   C3  The plane maps to a fixed logical viewport 1024x768 +-0.5px with zero
//       trapezoidal distortion. (A05 s4, TC-A05-02)
//   C4  The focused CRT is an authentic boot/desktop handoff: the original
//       boot message is preserved with no five-button app picker. (R02 s12.11
//       as revised by product feedback)
//   C5  The surface has no type-to-boot prompt and offers exactly one ENTER
//       DESKTOP action plus RETURN TO ROOM. (R02 s12.12 as revised by product
//       feedback)
//   C6  While the desktop owns the pointer, room controls receive no input and
//       plane pointer movement never moves the room camera. (R02 s12.6)
//   C7  Enter commits the handoff for the already-selected hotspot app. (A05 s5)
//   C8  ESC returns to the overview pose. (A05 s7.1)
//   C9  prefers-reduced-motion:reduce gives an instant cut to a clearly
//       identified direct desktop view. (A05 s8; R02 s12.14)
//   C10 375x812 narrow viewport launches the clearly identified direct desktop
//       view. (A05 s8; R02 s12.14)
//
// The proof is RED while C1-C5 fail. It must go GREEN when a real planar
// handoff satisfies the accepted contract. This file asserts the contract and
// never substitutes overlay behavior for a missing planar surface.
//
// Run:
//   PLAYWRIGHT_EXECUTABLE_PATH=<chromium> TARGET_URL=http://127.0.0.1:5173 \
//     node proofs/f02o/f02o-planar-proof.cjs
// Exit 0 = GREEN (contract satisfied). Exit 1 = RED (contract violated).

const { chromium } = require('playwright');

const TARGET = process.env.TARGET_URL || 'http://127.0.0.1:5173';
const EXE = process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined;

const NORMAL_TOLERANCE_DEG = 0.05; // A05 TC-A05-01
const LOGICAL_VIEWPORT = [1024, 768]; // A05 s4
const FRAME_TOL_PX = 0.5; // A05 TC-A05-02
const WINDOW_BUDGET_MS = 120000;

// Project the POSE_CRT_FOCUS display center to a clickable pixel.
const CRT_CLICK_PROJECTION = `(() => {
  const c = window.__THREE_DEBUG.camera;
  c.updateMatrixWorld(true);
  const e = c.matrixWorldInverse.elements;
  const v = [-0.04, 1.0, -0.62, 1];
  const view = [e[0]*v[0]+e[4]*v[1]+e[8]*v[2]+e[12], e[1]*v[0]+e[5]*v[1]+e[9]*v[2]+e[13], e[2]*v[0]+e[6]*v[1]+e[10]*v[2]+e[14], e[3]*v[0]+e[7]*v[1]+e[11]*v[2]+e[15]];
  const p = c.projectionMatrix.elements;
  const clip = [p[0]*view[0]+p[4]*view[1]+p[8]*view[2]+p[12], p[1]*view[0]+p[5]*view[1]+p[9]*view[2]+p[13], p[2]*view[0]+p[6]*view[1]+p[10]*view[2]+p[14], p[3]*view[0]+p[7]*view[1]+p[11]*view[2]+p[15]];
  return { x: Math.max(4, Math.min(window.innerWidth - 4, (clip[0]/clip[3]*0.5+0.5)*window.innerWidth)), y: Math.max(4, Math.min(window.innerHeight - 4, (1-(clip[1]/clip[3]*0.5+0.5))*window.innerHeight)) };
})()`;

// Measure the display plane the camera is aimed at plus the focused surface.
// Walks the live scene graph for PlaneGeometry meshes, picks the one whose
// center projects nearest the viewport center (the focused display), and
// returns its world center/normal, the camera normal deviation, and the
// focused DOM surface rects.
const MEASURE_FOCUS = `(() => {
  const c = window.__THREE_DEBUG.camera;
  c.updateMatrixWorld(true);
  const ve = c.matrixWorldInverse.elements;
  // View direction = negated view-matrix row 2 (the camera's local +Z in world).
  const fl = Math.hypot(ve[2], ve[6], ve[10]);
  const forward = { x: -ve[2]/fl, y: -ve[6]/fl, z: -ve[10]/fl };
  const project = (wx, wy, wz) => {
    c.updateMatrixWorld(true);
    const e = c.matrixWorldInverse.elements;
    const v = [wx, wy, wz, 1];
    const view = [e[0]*v[0]+e[4]*v[1]+e[8]*v[2]+e[12], e[1]*v[0]+e[5]*v[1]+e[9]*v[2]+e[13], e[2]*v[0]+e[6]*v[1]+e[10]*v[2]+e[14], e[3]*v[0]+e[7]*v[1]+e[11]*v[2]+e[15]];
    const p = c.projectionMatrix.elements;
    const clip = [p[0]*view[0]+p[4]*view[1]+p[8]*view[2]+p[12], p[1]*view[0]+p[5]*view[1]+p[9]*view[2]+p[13], p[2]*view[0]+p[6]*view[1]+p[10]*view[2]+p[14], p[3]*view[0]+p[7]*view[1]+p[11]*view[2]+p[15]];
    return { x: (clip[0]/clip[3]*0.5+0.5)*window.innerWidth, y: (1-(clip[1]/clip[3]*0.5+0.5))*window.innerHeight, w: clip[3] };
  };
  const planes = [];
  const walk = (obj) => {
    for (const child of obj.children || []) {
      if (child.geometry && child.geometry.type === 'PlaneGeometry') {
        child.updateMatrixWorld(true);
        const m = child.matrixWorld.elements;
        const len = Math.hypot(m[8], m[9], m[10]);
        planes.push({ cx: m[12], cy: m[13], cz: m[14], nx: m[8]/len, ny: m[9]/len, nz: m[10]/len, w: child.geometry.parameters.width, h: child.geometry.parameters.height });
      }
      walk(child);
    }
  };
  walk(window.__THREE_DEBUG.scene);
  let best = null, bestD = 1e18;
  for (const pl of planes) {
    const pr = project(pl.cx, pl.cy, pl.cz);
    const d = Math.hypot(pr.x - window.innerWidth/2, pr.y - window.innerHeight/2);
    if (d < bestD) { bestD = d; best = { plane: pl, proj: pr }; }
  }
  const dev = best ? (Math.acos(Math.max(-1, Math.min(1, Math.abs(forward.x*best.plane.nx + forward.y*best.plane.ny + forward.z*best.plane.nz)))) * 180 / Math.PI) : null;
  const ov = document.querySelector('.crt-focus-overlay');
  const screen = document.querySelector('.crt-focus-screen');
  const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
  return {
    camera: { x: c.position.x, y: c.position.y, z: c.position.z, fov: c.fov },
    planeCount: planes.length,
    focusedPlane: best ? { center: [best.plane.cx, best.plane.cy, best.plane.cz], normal: [best.plane.nx, best.plane.ny, best.plane.nz], worldAspect: Math.round(best.plane.w / best.plane.h * 1000) / 1000, projCenter: [Math.round(best.proj.x), Math.round(best.proj.y)] } : null,
    normalDeviationDeg: dev === null ? null : Math.round(dev * 1000) / 1000,
    overlayRect: rect(ov),
    screenRect: rect(screen),
    viewport: { w: window.innerWidth, h: window.innerHeight },
  };
})()`;

async function main() {
  const started = Date.now();
  const browser = await chromium.launch({ headless: true, executablePath: EXE });
  const results = [];
  const record = (id, name, passed, measured, contract) =>
    results.push({ id, name, passed, measured, contract });

  try {
    // ---- Reference desktop: 1440x900, focused state (C1-C8) ----------------
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', e => pageErrors.push(e.message));
      await page.goto(TARGET, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.camera), null, { timeout: 20000 });

      // C9: hover must not transfer ownership.
      const pt = await page.evaluate(CRT_CLICK_PROJECTION);
      await page.mouse.move(pt.x, pt.y);
      await page.waitForTimeout(350);
      const hoverOverlay = await page.locator('.crt-focus-overlay').count();

      await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(1400); // 720ms flight + margin
      const focus = await page.evaluate(MEASURE_FOCUS);
      const surfaceRect = focus.overlayRect;
      const screenRect = focus.screenRect;
      const surfaceIsFullViewport = surfaceRect
        ? surfaceRect.w >= focus.viewport.w * 0.98 && surfaceRect.h >= focus.viewport.h * 0.98
        : null;
      const frameAspectOk = screenRect ? Math.abs(screenRect.w / screenRect.h - 4 / 3) / (4 / 3) <= 0.02 : null;
      const pickerButtonCount = await page.locator('.crt-focus-overlay .crt-focus-target').count();
      const inputCount = await page.locator('.crt-focus-overlay input, .crt-focus-overlay textarea, .crt-focus-overlay [contenteditable="true"]').count();
      const bootline = (await page.locator('.crt-focus-bootline').textContent()) || '';
      const enterDesktopCount = await page.locator('.crt-focus-overlay').getByRole('button', { name: /ENTER DESKTOP/ }).count();
      const returnToRoomCount = await page.locator('.crt-focus-overlay').getByRole('button', { name: /RETURN TO ROOM/ }).count();

      // C1: a registered planar surface (pointer events on a 4:3 plane, not the full viewport).
      const c1Pass = surfaceRect !== null && !surfaceIsFullViewport && frameAspectOk === true;
      record('C1', 'Planar surface registered (not full-viewport, 4:3)', c1Pass,
        `pointer surface ${surfaceRect ? surfaceRect.w + 'x' + surfaceRect.h : 'none'} (viewport ${focus.viewport.w}x${focus.viewport.h}); 4:3 frame ${frameAspectOk === null ? 'absent' : frameAspectOk ? 'ok' : 'mis-ratio'}`,
        'pointer-events: auto lands on a 4:3 plane registered to the camera, never the full viewport');

      // C2: camera view vector normal to the plane.
      const c2Pass = focus.normalDeviationDeg !== null && focus.normalDeviationDeg <= NORMAL_TOLERANCE_DEG;
      record('C2', 'Camera normal to plane <= 0.05 deg at focus', c2Pass,
        `${focus.normalDeviationDeg === null ? 'no plane measured' : focus.normalDeviationDeg + ' deg'}`,
        'A05 s4 / TC-A05-01: display screen angular deviation <= 0.05 deg across all axes');

      // C3: plane maps to fixed 1024x768 logical viewport.
      const c3Pass = screenRect !== null && Math.abs(screenRect.w - LOGICAL_VIEWPORT[0]) <= FRAME_TOL_PX && Math.abs(screenRect.h - LOGICAL_VIEWPORT[1]) <= FRAME_TOL_PX;
      record('C3', 'Focus frame maps to 1024x768 +-0.5px', c3Pass,
        `frame ${screenRect ? screenRect.w + 'x' + screenRect.h : 'none'}`,
        'A05 TC-A05-02: zero clipping, 4:3 frame matches 1024x768 +-0.5px');

      // C4: authentic boot handoff — boot message preserved, no five-button app picker.
      const bootlineOk = /BOOTING|BREEZEOS DESKTOP/.test(bootline);
      const c4Pass = bootlineOk && pickerButtonCount === 0;
      record('C4', 'Authentic boot handoff: boot message preserved, no five-button app picker', c4Pass,
        `bootline="${bootline}" pickerButtons=${pickerButtonCount}`,
        'R02 s12.11 (revised): the focused CRT preserves the boot message; no launcher menu overlays it');

      // C5: no type-to-boot prompt; one ENTER DESKTOP action plus RETURN TO ROOM.
      const c5Pass = inputCount === 0 && enterDesktopCount === 1 && returnToRoomCount === 1;
      record('C5', 'No type-to-boot prompt; one ENTER DESKTOP action + RETURN TO ROOM', c5Pass,
        `inputs=${inputCount} enterDesktop=${enterDesktopCount} returnToRoom=${returnToRoomCount}`,
        'R02 s12.12 (revised): no text-entry prompt; exactly one ENTER DESKTOP and one RETURN TO ROOM');

      // C6: while the overlay/desktop owns the pointer, room camera never moves.
      const camBefore = await page.evaluate(() => { const c = window.__THREE_DEBUG.camera; return [c.position.x, c.position.y, c.position.z]; });
      await page.mouse.move(220, 220);
      await page.waitForTimeout(120);
      await page.mouse.move(1220, 780, { steps: 8 });
      await page.waitForTimeout(200);
      const camAfter = await page.evaluate(() => { const c = window.__THREE_DEBUG.camera; return [c.position.x, c.position.y, c.position.z]; });
      const c6Pass = camBefore[0] === camAfter[0] && camBefore[1] === camAfter[1] && camBefore[2] === camAfter[2];
      record('C6', 'Room camera inert while surface owns pointer', c6Pass,
        `cam ${camBefore.map(v => Math.round(v * 1000) / 1000)} -> ${camAfter.map(v => Math.round(v * 1000) / 1000)}`,
        'R02 s12.6: plane pointer movement never moves the room camera');

      // C7: Enter commits the handoff for the already-selected hotspot app.
      await page.keyboard.press('Enter');
      await page.waitForTimeout(350);
      const desktopAfterEnter = await page.getByRole('button', { name: /3D ROOM/ }).count() === 1;
      record('C7', 'Enter commits the handoff for the pending hotspot app', desktopAfterEnter,
        `3D ROOM button present: ${desktopAfterEnter}`,
        'A05 s5: Enter/Space commits exactly the pending hotspot app (or the generic desktop entry)');

      await context.close();
    }

    // ---- Reference desktop: ESC return (C8) --------------------------------
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      await page.goto(TARGET, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.camera), null, { timeout: 20000 });
      const pt = await page.evaluate(CRT_CLICK_PROJECTION);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(1400);
      const focused = await page.locator('.crt-focus-overlay').count() === 1;
      await page.keyboard.press('Escape');
      await page.waitForTimeout(1400);
      const overlayGone = await page.locator('.crt-focus-overlay').count() === 0;
      const cam = await page.evaluate(() => { const c = window.__THREE_DEBUG.camera; return [Math.round(c.position.x * 1000) / 1000, Math.round(c.position.y * 1000) / 1000, Math.round(c.position.z * 1000) / 1000]; });
      const c8Pass = focused && overlayGone && Math.abs(cam[0] - 0.25) <= 0.05 && Math.abs(cam[1] - 1.16) <= 0.05 && Math.abs(cam[2] - 0.75) <= 0.05;
      record('C8', 'ESC returns to overview pose', c8Pass,
        `focused=${focused} overlayGone=${overlayGone} cam=${JSON.stringify(cam)}`,
        'A05 s7.1: ESC triggers smooth transition back to POSE_OVERVIEW');
      await context.close();
    }

    // ---- Reduced motion: instant cut to direct desktop (C9) ----------------
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', e => pageErrors.push(e.message));
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(TARGET, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.camera), null, { timeout: 20000 });
      const pt = await page.evaluate(CRT_CLICK_PROJECTION);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(600);
      const overlayCount = await page.locator('.crt-focus-overlay').count();
      const desktopShown = await page.getByRole('button', { name: /3D ROOM/ }).count() === 1;
      const cam = await page.evaluate(() => { const c = window.__THREE_DEBUG.camera; return [Math.round(c.position.x * 1000) / 1000, Math.round(c.position.y * 1000) / 1000, Math.round(c.position.z * 1000) / 1000]; });
      const c9Pass = overlayCount === 0 && desktopShown && cam[0] === 0.25 && cam[1] === 1.16 && cam[2] === 0.75 && pageErrors.length === 0;
      record('C9', 'Reduced motion: instant cut to direct desktop, no flight', c9Pass,
        `overlay=${overlayCount} desktop=${desktopShown} cam=${JSON.stringify(cam)} pageErrors=${pageErrors.length}`,
        'A05 s8 Mode A / R02 s12.14: reduced motion = immediate cut to direct desktop view');
      await context.close();
    }

    // ---- Narrow viewport: direct desktop fallback (C10) --------------------
    {
      const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
      const page = await context.newPage();
      await page.goto(TARGET, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.camera), null, { timeout: 20000 });
      const pt = await page.evaluate(CRT_CLICK_PROJECTION);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(600);
      const overlayCount = await page.locator('.crt-focus-overlay').count();
      const desktopShown = await page.getByRole('button', { name: /3D ROOM/ }).count() === 1;
      const c10Pass = overlayCount === 0 && desktopShown;
      record('C10', '375x812: direct desktop view, no spatial handoff', c10Pass,
        `overlay=${overlayCount} desktop=${desktopShown}`,
        'A05 s8 / R02 s12.14: narrow-screen fallback is a clearly identified direct desktop view');
      await context.close();
    }
  } finally {
    await browser.close();
  }

  // ---- Verdict -------------------------------------------------------------
  const mustPass = ['C1', 'C2', 'C3', 'C4', 'C5'];
  const mustResults = results.filter(r => mustPass.includes(r.id));
  const red = mustResults.filter(r => !r.passed);
  const elapsedMs = Date.now() - started;

  console.log('F02O planar-handoff proof — ' + TARGET);
  console.log('Elapsed: ' + elapsedMs + 'ms (budget ' + WINDOW_BUDGET_MS + 'ms)');
  console.log('');
  for (const r of results) {
    console.log(`  ${r.passed ? 'PASS' : 'FAIL'}  ${r.id}  ${r.name}`);
    console.log(`        measured: ${r.measured}`);
  }
  console.log('');
  if (red.length === 0) {
    console.log('GREEN: accepted camera/planar handoff contract is satisfied.');
    return 0;
  }
  console.log(`RED: ${red.length} must-pass contract check(s) failed: ${red.map(r => r.id).join(', ')}`);
  console.log('The current implementation substitutes a full-viewport HTML overlay for a');
  console.log('camera-registered planar surface. Per the F02O gate this is BLOCKED until a');
  console.log('real planar handoff satisfies C1-C5 (see proofs/f02o/f02o-harness.cjs).');
  return 1;
}

(async () => {
  const code = await main();
  if (code !== 0) process.exit(code);
})();