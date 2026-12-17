// O03 — browser asset integration acceptance tests.
//
// Contract under proof (production requirement, not a dev-only behavior):
//   - A Vite production build (vite build / vite preview) must serve the REAL
//     Blender runtime manifest and the render assets at the exact loader URLs
//     the browser uses (ASSET_BASE = /assets/blender/out).
//   - Absent assets still produce an HONEST fallback through the shared
//     contract (probePresentFiles + planAssetLoading): an asset whose file is
//     not served is never 'real'.
//   - The public-asset boundary is produced by syncBlenderAssets, which copies
//     only files that actually exist in the source pipeline output — it never
//     fabricates a file that is missing.
//
// These tests fail RED (no boundary sync exists) and pass GREEN once the
// smallest Vite public-asset boundary is wired.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, cpSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { syncBlenderAssets } from '../scripts/blenderAssetSync.ts';
import { parseAssetManifest, planAssetLoading, probePresentFiles, resolveAssetUrl, validateAssetManifest } from '../src/runtime/assetManifest.ts';

const SOURCE_OUT = 'assets/blender/out';
const MANIFEST = 'breezeos94-asset-manifest.json';
const BASE_URL = '/assets/blender/out';

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'o03-'));
}

// Minimal static server over a dist dir (what `vite preview` serves) so loader
// URLs can be checked over real HTTP without a browser.
function serveDir(root: string): Promise<{ url: string; close: () => void }> {
  return new Promise((resolvePromise) => {
    const server = createServer((req, res) => {
      const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
      const file = join(root, pathname);
      let rel = pathname;
      if (rel.startsWith('/')) rel = rel.slice(1);
      if (rel === '') rel = 'index.html';
      const target = join(root, rel);
      if (!target.startsWith(root) || !existsSync(target) || statSync(target).isDirectory()) {
        res.statusCode = 404;
        res.end('not found');
        return;
      }
      const ext = target.split('.').pop() ?? '';
      const types: Record<string, string> = {
        json: 'application/json',
        png: 'image/png',
        jpg: 'image/jpeg',
        html: 'text/html',
        js: 'text/javascript',
        css: 'text/css',
      };
      res.setHeader('Content-Type', types[ext] ?? 'application/octet-stream');
      res.end(readFileSync(target));
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolvePromise({ url: `http://127.0.0.1:${addr && typeof addr === 'object' ? addr.port : 0}`, close: () => server.close() });
    });
  });
}

async function headOk(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

test('syncBlenderAssets copies the real manifest and referenced files into the boundary', () => {
  const target = tempDir();
  try {
    const result = syncBlenderAssets({
      sourceDir: resolve(SOURCE_OUT),
      targetDir: resolve(target),
      manifestFile: MANIFEST,
    });

    // The manifest itself must be copied byte-identical.
    const served = readFileSync(join(target, MANIFEST), 'utf8');
    const source = readFileSync(join(SOURCE_OUT, MANIFEST), 'utf8');
    assert.equal(served, source, 'manifest must be byte-identical to the real pipeline output');

    const parsed = validateAssetManifest(JSON.parse(served));
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      // Every locator the manifest claims must now exist in the boundary.
      for (const entry of parsed.manifest.assets) {
        const loc = join(target, entry.locator);
        assert.ok(existsSync(loc), `locator ${entry.locator} must be served`);
        assert.equal(
          readFileSync(loc, 'utf8'),
          readFileSync(join(SOURCE_OUT, entry.locator), 'utf8'),
          `${entry.locator} must be the real file, not a placeholder`
        );
      }
    }
    assert.ok(result.copied.includes(MANIFEST));
    assert.ok(result.copied.includes('render_overview.png'));
    assert.ok(result.copied.includes('render_crt_focus.png'));
    assert.deepEqual(result.absent, []);
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
});

test('syncBlenderAssets never fabricates an absent file (honest boundary)', () => {
  const source = tempDir();
  const target = tempDir();
  try {
    const invented = {
      assets: [
        {
          id: 'crt-focus-render',
          kind: 'texture',
          locator: 'render_crt_focus.png',
          provenance: 'test',
          rights: 'test',
          dimensions: [1280, 720],
          orientation: null,
          materials: [
            { materialName: 'CRT_Screen', binding: 'lit-live', textureSet: null, illumination: 'scene-lights' },
          ],
          dependencies: [],
          exportSettings: { camera: 'CAM_CRT_FOCUS' },
          anchors: [],
          variants: [],
        },
        {
          id: 'ghost-render',
          kind: 'texture',
          locator: 'render_ghost.png',
          provenance: 'test',
          rights: 'test',
          dimensions: [1280, 720],
          orientation: null,
          materials: [
            { materialName: 'Ghost', binding: 'lit-live', textureSet: null, illumination: 'scene-lights' },
          ],
          dependencies: [],
          exportSettings: { camera: 'CAM_GHOST' },
          anchors: [],
          variants: [],
        },
      ],
    };
    writeFileSync(join(source, MANIFEST), JSON.stringify(invented));
    writeFileSync(join(source, 'render_crt_focus.png'), 'PNG-real-bytes');

    const result = syncBlenderAssets({
      sourceDir: resolve(source),
      targetDir: resolve(target),
      manifestFile: MANIFEST,
    });

    // The absent ghost file is never copied — the boundary does not fabricate it.
    assert.ok(result.copied.includes('render_crt_focus.png'));
    assert.ok(!result.copied.includes('render_ghost.png'));
    assert.ok(!existsSync(join(target, 'render_ghost.png')), 'absent file must not exist in the boundary');

    // Through the shared contract the absent asset plans as a fallback, never real.
    const parsed = parseAssetManifest(JSON.stringify(invented));
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      const present = new Set<string>(['render_crt_focus.png']);
      const plan = planAssetLoading(parsed.manifest, present);
      const ghost = plan.find((p) => p.id === 'ghost-render');
      assert.ok(ghost);
      assert.equal(ghost.state, 'fallback');
      if (ghost.state === 'fallback') assert.equal(ghost.reason, 'missing-file');
    }
  } finally {
    rmSync(source, { recursive: true, force: true });
    rmSync(target, { recursive: true, force: true });
  }
});

