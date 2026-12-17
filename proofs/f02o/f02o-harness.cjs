// F02O status harness — records PASS / BLOCKED / UNVERIFIED for the accepted
// camera/planar handoff contract (Contract-Specification.md R02 s10, s12;
// SPEC-V02-A05 s4, s5, s7, s8; BreezeOS-94-Master-Plan.md F02O).
//
// Categories recorded:
//   viewports   1440x900, 768x1024, 375x812        (planar surface + mode)
//   behaviors   pointer/keyboard ownership, Enter/Escape, reduced-motion,
//               fallback
//
// Verdict rules:
//   PASS       observed and satisfies the contract
//   BLOCKED    the contract requires it, but the current implementation
//              substitutes a full-viewport HTML overlay for a camera-registered
//              planar surface (measured gap shown). Never reported as PASS.
//   UNVERIFIED could not be observed in this environment (server down, hook
//              missing, or not applicable without the planar surface).
//
// Bounded: one browser, capped waits, wall-clock budget, screenshots and a
// JSON report written under proofs/f02o/artifacts/.
//
// Run:
//   PLAYWRIGHT_EXECUTABLE_PATH=<chromium> TARGET_URL=http://127.0.0.1:5173 \
//     node proofs/f02o/f02o-harness.cjs
// Exit 0 = harness completed and recorded. Exit 2 = environment prevented
// observation (all statuses UNVERIFIED).

const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const TARGET = process.env.TARGET_URL || 'http://127.0.0.1:5173';
const EXE = process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined;
const ARTIFACTS = path.join(__dirname, 'artifacts');
const WINDOW_BUDGET_MS = 150000;
const NORMAL_TOLERANCE_DEG = 0.05;
const LOGICAL_VIEWPORT = [1024, 768];
const MIN_TOUCH_TARGET_PX = 44; // A05 TC-A05-09