test('a Vite production build serves the real manifest and renders at the loader URLs', async () => {
  const tmp = tempDir();
  const out = join(tmp, 'dist');
  try {
    const root = resolve('.');
    const run = spawnSync(
      process.execPath,
      [join(root, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn'],
      { cwd: root, encoding: 'utf8' }
    );
    assert.equal(run.status, 0, `vite build failed:\n${run.stdout}\n${run.stderr}`);

    // Loader URLs resolve to the real artifacts inside the production output.
    const distBase = join(out, ...BASE_URL.split('/').filter(Boolean));
    const manifestPath = join(distBase, MANIFEST);
    assert.ok(existsSync(manifestPath), `production output must contain ${BASE_URL}/${MANIFEST}`);

    const parsed = validateAssetManifest(JSON.parse(readFileSync(manifestPath, 'utf8')));
    assert.equal(parsed.ok, true);
    let renderLocators: string[] = [];
    if (parsed.ok) {
      renderLocators = parsed.manifest.assets.map((a) => a.locator);
      for (const loc of renderLocators) {
        const produced = join(distBase, loc);
        assert.ok(existsSync(produced), `production output must contain loader URL ${BASE_URL}/${loc}`);
        assert.equal(
          readFileSync(produced).toString('utf8'),
          readFileSync(join(SOURCE_OUT, loc)).toString('utf8'),
          `${loc} must be the real file, not a stub`
        );
      }
    }

    // Serve the production output (what `vite preview` does) and check the
    // exact loader URLs answer HTTP 200 over real HTTP.
    const server = await serveDir(out);
    try {
      const manifestUrl = `${server.url}${resolveAssetUrl(BASE_URL, MANIFEST)}`;
      assert.equal(await headOk(manifestUrl), true, `manifest must answer 200 at ${manifestUrl}`);
      for (const loc of renderLocators) {
        const url = `${server.url}${resolveAssetUrl(BASE_URL, loc)}`;
        assert.equal(await headOk(url), true, `render must answer 200 at ${url}`);
      }

      // Honest fallback over the served boundary: an absent locator answers
      // non-OK and the shared contract plans it fallback, never real.
      const ghostUrl = `${server.url}${resolveAssetUrl(BASE_URL, 'render_ghost.png')}`;
      assert.equal(await headOk(ghostUrl), false, 'absent file must not answer OK');
      if (parsed.ok) {
        const servedText = readFileSync(manifestPath, 'utf8');
        const servedParsed = parseAssetManifest(servedText);
        assert.equal(servedParsed.ok, true);
        if (servedParsed.ok) {
          const withGhost = {
            assets: [...servedParsed.manifest.assets, {
              id: 'ghost',
              kind: 'texture',
              locator: 'render_ghost.png',
              provenance: 'test',
              rights: 'test',
              dimensions: null,
              orientation: null,
              materials: [{ materialName: 'G', binding: 'lit-live', textureSet: null, illumination: 'scene-lights' }],
              dependencies: [],
              exportSettings: {},
              anchors: [],
              variants: [],
            }],
          };
          const present = new Set<string>();
          for (const loc of renderLocators) if (await headOk(`${server.url}${resolveAssetUrl(BASE_URL, loc)}`)) present.add(loc);
          const plan = planAssetLoading(withGhost, present);
          const ghost = plan.find((p) => p.id === 'ghost');
          assert.ok(ghost);
          assert.equal(ghost.state, 'fallback', 'absent asset must never plan real');
          const real = plan.filter((p) => p.id !== 'ghost');
          assert.ok(real.length > 0 && real.every((p) => p.state === 'real'), 'present renders must plan real');
        }
      }
    } finally {
      server.close();
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