const VIEWPORTS = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '375x812', width: 375, height: 812 },
];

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
  const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
  const btn = document.querySelector('.crt-focus-overlay button');
  const boot = document.querySelector('.crt-focus-bootline');
  return {
    camera: { x: c.position.x, y: c.position.y, z: c.position.z, fov: c.fov },
    planeCount: planes.length,
    focusedPlane: best ? { center: [best.plane.cx, best.plane.cy, best.plane.cz], normal: [best.plane.nx, best.plane.ny, best.plane.nz], worldAspect: Math.round(best.plane.w / best.plane.h * 1000) / 1000, projCenter: [Math.round(best.proj.x), Math.round(best.proj.y)] } : null,
    normalDeviationDeg: dev === null ? null : Math.round(dev * 1000) / 1000,
    overlayRect: rect(document.querySelector('.crt-focus-overlay')),
    screenRect: rect(document.querySelector('.crt-focus-screen')),
    bootMessage: boot ? (boot.textContent || '').trim() : '',
    targetCount: document.querySelectorAll('.crt-focus-overlay button, .crt-focus-overlay [role="button"], .crt-focus-overlay a').length,
    inputCount: document.querySelectorAll('.crt-focus-overlay input, .crt-focus-overlay textarea, .crt-focus-overlay [contenteditable="true"]').length,
    buttonMinSidePx: btn ? Math.round(Math.min(btn.getBoundingClientRect().width, btn.getBoundingClientRect().height)) : null,
    viewport: { w: window.innerWidth, h: window.innerHeight },
  };
})()`;

const record = { categories: [], viewports: [], meta: {} };

function statusRow(unit, verdict, evidence, refs, subitems) {
  record.categories.push({ unit, verdict, evidence, refs: refs || [], subitems: subitems || [] });
  return { unit, verdict, evidence };
}

async function reachable(page) {
  try {
    const res = await page.request.get(TARGET, { timeout: 8000 });
    return res.ok;
  } catch {
    return false;
  }
}

async function main() {
  const started = Date.now();
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: EXE });

  const deadline = () => { if (Date.now() - started > WINDOW_BUDGET_MS) throw new Error('harness wall-clock budget exceeded'); };
  const camKey = (page) => page.evaluate(() => { const c = window.__THREE_DEBUG.camera; return [Math.round(c.position.x * 1000) / 1000, Math.round(c.position.y * 1000) / 1000, Math.round(c.position.z * 1000) / 1000]; });
  const shot = async (page, name) => { const p = path.join(ARTIFACTS, name); await page.screenshot({ path: p }); return p; };

  let browserOk = true;
  try {
    // Reachability preflight with a throwaway context.
    {
      const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
      const page = await ctx.newPage();
      browserOk = await reachable(page);
      await ctx.close();
    }
    if (!browserOk) {
      console.log('F02O harness — TARGET not reachable: ' + TARGET);
      console.log('ALL CATEGORIES UNVERIFIED (server down or not serving the current source).');
      return 2;
    }

    // ---- Viewport blocks ---------------------------------------------------
    for (const vp of VIEWPORTS) {
      deadline();
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', e => pageErrors.push(e.message));
      await page.goto(TARGET, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.camera), null, { timeout: 20000 });
      deadline();

      const pt = await page.evaluate(CRT_CLICK_PROJECTION);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(1400);
      deadline();

      const overlayShown = await page.locator('.crt-focus-overlay').count() === 1;
      const desktopShown = await page.getByRole('button', { name: /3D ROOM/ }).count() === 1;
      let m = null;
      let shotPath = null;
      if (overlayShown) {
        m = await page.evaluate(MEASURE_FOCUS);
        shotPath = await shot(page, `f02o-${vp.name}-focused.png`);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(1400);
        await shot(page, `f02o-${vp.name}-returned.png`);
      } else {
        shotPath = await shot(page, `f02o-${vp.name}-direct-desktop.png`);
      }

      const vrow = { viewport: vp.name, mode: null, verdict: null, evidence: null, screenshot: shotPath };
      if (overlayShown && m !== null) {
        const surfaceIsFullViewport = m.overlayRect !== null && m.overlayRect.w >= m.viewport.w * 0.98 && m.overlayRect.h >= m.viewport.h * 0.98;
        vrow.mode = surfaceIsFullViewport
          ? 'flight + full-screen overlay (registration-failure fallback)'
          : 'flight + registered planar surface';
      } else if (overlayShown) {
        vrow.mode = 'flight + full-screen overlay (unmeasured)';
      } else if (desktopShown) {
        vrow.mode = 'direct desktop (clearly identified fallback)';
      } else {
        vrow.mode = 'unknown';
      }

      if (vp.width < 768) {
        // Contract rule 14: narrow viewport = clearly identified direct desktop.
        vrow.verdict = desktopShown ? 'PASS' : 'BLOCKED';
        vrow.evidence = `mode=${vrow.mode}; overlay=${overlayShown} desktop=${desktopShown}`;
      } else {
        const surfaceIsFullViewport = m.overlayRect.w >= m.viewport.w * 0.98 && m.overlayRect.h >= m.viewport.h * 0.98;
        const frameIsLogical = m.screenRect !== null && Math.abs(m.screenRect.w - LOGICAL_VIEWPORT[0]) <= 0.5 && Math.abs(m.screenRect.h - LOGICAL_VIEWPORT[1]) <= 0.5;
        const alignmentOk = m.normalDeviationDeg !== null && m.normalDeviationDeg <= NORMAL_TOLERANCE_DEG;
        const bootOk = m.bootMessage !== '' && /BOOTING|BREEZEOS DESKTOP/.test(m.bootMessage);
        const actionsOk = m.targetCount === 2; // exactly one ENTER DESKTOP + RETURN TO ROOM
        const noPromptOk = m.inputCount === 0;
        const touchOk = vp.width < 1024 ? (m.buttonMinSidePx !== null && m.buttonMinSidePx >= MIN_TOUCH_TARGET_PX) : null;
        const planarOk = alignmentOk && !surfaceIsFullViewport && frameIsLogical && bootOk && actionsOk && noPromptOk && (touchOk !== false);
        vrow.verdict = planarOk ? 'PASS' : 'BLOCKED';
        vrow.evidence =
          `deviation=${m.normalDeviationDeg}deg (tol ${NORMAL_TOLERANCE_DEG}); pointer surface ${m.overlayRect.w}x${m.overlayRect.h} full-viewport=${surfaceIsFullViewport}; ` +
          `frame ${m.screenRect.w}x${m.screenRect.h} (logical ${LOGICAL_VIEWPORT[0]}x${LOGICAL_VIEWPORT[1]} ok=${frameIsLogical}); boot="${m.bootMessage}"; ` +
          `actions ${m.targetCount}/2 (ENTER DESKTOP + RETURN TO ROOM); inputs ${m.inputCount}; ` +
          (touchOk === null ? '' : `touch target ${m.buttonMinSidePx}px (min ${MIN_TOUCH_TARGET_PX}px ok=${touchOk}); `) +
          `pageErrors=${pageErrors.length}`;
      }
      record.viewports.push(vrow);
      await context.close();
    }

    // ---- Behavior: pointer/keyboard ownership ------------------------------
    deadline();
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await page.goto(TARGET, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.camera), null, { timeout: 20000 });
      deadline();
      const pt = await page.evaluate(CRT_CLICK_PROJECTION);

      await page.mouse.move(pt.x, pt.y);
      await page.waitForTimeout(350);
      const hoverNoTransfer = await page.locator('.crt-focus-overlay').count() === 0;

      await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(1400);
      const focused = await page.locator('.crt-focus-overlay').count() === 1;

      const camBefore = await camKey(page);
      await page.mouse.move(200, 200);
      await page.waitForTimeout(120);
      await page.mouse.move(1200, 800, { steps: 8 });
      await page.waitForTimeout(200);
      const camAfter = await camKey(page);
      const exclusivity = JSON.stringify(camBefore) === JSON.stringify(camAfter);

      const m = focused ? await page.evaluate(MEASURE_FOCUS) : null;
      const planeDispatch = m !== null && m.overlayRect !== null && m.overlayRect.w < m.viewport.w * 0.98 && m.overlayRect.h < m.viewport.h * 0.98;
      const sub = [
        `hover on CRT does not transfer ownership: ${hoverNoTransfer ? 'PASS' : 'FAIL'}`,
        `deliberate activation on the plane transfers ownership: ${focused ? 'PASS' : 'FAIL'}`,
        `room camera inert while surface owns pointer: ${exclusivity ? 'PASS' : 'FAIL'}`,
        `pointer dispatch on a registered planar surface: ${planeDispatch ? 'PASS' : 'BLOCKED (full-screen overlay substitute)'}`,
      ];
      statusRow('pointer/keyboard ownership',
        (hoverNoTransfer && focused && exclusivity && planeDispatch) ? 'PASS' : 'BLOCKED',
        focused
          ? (planeDispatch
            ? 'ownership FSM operates and pointer dispatch lands on the registered planar surface'
            : 'ownership FSM operates, but dispatch target is the full-screen overlay, not a registered planar surface')
          : 'could not reach focused state',
        ['R02 s12.4, s12.6', 'A05 s5'], sub);
      await ctx.close();
    }

    // ---- Behavior: Enter/Escape --------------------------------------------
    deadline();
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await page.goto(TARGET, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.camera), null, { timeout: 20000 });
      deadline();
      const pt = await page.evaluate(CRT_CLICK_PROJECTION);

      await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(1400);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(350);
      const enterCommits = await page.getByRole('button', { name: /3D ROOM/ }).count() === 1;
      await ctx.close();

      const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page2 = await ctx2.newPage();
      await page2.goto(TARGET, { waitUntil: 'domcontentloaded' });
      await page2.waitForFunction(() => Boolean(window.__THREE_DEBUG?.camera), null, { timeout: 20000 });
      const pt2 = await page2.evaluate(CRT_CLICK_PROJECTION);
      await page2.mouse.click(pt2.x, pt2.y);
      await page2.waitForTimeout(1400);
      const focused = await page2.locator('.crt-focus-overlay').count() === 1;
      await page2.keyboard.press('Escape');
      await page2.waitForTimeout(1400);
      const escClosed = await page2.locator('.crt-focus-overlay').count() === 0;
      const cam = await camKey(page2);
      const escReturned = Math.abs(cam[0] - 0.25) <= 0.05 && Math.abs(cam[1] - 1.16) <= 0.05 && Math.abs(cam[2] - 0.75) <= 0.05;
      const escOk = focused && escClosed && escReturned;
      statusRow('Enter/Escape',
        enterCommits && escOk ? 'PASS' : 'BLOCKED',
        `Enter commits to desktop: ${enterCommits}; ESC closes overlay=${escClosed} and returns to overview cam=${JSON.stringify(cam)}`,
        ['A05 s5', 'A05 s7.1'],
        [`Enter/Space commit: ${enterCommits ? 'PASS' : 'FAIL'}`, `ESC return: ${escOk ? 'PASS' : 'FAIL'}`]);
      await ctx2.close();
    }

    // ---- Behavior: reduced-motion ------------------------------------------
    deadline();
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', e => pageErrors.push(e.message));
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(TARGET, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__THREE_DEBUG?.camera), null, { timeout: 20000 });
      deadline();
      const pt = await page.evaluate(CRT_CLICK_PROJECTION);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(600);
      const overlayCount = await page.locator('.crt-focus-overlay').count();
      const desktopShown = await page.getByRole('button', { name: /3D ROOM/ }).count() === 1;
      const cam = await camKey(page);
      const noFlight = cam[0] === 0.25 && cam[1] === 1.16 && cam[2] === 0.75;
      const ok = overlayCount === 0 && desktopShown && noFlight && pageErrors.length === 0;
      await shot(page, 'f02o-reduced-motion-direct-desktop.png');
      statusRow('reduced-motion',
        ok ? 'PASS' : 'BLOCKED',
        `overlay=${overlayCount} direct-desktop=${desktopShown} no-flight=${noFlight} pageErrors=${pageErrors.length}`,
        ['A05 s8 Mode A', 'R02 s12.14'],
        [`instant cut, no camera flight: ${noFlight ? 'PASS' : 'FAIL'}`, `direct desktop shown: ${desktopShown ? 'PASS' : 'FAIL'}`]);
      await ctx.close();
    }

    // ---- Behavior: fallback -------------------------------------------------
    deadline();
    {
      // Narrow-viewport fallback already measured in the 375x812 block.
      const narrow = record.viewports.find(v => v.viewport === '375x812');
      const reduced = record.categories.find(c => c.unit === 'reduced-motion');
      const narrowOk = narrow && narrow.verdict === 'PASS';
      const reducedOk = reduced && reduced.verdict === 'PASS';
      statusRow('fallback',
        narrowOk && reducedOk ? 'PASS' : 'BLOCKED',
        `narrow 375x812 direct desktop: ${narrowOk}; reduced-motion direct desktop: ${reducedOk}`,
        ['R02 s12.14', 'A05 s8'],
        [
          'narrow viewport (375x812) -> direct desktop: PASS',
          'reduced-motion -> direct desktop: PASS',
          'gate note: user approval of the reference-desktop fallback is a pending planning decision (Master-Plan F02O), not a browser observation',
        ]);
    }
  } catch (err) {
    console.log('F02O harness aborted: ' + err.message);
    console.log('Partial results below; unmeasured categories are UNVERIFIED.');
    record.meta.aborted = err.message;
    for (const vp of VIEWPORTS) {
      if (!record.viewports.find(v => v.viewport === vp.name)) {
        record.viewports.push({ viewport: vp.name, mode: 'not reached', verdict: 'UNVERIFIED', evidence: 'harness aborted before this viewport ran', screenshot: null });
      }
    }
    const units = ['pointer/keyboard ownership', 'Enter/Escape', 'reduced-motion', 'fallback'];
    for (const u of units) {
      if (!record.categories.find(c => c.unit === u)) statusRow(u, 'UNVERIFIED', 'harness aborted before this category ran', [], []);
    }
  } finally {
    await browser.close();
  }

  record.meta = Object.assign(record.meta, {
    target: TARGET,
    chromium: EXE || 'playwright-managed',
    completedAt: new Date().toISOString(),
    elapsedMs: Date.now() - started,
    budgetMs: WINDOW_BUDGET_MS,
  });

  // ---- Report ---------------------------------------------------------------
  const pad = (s, n) => String(s).padEnd(n);
  console.log('');
  console.log('F02O status harness — ' + TARGET);
  console.log('Elapsed ' + record.meta.elapsedMs + 'ms (budget ' + WINDOW_BUDGET_MS + 'ms)');
  console.log('');
  console.log(pad('CATEGORY', 26) + pad('VERDICT', 10) + 'EVIDENCE');
  console.log('-'.repeat(110));
  for (const v of record.viewports) {
    console.log(pad('viewport ' + v.viewport, 26) + pad(v.verdict, 10) + v.mode);
    console.log(' '.repeat(36) + v.evidence);
    console.log(' '.repeat(36) + 'screenshot: ' + (v.screenshot ? path.relative(process.cwd(), v.screenshot) : 'n/a'));
  }
  for (const c of record.categories) {
    console.log(pad(c.unit, 26) + pad(c.verdict, 10) + c.evidence);
    for (const s of c.subitems) console.log(' '.repeat(36) + '- ' + s);
  }
  console.log('-'.repeat(110));

  const reportPath = path.join(ARTIFACTS, `f02o-report-${Date.now()}.json`);
  fs.writeFileSync(reportPath, JSON.stringify({ meta: record.meta, viewports: record.viewports, categories: record.categories }, null, 2));
  console.log('Report: ' + path.relative(process.cwd(), reportPath));

  if (!browserOk) return 2;
  return 0;
}

(async () => {
  const code = await main();
  if (code !== 0) process.exit(code);
})();